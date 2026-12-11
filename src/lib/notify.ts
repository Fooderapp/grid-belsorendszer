import "server-only";
import { supabaseAdmin } from "./supabase/admin";
import type { Task, Profile } from "./types";
import * as dc from "./discord";
import { createFolder, driveEnabled } from "./drive";
import { sendEmail } from "./email";
import { deliverWebhooks } from "./webhooks";

type Row = { id: number; type: string; payload: Record<string, unknown>; attempts: number };
const APP = process.env.NEXT_PUBLIC_APP_URL || "";

async function loadTask(id: unknown) {
  const { data } = await supabaseAdmin().from("tasks").select("*").eq("id", id as string).maybeSingle();
  return data as Task | null;
}
async function loadProfile(id: unknown) {
  if (!id) return null;
  const { data } = await supabaseAdmin().from("profiles").select("*").eq("id", id as string).maybeSingle();
  return data as Profile | null;
}

/** Személyes értesítés: Discord DM és/vagy e-mail, a felhasználó beállításai szerint. */
async function notifyUser(p: Profile | null, kind: string, title: string, text: string, task?: Task | null) {
  if (!p || p.notify?.[kind] === false) return;
  if (p.discord_id && p.notify?.discord_dm !== false && dc.discordEnabled()) {
    await dc.sendDM(p.discord_id, {
      content: `**${title}**\n${text}`,
      ...(task ? { components: [{ type: 1, components: [{ type: 2, style: 5, label: "Megnyitás", url: `${APP}/?task=${task.id}` }] }] } : {}),
    });
  }
  if (p.email && p.notify?.email) await sendEmail(p.email, title, `${text}\n\n${task ? `${APP}/?task=${task.id}` : APP}`);
}

const CAT_TAG: Record<string, string> = { design: "Design", ue: "Unreal Engine", cpp: "C++" };

/** A tag saját fóruma (elmentjük a profilba, hogy ne kelljen minden alkalommal keresni). */
async function personalForum(p: Profile) {
  if (p.discord_tasks_channel_id) return p.discord_tasks_channel_id;
  if (!p.discord_id) return null;
  const id = await dc.findOrCreatePersonalForum(p.discord_id, p.display_name);
  if (id) await supabaseAdmin().from("profiles").update({ discord_tasks_channel_id: id }).eq("id", p.id);
  return id;
}

/**
 * A task fórumposztjának a helyén kell lennie: szabadon a #task-pool fórumban, elvállalva a gazdája saját fórumában.
 * Ha máshol van, új posztot nyit a jó helyen, és csak utána törli a régit. A kész task posztja archiválódik.
 */
/** Discord hívás címkézve: a hibaüzenetből kiderül, melyik lépésnél akadt el. */
async function step<T>(label: string, fn: () => Promise<T>): Promise<T> {
  try { return await fn(); } catch (e) { throw new Error(`[${label}] ${e instanceof Error ? e.message : String(e)}`); }
}

async function syncTaskThread(t: Task, opts: { announce?: boolean } = {}) {
  const pool = process.env.DISCORD_POOL_FORUM_ID || process.env.DISCORD_POOL_CHANNEL_ID;
  if (!pool || !dc.discordEnabled()) return;
  const db = supabaseAdmin();
  const assignee = await loadProfile(t.assignee);
  const target = t.status === "open" ? pool : assignee ? await step("saját fórum keresése", () => personalForum(assignee)) : null;
  if (!target) return;
  const context = t.status === "open" ? "pool" : "personal";
  const card = { embeds: [dc.taskEmbed(t, assignee?.display_name)], components: dc.taskComponents(t, context) };

  if (t.discord_thread_id && t.discord_thread_parent === target) {
    await step("poszt frissítése", () => dc.editMessage(t.discord_thread_id!, t.discord_thread_id!, card));
    if (t.status === "done") await step("archiválás", () => dc.patchChannel(t.discord_thread_id!, { archived: true, locked: true }));
    return;
  }

  // friss állapot: ha közben egy másik futás már áttette a jó helyre, csak frissítjük
  const fresh = await loadTask(t.id);
  if (fresh?.discord_thread_id && fresh.discord_thread_parent === target) {
    await step("poszt frissítése", () => dc.editMessage(fresh.discord_thread_id!, fresh.discord_thread_id!, card));
    return;
  }
  const tags = await dc.forumTagIds(target, [CAT_TAG[t.category]]).catch(() => [] as string[]);
  const content = context === "pool"
    ? `@everyone 🆕 **Új task a poolban** · ${t.points} pont`
    : `<@${assignee?.discord_id}> a tiéd! Itt tudtok beszélni a taskról, a portál Aktivitás fülén is látszik minden.`;
  const post = await step(`új poszt (${context === "pool" ? "#task-pool" : "saját fórum"} ${target})`, () => dc.createForumPost(target, `#${t.number} ${t.title}`, {
    content,
    allowed_mentions: context === "pool" ? (opts.announce === false ? { parse: [] } : { parse: ["everyone"] }) : { users: assignee?.discord_id ? [assignee.discord_id] : [] },
    ...card,
  }, tags));
  if (!post) return;
  // Költözéskor az eddigi hozzászólások átkerülnek az új posztba (csendben), hogy ne vesszenek el a Discordon
  if (t.discord_thread_id) await step("előzmények átvitele", () => postHistory(t.id, post.id)).catch(() => {});
  // régi hely takarítása: előző fórumposzt, illetve a régi szöveges csatornás üzenet
  if (t.discord_thread_id) await dc.deleteChannel(t.discord_thread_id).catch(() => {});
  else if (t.discord_channel_id && t.discord_message_id) await dc.deleteMessage(t.discord_channel_id, t.discord_message_id).catch(() => {});
  await db.from("tasks").update({ discord_thread_id: post.id, discord_thread_parent: target, discord_last_msg: post.id, discord_channel_id: null, discord_message_id: null }).eq("id", t.id);
  if (t.status === "done") await dc.patchChannel(post.id, { archived: true, locked: true });
}

/** A task eddigi hozzászólásai egy (vagy több) csendes üzenetben, az új Discord posztba. */
async function postHistory(taskId: string, threadId: string) {
  const db = supabaseAdmin();
  const { data } = await db.from("task_activity").select("author_id,author_name,body,created_at").eq("task_id", taskId).eq("kind", "comment").order("id", { ascending: false }).limit(25);
  const rows = (data || []).reverse();
  if (!rows.length) return;
  const ids = [...new Set(rows.map((r) => r.author_id).filter(Boolean))] as string[];
  const { data: people } = ids.length ? await db.from("profiles").select("id,display_name").in("id", ids) : { data: [] as { id: string; display_name: string }[] };
  const name = (r: { author_id: string | null; author_name: string | null }) => people?.find((p) => p.id === r.author_id)?.display_name || r.author_name || "Ismeretlen";
  const fmt = new Intl.DateTimeFormat("hu-HU", { timeZone: "Europe/Budapest", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
  const lines = rows.map((r) => `> **${name(r)}** · ${fmt.format(new Date(r.created_at))}\n${r.body.split("\n").map((l: string) => `> ${l}`).join("\n")}`);
  const chunks: string[] = [];
  let cur = "🗂️ **Korábbi hozzászólások** (a portál Aktivitás fülén is megvannak)";
  for (const l of lines) {
    if ((cur + "\n" + l).length > 1900) { chunks.push(cur); cur = l.slice(0, 1900); } else cur += "\n" + l;
  }
  chunks.push(cur);
  for (const c of chunks) await dc.postMessage(threadId, { content: c, flags: dc.SILENT, allowed_mentions: { parse: [] } });
}

/** Rövid rendszerüzenet a task szálába. Alapból csendes: megjelenik, de nem csipog. */
async function threadNote(taskId: string, content: string, ping?: string | null) {
  if (!dc.discordEnabled()) return;
  const t = await loadTask(taskId);
  if (!t?.discord_thread_id) return;
  await dc.postMessage(t.discord_thread_id, ping
    ? { content: `<@${ping}> ${content}`, allowed_mentions: { users: [ping] } }
    : { content, flags: dc.SILENT, allowed_mentions: { parse: [] } });
}

/** Portálon írt hozzászólás → a task Discord szála, a szerző nevével és avatárjával. */
async function mirrorComment(activityId: unknown) {
  const db = supabaseAdmin();
  const { data: a } = await db.from("task_activity").select("*").eq("id", activityId as number).maybeSingle();
  if (!a || a.discord_message_id) return;
  const t = await loadTask(a.task_id);
  if (!t?.discord_thread_id || !t.discord_thread_parent || !dc.discordEnabled()) return;
  const author = await loadProfile(a.author_id);
  const name = author?.display_name || a.author_name || "Grid Project";
  const body = { content: a.body.slice(0, 2000), allowed_mentions: { parse: ["users"] } };
  let msg: { id: string } | null = null;
  try {
    let { data: hook } = await db.from("discord_webhooks").select("*").eq("channel_id", t.discord_thread_parent).maybeSingle();
    if (!hook) {
      const h = await dc.createWebhook(t.discord_thread_parent);
      if (h) { hook = { channel_id: t.discord_thread_parent, webhook_id: h.id, token: h.token }; await db.from("discord_webhooks").upsert(hook); }
    }
    if (hook) {
      msg = await dc.executeWebhook(hook.webhook_id, hook.token, t.discord_thread_id, { ...body, username: `${name} (portál)`.slice(0, 80), avatar_url: author?.avatar_url || undefined });
      if (!msg) await db.from("discord_webhooks").delete().eq("channel_id", t.discord_thread_parent); // törölt webhook: legközelebb újat kér
    }
  } catch { msg = null; }
  // ha nincs webhook-jog, a bot küldi a szerző nevével
  if (!msg) msg = await dc.postMessage(t.discord_thread_id, { ...body, content: `**${name}:** ${a.body}`.slice(0, 2000) });
  if (msg) await db.from("task_activity").update({ discord_message_id: msg.id }).eq("id", a.id);
}

async function handle(row: Row) {
  const p = row.payload;
  const t = p.task_id ? await loadTask(p.task_id) : null;
  switch (row.type) {
    case "task.created":
      if (!t) break;
      if (driveEnabled() && !t.drive_folder_id) {
        const folder = await createFolder(`#${t.number} ${t.title}`.slice(0, 120));
        await supabaseAdmin().from("tasks").update({ drive_folder_id: folder }).eq("id", t.id);
      }
      await syncTaskThread(t);
      break;
    case "task.updated":
      if (t) await syncTaskThread(t);
      break;
    case "task.claimed":
      if (!t) break;
      await syncTaskThread(t);
      await notifyUser(await loadProfile(t.assignee), "claimed", `A tiéd: #${t.number} ${t.title}`, `${t.points} pont · határidő: ${t.deadline || "—"}`, t);
      break;
    case "task.submitted": {
      if (!t) break;
      await syncTaskThread(t);
      await threadNote(t.id, "🔍 Beadva ellenőrzésre, a leadek jóváhagyására vár.");
      const leads = process.env.DISCORD_LEADS_CHANNEL_ID;
      const a = await loadProfile(t.assignee);
      if (leads && dc.discordEnabled())
        await dc.postMessage(leads, { content: `🔍 **${a?.display_name || "Valaki"}** ellenőrzésre küldte`, embeds: [dc.taskEmbed(t, a?.display_name)], components: dc.taskComponents(t, "leads") });
      const { data: leadProfiles } = await supabaseAdmin().from("profiles").select("*").eq("role", "lead");
      for (const l of (leadProfiles || []) as Profile[]) if (l.notify?.email && l.email) await sendEmail(l.email, `Ellenőrzésre vár: #${t.number} ${t.title}`, `${APP}/?task=${t.id}`);
      break;
    }
    case "task.approved":
      if (!t) break;
      await threadNote(t.id, `✅ Jóváhagyva, +${t.points} pont jóváírva. 🎉`, (await loadProfile(t.assignee))?.discord_id);
      await syncTaskThread(t);
      await notifyUser(await loadProfile(t.assignee), "approved", `Jóváhagyva: #${t.number} ${t.title}`, `+${t.points} pont jóváírva. 🎉`, t);
      break;
    case "task.rework": {
      if (!t) break;
      const actor = await loadProfile(p.actor);
      await supabaseAdmin().from("task_activity").insert({ task_id: t.id, kind: "event", source: "system", event: "rework", author_id: actor?.id || null, body: String(p.note || "") });
      await syncTaskThread(t);
      await threadNote(t.id, `↩️ Vissza javításra${p.note ? `: ${p.note}` : "."}`, (await loadProfile(t.assignee))?.discord_id);
      await notifyUser(await loadProfile(t.assignee), "rework", `Vissza javításra: #${t.number} ${t.title}`, (p.note as string) || "Nézd meg a megjegyzéseket a tasknál.", t);
      break;
    }
    case "task.released":
      if (!t) break;
      await syncTaskThread(t);
      await notifyUser(await loadProfile(p.assignee), "claimed", `Visszakerült a poolba: #${t.number} ${t.title}`, "Egy lead visszarakta a taskot a poolba.", t);
      break;
    case "task.deleted":
      if (!dc.discordEnabled()) break;
      if (p.discord_thread_id) await dc.deleteChannel(p.discord_thread_id as string);
      else if (p.discord_channel_id && p.discord_message_id) await dc.deleteMessage(p.discord_channel_id as string, p.discord_message_id as string);
      break;
    case "activity.comment":
      await mirrorComment(p.activity_id);
      return; // hozzászólásról nem megy kimenő webhook
    case "task.deadline": {
      if (!t) break;
      const label = p.kind === "overdue" ? "lejárt" : p.kind === "24h" ? "holnap jár le" : "2 nap múlva jár le";
      if (t.assignee) await notifyUser(await loadProfile(t.assignee), "deadline", `Határidő: #${t.number} ${t.title}`, `A task határideje ${label} (${t.deadline}).`, t);
      else if (p.kind === "overdue" && process.env.DISCORD_LEADS_CHANNEL_ID && dc.discordEnabled())
        await dc.postMessage(process.env.DISCORD_LEADS_CHANNEL_ID, { content: `⏰ Lejárt, de senki nem vállalta: **#${t.number} ${t.title}**`, embeds: [dc.taskEmbed(t)] });
      break;
    }
    case "bonus.created":
      await notifyUser(await loadProfile(p.editor_id), "bonus", `+${p.points} extra pont`, (p.reason as string) || "Egy lead extra pontot adott.");
      break;
    case "calendar.insert":
    case "calendar.update": {
      if (!dc.discordEnabled()) break;
      const { data: ev } = await supabaseAdmin().from("calendar_events").select("*").eq("id", p.event_id as string).maybeSingle();
      if (!ev) break;
      const id = await dc.upsertScheduledEvent(ev.discord_event_id, ev);
      if (id && id !== ev.discord_event_id) await supabaseAdmin().from("calendar_events").update({ discord_event_id: id }).eq("id", ev.id);
      break;
    }
    case "member.pending": {
      const u = await loadProfile(p.user_id);
      if (!u) break;
      const leads = process.env.DISCORD_LEADS_CHANNEL_ID;
      if (leads && dc.discordEnabled()) await dc.postMessage(leads, { content: "🙋 Új jelentkező vár jóváhagyásra", embeds: [dc.memberEmbed(u)], components: dc.memberComponents(u.id) });
      const { data: leadProfiles } = await supabaseAdmin().from("profiles").select("*").eq("role", "lead").eq("status", "approved");
      for (const l of (leadProfiles || []) as Profile[]) if (l.notify?.email && l.email) await sendEmail(l.email, `Új jelentkező: ${u.display_name}`, `${APP}/team`);
      break;
    }
    case "member.approved": {
      const u = await loadProfile(p.user_id);
      if (!u) break;
      if (u.discord_id && dc.discordEnabled()) {
        await dc.sendDM(u.discord_id, { content: `**Üdv a Grid Projectben, ${u.display_name}!** 🎉\nA hozzáférésedet jóváhagyták, mostantól beléphetsz: ${APP}` });
        await dc.syncDiscordRole(u.discord_id, u.role);
      }
      if (u.email) await sendEmail(u.email, "Hozzáférés jóváhagyva – Grid Project", `A hozzáférésedet jóváhagyták: ${APP}`);
      break;
    }
    case "member.rejected": {
      const u = await loadProfile(p.user_id);
      if (u?.discord_id && dc.discordEnabled()) await dc.sendDM(u.discord_id, { content: `A Grid Project hozzáférésed nem lett jóváhagyva.${p.reason ? `\nIndoklás: ${p.reason}` : ""}` });
      break;
    }
    case "profile.role": {
      const u = await loadProfile(p.user_id);
      if (u?.discord_id) await dc.syncDiscordRole(u.discord_id, u.role);
      break;
    }
    case "calendar.delete":
      if (p.discord_event_id && dc.discordEnabled()) await dc.deleteScheduledEvent(p.discord_event_id as string);
      break;
  }
  await deliverWebhooks(row.type, { ...p, task: t ? { id: t.id, number: t.number, title: t.title, status: t.status, points: t.points, assignee: t.assignee, deadline: t.deadline } : undefined });
}

/** Feldolgozza a függő outbox sorokat (egyszerre max 25-öt). */
export async function processOutbox() {
  const db = supabaseAdmin();
  const now = new Date().toISOString();
  const { data: rows } = await db.from("outbox").select("id,type,payload,attempts").is("processed_at", null).lt("attempts", 8)
    .or(`locked_until.is.null,locked_until.lt.${now}`).order("id").limit(25);
  let done = 0;
  for (const row of (rows || []) as Row[]) {
    // bérlet: 2 percig csak ez a feldolgozó dolgozhat a soron, így a percenkénti újrapróbálás nem kezdi újra, amíg fut
    const { data: locked } = await db.from("outbox")
      .update({ attempts: row.attempts + 1, locked_until: new Date(Date.now() + 120_000).toISOString() })
      .eq("id", row.id).eq("attempts", row.attempts).is("processed_at", null).select("id").maybeSingle();
    if (!locked) continue;
    try {
      await handle(row);
      await db.from("outbox").update({ processed_at: new Date().toISOString(), last_error: null }).eq("id", row.id);
      done++;
    } catch (e) {
      await db.from("outbox").update({ last_error: String(e).slice(0, 2000), locked_until: null }).eq("id", row.id);
    }
  }
  return done;
}
