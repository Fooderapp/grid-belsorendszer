import "server-only";
import type { Task } from "./types";
import { CATEGORY, STATUS_LABEL } from "./types";

const API = "https://discord.com/api/v10";
const APP_URL = process.env.NEXT_PUBLIC_APP_URL || "";
export const discordEnabled = () => !!process.env.DISCORD_BOT_TOKEN;

async function dfetch(path: string, init: RequestInit = {}) {
  const res = await fetch(API + path, {
    ...init,
    headers: { Authorization: `Bot ${process.env.DISCORD_BOT_TOKEN}`, "Content-Type": "application/json", ...(init.headers || {}) },
  });
  if (res.status === 429) {
    const j = await res.json().catch(() => ({}));
    await new Promise((r) => setTimeout(r, Math.ceil(((j as { retry_after?: number }).retry_after || 1) * 1000)));
    return dfetch(path, init);
  }
  if (!res.ok && res.status !== 404) throw new Error(`Discord ${res.status}: ${await res.text()}`);
  return res.status === 204 || res.status === 404 ? null : res.json();
}

const STATUS_COLOR: Record<string, number> = { open: 0x3b82f6, assigned: 0xf59e0b, review: 0x8b5cf6, done: 0x10b981 };
const CAT_EMOJI: Record<string, string> = { design: "🎨", ue: "🧊", cpp: "💻" };

export function taskEmbed(t: Task, assigneeName?: string | null) {
  return {
    title: `${CAT_EMOJI[t.category] || ""} #${t.number} · ${t.title}`.slice(0, 256),
    url: `${APP_URL}/?task=${t.id}`,
    color: STATUS_COLOR[t.status],
    fields: [
      { name: "Státusz", value: STATUS_LABEL[t.status], inline: true },
      { name: "Pont", value: String(t.points), inline: true },
      { name: "Határidő", value: t.deadline || "—", inline: true },
      { name: "Típus", value: CATEGORY[t.category].label, inline: true },
      ...(assigneeName ? [{ name: "Felelős", value: assigneeName, inline: true }] : []),
    ],
  };
}

export function taskComponents(t: Task, context: "pool" | "leads" | "personal") {
  const buttons: object[] = [];
  if (context === "pool" && t.status === "open") buttons.push({ type: 2, style: 1, label: "Elvállalom", custom_id: `claim:${t.id}` });
  if (context === "personal" && t.status === "assigned") buttons.push({ type: 2, style: 3, label: "Kész, ellenőrzésre", custom_id: `submit:${t.id}` });
  if (context === "leads" && t.status === "review") {
    buttons.push({ type: 2, style: 3, label: "Jóváhagyás", custom_id: `approve:${t.id}` });
    buttons.push({ type: 2, style: 2, label: "Vissza javításra", custom_id: `rework:${t.id}` });
  }
  buttons.push({ type: 2, style: 5, label: "Megnyitás", url: `${APP_URL}/?task=${t.id}` });
  return [{ type: 1, components: buttons }];
}

export function memberEmbed(p: { id: string; display_name: string; full_name: string | null; skills: string[]; bio: string; portfolio_url: string | null; discord_id: string | null; avatar_url: string | null }) {
  const SK: Record<string, string> = { design: "Design", ue: "Unreal Engine", cpp: "C++" };
  return {
    title: `Új jelentkező: ${p.display_name}`,
    url: `${APP_URL}/team`,
    color: 0x6815ec,
    thumbnail: p.avatar_url ? { url: p.avatar_url } : undefined,
    description: (p.bio || "").slice(0, 1500) || undefined,
    fields: [
      { name: "Teljes név", value: p.full_name || "—", inline: true },
      { name: "Discord", value: p.discord_id ? `<@${p.discord_id}>` : "—", inline: true },
      { name: "Szakterület", value: p.skills.map((s) => SK[s] || s).join(", ") || "—", inline: true },
      ...(p.portfolio_url ? [{ name: "Portfólió", value: p.portfolio_url }] : []),
    ],
  };
}
export function memberComponents(userId: string) {
  return [{ type: 1, components: [
    { type: 2, style: 3, label: "Jóváhagyás (editor)", custom_id: `approve_member:${userId}` },
    { type: 2, style: 4, label: "Elutasítás", custom_id: `reject_member:${userId}` },
    { type: 2, style: 5, label: "Megnyitás", url: `${APP_URL}/team` },
  ] }];
}

export async function postMessage(channelId: string, body: object) {
  return dfetch(`/channels/${channelId}/messages`, { method: "POST", body: JSON.stringify(body) }) as Promise<{ id: string } | null>;
}
export async function editMessage(channelId: string, messageId: string, body: object) {
  return dfetch(`/channels/${channelId}/messages/${messageId}`, { method: "PATCH", body: JSON.stringify(body) });
}
export async function deleteMessage(channelId: string, messageId: string) {
  return dfetch(`/channels/${channelId}/messages/${messageId}`, { method: "DELETE" });
}

export async function sendDM(discordUserId: string, body: object) {
  const ch = (await dfetch(`/users/@me/channels`, { method: "POST", body: JSON.stringify({ recipient_id: discordUserId }) })) as { id: string } | null;
  if (ch) await postMessage(ch.id, body);
}

/** Discord szerver-esemény (külső helyszín) a naptár eseményeihez. */
export async function upsertScheduledEvent(existingId: string | null, ev: { title: string; date: string; time: string | null; note: string }) {
  const guild = process.env.DISCORD_GUILD_ID;
  if (!guild) return null;
  const start = new Date(`${ev.date}T${ev.time || "10:00"}:00+01:00`);
  if (start.getTime() < Date.now()) return existingId; // múltbeli eseményt a Discord nem fogad el
  const end = new Date(start.getTime() + 60 * 60 * 1000);
  const body = {
    name: ev.title.slice(0, 100),
    description: ev.note.slice(0, 1000),
    scheduled_start_time: start.toISOString(),
    scheduled_end_time: end.toISOString(),
    privacy_level: 2,
    entity_type: 3,
    entity_metadata: { location: "Grid Project" },
  };
  const res = existingId
    ? await dfetch(`/guilds/${guild}/scheduled-events/${existingId}`, { method: "PATCH", body: JSON.stringify(body) })
    : await dfetch(`/guilds/${guild}/scheduled-events`, { method: "POST", body: JSON.stringify(body) });
  return (res as { id?: string } | null)?.id || existingId;
}
export async function deleteScheduledEvent(id: string) {
  const guild = process.env.DISCORD_GUILD_ID;
  if (guild) await dfetch(`/guilds/${guild}/scheduled-events/${id}`, { method: "DELETE" });
}

/** App szerep → Discord szerep (ha be van állítva). */
export async function syncDiscordRole(discordUserId: string, role: "lead" | "editor") {
  const guild = process.env.DISCORD_GUILD_ID, lead = process.env.DISCORD_LEAD_ROLE_ID, editor = process.env.DISCORD_EDITOR_ROLE_ID;
  if (!guild || !lead || !editor) return;
  const add = role === "lead" ? lead : editor, remove = role === "lead" ? editor : lead;
  await dfetch(`/guilds/${guild}/members/${discordUserId}/roles/${add}`, { method: "PUT" });
  await dfetch(`/guilds/${guild}/members/${discordUserId}/roles/${remove}`, { method: "DELETE" });
}

// ───────────────────────── Fórumok, szálak, webhookok ─────────────────────────
export const BOT_ID = () => process.env.DISCORD_APPLICATION_ID || "";
export const SILENT = 4096; // SUPPRESS_NOTIFICATIONS: megjelenik, de nem csipog
const VIEW = 1 << 10, SEND = 1 << 11, HISTORY = 1 << 16, ATTACH = 1 << 15, EMBED = 1 << 14;
const SEND_THREADS = 2 ** 38, MANAGE_THREADS = 2 ** 34, MANAGE_WEBHOOKS = 1 << 29, MANAGE_CHANNELS = 1 << 4;

type Channel = { id: string; type: number; name: string; parent_id?: string | null; permission_overwrites?: { id: string; type: number; allow: string; deny: string }[]; available_tags?: { id: string; name: string }[] };
type Msg = { id: string; content: string; author: { id: string; username: string; global_name?: string | null; avatar?: string | null; bot?: boolean }; webhook_id?: string; type: number; attachments?: { url: string; filename: string }[]; timestamp: string };

export async function getChannel(id: string) {
  return dfetch(`/channels/${id}`) as Promise<Channel | null>;
}
export async function deleteChannel(id: string) {
  return dfetch(`/channels/${id}`, { method: "DELETE" });
}
export async function patchChannel(id: string, body: object) {
  return dfetch(`/channels/${id}`, { method: "PATCH", body: JSON.stringify(body) });
}
/** null, ha a szál már nem létezik (törölték). */
export async function getMessages(channelId: string, after?: string | null) {
  return (await dfetch(`/channels/${channelId}/messages?limit=50${after ? `&after=${after}` : ""}`)) as Msg[] | null;
}

/** Gondoskodik róla, hogy a fórumban legyenek kategória-címkék (Design / Unreal Engine / C++). */
export async function forumTagIds(channelId: string, wanted: string[]) {
  const ch = await getChannel(channelId);
  if (!ch) return [];
  let tags = ch.available_tags || [];
  const missing = wanted.filter((w) => !tags.some((t) => t.name === w));
  if (missing.length) {
    try {
      const upd = (await patchChannel(channelId, { available_tags: [...tags.map((t) => ({ id: t.id, name: t.name })), ...missing.map((name) => ({ name }))] })) as Channel | null;
      tags = upd?.available_tags || tags;
    } catch { /* nincs csatorna-kezelési jog: címkék nélkül megy tovább */ }
  }
  return wanted.map((w) => tags.find((t) => t.name === w)?.id).filter(Boolean) as string[];
}

/** Új fórumposzt. A Discordban a poszt maga egy szál; az indító üzenet azonosítója megegyezik a szál azonosítójával. */
export async function createForumPost(forumId: string, name: string, message: object, tagIds: string[] = []) {
  return dfetch(`/channels/${forumId}/threads`, {
    method: "POST",
    body: JSON.stringify({ name: name.slice(0, 100), auto_archive_duration: 10080, applied_tags: tagIds.slice(0, 5), message }),
  }) as Promise<{ id: string } | null>;
}

/** Webhook a fórum csatornához, hogy a portálon írt hozzászólás a szerző nevével jelenjen meg. */
export async function createWebhook(channelId: string) {
  return dfetch(`/channels/${channelId}/webhooks`, { method: "POST", body: JSON.stringify({ name: "Grid Project" }) }) as Promise<{ id: string; token: string } | null>;
}
export async function executeWebhook(id: string, token: string, threadId: string, body: object) {
  const res = await fetch(`${API}/webhooks/${id}/${token}?wait=true&thread_id=${threadId}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Discord webhook ${res.status}: ${await res.text()}`);
  return res.json() as Promise<{ id: string }>;
}

export async function guildChannels() {
  return ((await dfetch(`/guilds/${process.env.DISCORD_GUILD_ID}/channels`)) || []) as Channel[];
}
async function leadRoleId() {
  if (process.env.DISCORD_LEAD_ROLE_ID) return process.env.DISCORD_LEAD_ROLE_ID;
  const roles = ((await dfetch(`/guilds/${process.env.DISCORD_GUILD_ID}/roles`)) || []) as { id: string; name: string }[];
  return roles.find((r) => r.name.toLowerCase() === "lead")?.id || null;
}

/**
 * A tag saját "tasks" fóruma. Megkeresi azt a kategóriát, amelyre a tagnak külön (név szerinti) láthatósága van,
 * és abban a fórum csatornát. Ha nincs ilyen kategória, létrehozza: csak ő, a leadek és a bot látja.
 */
export async function findOrCreatePersonalForum(discordUserId: string, displayName: string) {
  const guild = process.env.DISCORD_GUILD_ID!;
  const chans = await guildChannels();
  const canView = (c: Channel) => c.permission_overwrites?.some((o) => o.type === 1 && o.id === discordUserId && (BigInt(o.allow) & BigInt(VIEW)) !== 0n);
  const cats = chans.filter((c) => c.type === 4 && canView(c));
  for (const cat of cats) {
    const forums = chans.filter((c) => c.type === 15 && c.parent_id === cat.id);
    const f = forums.find((c) => /task/i.test(c.name)) || forums[0];
    if (f) return f.id;
  }
  // Van saját kategóriája, de nincs benne fórum → létrehozunk egyet (a kategória jogait örökli)
  if (cats[0]) {
    const f = (await dfetch(`/guilds/${guild}/channels`, { method: "POST", body: JSON.stringify({ name: "tasks", type: 15, parent_id: cats[0].id }) })) as Channel | null;
    return f?.id || null;
  }
  // Nincs saját kategóriája → új privát kategória + fórum
  const lead = await leadRoleId();
  const member = String(VIEW | SEND | HISTORY | ATTACH | EMBED | SEND_THREADS);
  const overwrites = [
    { id: guild, type: 0, deny: String(VIEW), allow: "0" },
    { id: discordUserId, type: 1, allow: member, deny: "0" },
    { id: BOT_ID(), type: 1, allow: String(BigInt(member) | BigInt(MANAGE_THREADS) | BigInt(MANAGE_WEBHOOKS) | BigInt(MANAGE_CHANNELS)), deny: "0" },
    ...(lead ? [{ id: lead, type: 0, allow: member, deny: "0" }] : []),
  ];
  const cat = (await dfetch(`/guilds/${guild}/channels`, { method: "POST", body: JSON.stringify({ name: displayName.slice(0, 90), type: 4, permission_overwrites: overwrites }) })) as Channel | null;
  if (!cat) return null;
  const f = (await dfetch(`/guilds/${guild}/channels`, { method: "POST", body: JSON.stringify({ name: "tasks", type: 15, parent_id: cat.id, permission_overwrites: overwrites }) })) as Channel | null;
  return f?.id || null;
}
export type { Msg as DiscordMessage };

/** A szerver fórum csatornái a kategóriájuk nevével (a leadek ebből választják ki a tagok saját fórumát). */
export async function listForums() {
  const chans = await guildChannels();
  const cat = new Map(chans.filter((c) => c.type === 4).map((c) => [c.id, c.name]));
  return chans.filter((c) => c.type === 15).map((c) => ({ id: c.id, name: c.name, category: c.parent_id ? cat.get(c.parent_id) || "" : "" }))
    .sort((a, b) => (a.category + a.name).localeCompare(b.category + b.name, "hu"));
}
