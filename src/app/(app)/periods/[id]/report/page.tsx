import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { huf } from "@/lib/utils";
import { PrintButton } from "./print-button";

/** Nyomtatható kifizetési kimutatás (böngészőből PDF-be menthető). Csak lead. */
export default async function Report({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: lead } = await supabase.rpc("is_lead");
  if (!lead) notFound();
  const [{ data: p }, { data: pts }, { data: pool }, { data: fin }, { data: fs }, { data: profiles }, { data: tasks }, { data: bonuses }] = await Promise.all([
    supabase.from("periods").select("name").eq("id", id).single(),
    supabase.rpc("period_points", { p_period: id }),
    supabase.rpc("editor_pool", { p_period: id }),
    supabase.from("period_finance").select("revenue").eq("period_id", id).maybeSingle(),
    supabase.from("finance_settings").select("lead_pct").eq("id", 1).single(),
    supabase.from("profiles").select("id,display_name"),
    supabase.from("tasks").select("number,title,points,assignee,done_at").eq("status", "done").eq("period_id", id).order("done_at"),
    supabase.from("bonuses").select("editor_id,points,reason,created_at").eq("period_id", id),
  ]);
  if (!p) notFound();
  const nm = new Map((profiles || []).map((x) => [x.id, x.display_name as string]));
  const rows = (pts || []) as { user_id: string; points: number }[];
  const total = rows.reduce((a, r) => a + Number(r.points), 0);
  const rev = Number(fin?.revenue || 0), lp = Number(fs?.lead_pct ?? 60);
  return (
    <div className="mx-auto w-full max-w-3xl rounded-xl border bg-card p-8 print:border-0 print:p-0 print:shadow-none">
      <div className="flex items-start justify-between gap-4">
        <div><div className="text-sm text-muted-foreground">Grid Project · kifizetési kimutatás</div><h1 className="text-2xl font-semibold">{p.name}</h1></div>
        <PrintButton />
      </div>
      <dl className="mt-6 grid grid-cols-3 gap-4 text-sm">
        <div><dt className="text-muted-foreground">Bevétel</dt><dd className="text-lg font-semibold num">{huf(rev)}</dd></div>
        <div><dt className="text-muted-foreground">Leadek ({lp}%)</dt><dd className="text-lg font-semibold num">{huf((rev * lp) / 100)}</dd></div>
        <div><dt className="text-muted-foreground">Editor keret ({100 - lp}%)</dt><dd className="text-lg font-semibold num">{huf(Number(pool || 0))}</dd></div>
      </dl>
      <table className="mt-8 w-full text-sm">
        <thead><tr className="border-b text-left text-muted-foreground"><th className="py-2 font-medium">Editor</th><th className="py-2 text-right font-medium">Pont</th><th className="py-2 text-right font-medium">Arány</th><th className="py-2 text-right font-medium">Összeg</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.user_id} className="border-b">
              <td className="py-2">{nm.get(r.user_id)}</td>
              <td className="py-2 text-right num">{r.points}</td>
              <td className="py-2 text-right num">{total ? ((Number(r.points) / total) * 100).toFixed(1) : 0}%</td>
              <td className="py-2 text-right font-medium num">{huf(total ? (Number(pool) * Number(r.points)) / total : 0)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <h2 className="mt-8 text-sm font-semibold">Tételek</h2>
      <table className="mt-2 w-full text-xs">
        <tbody>
          {(tasks || []).map((t) => <tr key={t.number} className="border-b"><td className="py-1.5 text-muted-foreground num">{String(t.done_at).slice(0, 10)}</td><td className="py-1.5">#{t.number} {t.title}</td><td className="py-1.5">{nm.get(t.assignee)}</td><td className="py-1.5 text-right num">{t.points} p</td></tr>)}
          {(bonuses || []).map((b, i) => <tr key={i} className="border-b"><td className="py-1.5 text-muted-foreground num">{String(b.created_at).slice(0, 10)}</td><td className="py-1.5">Extra pont: {b.reason}</td><td className="py-1.5">{nm.get(b.editor_id)}</td><td className="py-1.5 text-right num">{b.points} p</td></tr>)}
        </tbody>
      </table>
    </div>
  );
}
