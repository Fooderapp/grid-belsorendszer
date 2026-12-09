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

export function taskComponents(t: Task, context: "pool" | "leads") {
  const buttons: object[] = [];
  if (context === "pool" && t.status === "open") buttons.push({ type: 2, style: 1, label: "Elvállalom", custom_id: `claim:${t.id}` });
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
