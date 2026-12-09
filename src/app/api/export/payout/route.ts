import { createClient } from "@/lib/supabase/server";

/** Kifizetési kimutatás CSV-ben (csak lead): editoronként pontok, arány, összeg + tételes lista. */
export async function GET(req: Request) {
  const period = new URL(req.url).searchParams.get("period");
  const supabase = await createClient();
  const { data: lead } = await supabase.rpc("is_lead");
  if (!lead || !period) return new Response("forbidden", { status: 403 });
  const [{ data: p }, { data: pts }, { data: pool }, { data: profiles }, { data: tasks }, { data: bonuses }] = await Promise.all([
    supabase.from("periods").select("name").eq("id", period).single(),
    supabase.rpc("period_points", { p_period: period }),
    supabase.rpc("editor_pool", { p_period: period }),
    supabase.from("profiles").select("id,display_name,email"),
    supabase.from("tasks").select("number,title,points,assignee,done_at").eq("status", "done").eq("period_id", period),
    supabase.from("bonuses").select("editor_id,points,reason,created_at").eq("period_id", period),
  ]);
  const nm = new Map((profiles || []).map((x) => [x.id, x.display_name]));
  const rows = (pts || []) as { user_id: string; points: number }[];
  const total = rows.reduce((a, r) => a + Number(r.points), 0);
  const q = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const out = [["Időszak", p?.name], ["Editor keret (Ft)", Math.round(Number(pool || 0))], [], ["Név", "Pont", "Arány %", "Összeg (Ft)"]];
  for (const r of rows) out.push([nm.get(r.user_id), r.points, total ? ((Number(r.points) / total) * 100).toFixed(2) : "0", Math.round(total ? (Number(pool) * Number(r.points)) / total : 0)]);
  out.push([], ["Tételek"], ["Típus", "Név", "Tétel", "Pont", "Dátum"]);
  for (const t of tasks || []) out.push(["Task", nm.get(t.assignee), `#${t.number} ${t.title}`, t.points, String(t.done_at || "").slice(0, 10)]);
  for (const b of bonuses || []) out.push(["Extra pont", nm.get(b.editor_id), b.reason, b.points, String(b.created_at).slice(0, 10)]);
  const csv = "\uFEFF" + out.map((r) => r.map(q).join(";")).join("\r\n");
  const fname = `kifizetes-${(p?.name || "idoszak").replace(/[^\p{L}\p{N}]+/gu, "-")}.csv`;
  return new Response(csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(fname)}` } });
}
