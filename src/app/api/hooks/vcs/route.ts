import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { supabaseAdmin } from "@/lib/supabase/admin";

/**
 * Verziókezelő webhook (Lore, Git, GitHub…). Ha egy commit üzenete hivatkozik egy taskra (#42 vagy GRID-42),
 * a commit linkként felkerül a taskra; ha a "kész/done/fix/closes" szó is benne van, a task ellenőrzésre kerül.
 * Hitelesítés: X-Grid-Secret fejléc vagy ?secret= paraméter = VCS_WEBHOOK_SECRET.
 * Törzs: GitHub push payload (commits[]) vagy { message, url?, author? } / { commits: [{ message, url }] }.
 */
export async function POST(req: Request) {
  const secret = req.headers.get("x-grid-secret") || new URL(req.url).searchParams.get("secret") || "";
  const expected = process.env.VCS_WEBHOOK_SECRET || "";
  if (!expected || secret.length !== expected.length || !timingSafeEqual(Buffer.from(secret), Buffer.from(expected)))
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const commits: { message: string; url?: string; id?: string }[] = body.commits?.length ? body.commits : body.message ? [body] : [];
  const db = supabaseAdmin();
  let touched = 0;
  for (const c of commits) {
    const refs = [...String(c.message).matchAll(/(?:#|GRID-)(\d{1,7})\b/gi)].map((m) => Number(m[1]));
    const done = /\b(kész|done|fix(es|ed)?|close[sd]?|resolve[sd]?)\b/i.test(c.message);
    for (const n of new Set(refs)) {
      const { data: t } = await db.from("tasks").select("id,status").eq("number", n).maybeSingle();
      if (!t) continue;
      touched++;
      if (c.url?.startsWith("https://"))
        await db.from("attachments").insert({ task_id: t.id, kind: "link", name: `Commit: ${c.message.split("\n")[0].slice(0, 120)}`, url: c.url });
      if (done && t.status === "assigned") await db.from("tasks").update({ status: "review", submitted_at: new Date().toISOString() }).eq("id", t.id);
    }
  }
  return NextResponse.json({ ok: true, touched });
}
