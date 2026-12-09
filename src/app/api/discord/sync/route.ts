import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import * as dc from "@/lib/discord";

export const maxDuration = 60;

/**
 * Discord → portál: percenként beolvassa az aktív task-szálak új üzeneteit, és beírja őket a task aktivitásába.
 * A bot saját üzeneteit és a portálról átküldött (webhookos) hozzászólásokat kihagyja, hogy ne duplázódjanak.
 */
export async function POST(req: Request) {
  if (!process.env.DISPATCH_SECRET || req.headers.get("x-dispatch-secret") !== process.env.DISPATCH_SECRET)
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!dc.discordEnabled()) return NextResponse.json({ synced: 0 });
  const db = supabaseAdmin();
  const since = new Date(Date.now() - 2 * 86400_000).toISOString();
  const { data: tasks } = await db.from("tasks").select("id,discord_thread_id,discord_last_msg,status,done_at")
    .not("discord_thread_id", "is", null).or(`status.neq.done,done_at.gt.${since}`).limit(60);
  const { data: hooks } = await db.from("discord_webhooks").select("webhook_id");
  const ourHooks = new Set((hooks || []).map((h) => h.webhook_id));
  const { data: people } = await db.from("profiles").select("id,discord_id").not("discord_id", "is", null);
  const byDiscord = new Map((people || []).map((p) => [p.discord_id as string, p.id as string]));
  let synced = 0, deleted = 0;
  const started = Date.now();

  for (const t of tasks || []) {
    if (Date.now() - started > 45_000) break;
    let msgs: dc.DiscordMessage[] | null;
    try { msgs = await dc.getMessages(t.discord_thread_id!, t.discord_last_msg || t.discord_thread_id); } catch { continue; }
    if (msgs === null) {
      // A fórumposztot törölték a Discordon → a task is törlődik a portálról.
      // Előtte még egyszer ellenőrizzük, hogy tényleg ez a task jelenlegi posztja, és a csatorna valóban nem létezik.
      const { data: cur } = await db.from("tasks").select("discord_thread_id").eq("id", t.id).maybeSingle();
      if (cur?.discord_thread_id === t.discord_thread_id && (await dc.getChannel(t.discord_thread_id!)) === null) {
        await db.from("tasks").update({ discord_thread_id: null, discord_thread_parent: null }).eq("id", t.id);
        await db.from("tasks").delete().eq("id", t.id);
        deleted++;
      }
      continue;
    }
    if (!msgs.length) continue;
    msgs.sort((a, b) => (BigInt(a.id) < BigInt(b.id) ? -1 : 1));
    const rows = msgs
      .filter((m) => (m.type === 0 || m.type === 19) && m.author.id !== dc.BOT_ID() && !(m.webhook_id && ourHooks.has(m.webhook_id)) && !m.author.bot)
      .filter((m) => m.content.trim() || m.attachments?.length)
      .map((m) => ({
        task_id: t.id,
        kind: "comment",
        source: "discord",
        author_id: byDiscord.get(m.author.id) || null,
        author_name: m.author.global_name || m.author.username,
        author_avatar: m.author.avatar ? `https://cdn.discordapp.com/avatars/${m.author.id}/${m.author.avatar}.png?size=64` : null,
        body: m.content.slice(0, 4000),
        meta: m.attachments?.length ? { attachments: m.attachments.map((a) => ({ url: a.url, name: a.filename })) } : {},
        discord_message_id: m.id,
        created_at: m.timestamp,
      }));
    if (rows.length) {
      const { error } = await db.from("task_activity").upsert(rows, { onConflict: "discord_message_id", ignoreDuplicates: true });
      if (error) continue;
      synced += rows.length;
    }
    await db.from("tasks").update({ discord_last_msg: msgs[msgs.length - 1].id }).eq("id", t.id);
  }
  return NextResponse.json({ synced, deleted });
}
