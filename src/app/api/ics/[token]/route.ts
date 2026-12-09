import { supabaseAdmin } from "@/lib/supabase/admin";

const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
const d8 = (d: string) => d.replace(/-/g, "");
const fold = (line: string) => line.match(/.{1,73}/g)!.join("\r\n ");

/** Személyes naptár-feliratkozás: saját határidők + stúdió események. Google/Apple/Outlook naptárba felvehető. */
export async function GET(_req: Request, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  const db = supabaseAdmin();
  const { data: me } = await db.from("profiles").select("id,role").eq("ics_token", token.replace(/\.ics$/, "")).maybeSingle();
  if (!me) return new Response("not found", { status: 404 });
  const app = process.env.NEXT_PUBLIC_APP_URL || "";
  const [{ data: events }, { data: tasks }] = await Promise.all([
    db.from("calendar_events").select("*"),
    me.role === "lead"
      ? db.from("tasks").select("id,number,title,deadline,status").neq("status", "done").not("deadline", "is", null)
      : db.from("tasks").select("id,number,title,deadline,status").eq("assignee", me.id).neq("status", "done").not("deadline", "is", null),
  ]);
  const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Grid Project//Task pool//HU", "CALSCALE:GREGORIAN", "X-WR-CALNAME:Grid Project", "X-WR-TIMEZONE:Europe/Budapest"];
  for (const e of events || []) {
    lines.push("BEGIN:VEVENT", `UID:event-${e.id}@gridproject`, `DTSTAMP:${stamp}`);
    if (e.time) {
      const t = String(e.time).slice(0, 5).replace(":", "");
      lines.push(`DTSTART;TZID=Europe/Budapest:${d8(e.date)}T${t}00`, "DURATION:PT1H");
    } else lines.push(`DTSTART;VALUE=DATE:${d8(e.date)}`);
    lines.push(fold(`SUMMARY:${esc(e.title)}`), fold(`DESCRIPTION:${esc(e.note || "")}`), "END:VEVENT");
  }
  for (const t of tasks || []) {
    lines.push("BEGIN:VEVENT", `UID:task-${t.id}@gridproject`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${d8(t.deadline!)}`,
      fold(`SUMMARY:⏰ #${t.number} ${esc(t.title)}`), fold(`URL:${app}/?task=${t.id}`), "END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return new Response(lines.join("\r\n"), { headers: { "Content-Type": "text/calendar; charset=utf-8", "Cache-Control": "public, max-age=900" } });
}
