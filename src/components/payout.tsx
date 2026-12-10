"use client";
import * as React from "react";
import { CheckCircle2, Clock, Coins, Inbox } from "lucide-react";
import { useStore } from "./data-provider";
import { Card } from "./ui/card";
import { BrushBadge, Label } from "./ui/brand";
import { Select } from "./ui/input";
import { cn, huf, dayDiff } from "@/lib/utils";

// GRID paletta: lime, lila, fehér és ezek árnyalatai
const CHART = ["#b0f700", "#6815ec", "#ffffff", "#8b4dff", "#d4ff5c", "#4a0fb0", "#9aa0a6", "#c9a6ff"];

export function PeriodSelect() {
  const { periods, periodSel, setPeriodSel } = useStore();
  return (
    <Select aria-label="Időszak" value={periodSel || ""} onChange={(e) => setPeriodSel(e.target.value)} className="h-8 max-w-[150px]">
      {periods.length ? periods.map((p) => <option key={p.id} value={p.id}>{p.name}</option>) : <option value="">Nincs időszak</option>}
    </Select>
  );
}

function Donut({ rows, total }: { rows: { id: string; v: number }[]; total: number }) {
  const R = 100, r0 = 62, cx = 110, cy = 110;
  let a = -Math.PI / 2;
  const pt = (ang: number, rad: number) => [cx + rad * Math.cos(ang), cy + rad * Math.sin(ang)];
  return (
    <svg viewBox="0 0 220 220" className="mx-auto h-[220px] w-[220px]" role="img" aria-label="Az editor keret pontarányos elosztása">
      {!total && <circle cx={cx} cy={cy} r={(R + r0) / 2} fill="none" stroke="var(--muted)" strokeWidth={R - r0} />}
      {rows.length === 1 && <circle cx={cx} cy={cy} r={(R + r0) / 2} fill="none" stroke={CHART[0]} strokeWidth={R - r0} />}
      {rows.length > 1 && rows.map(({ id, v }, i) => {
        const sw = (v / total) * Math.PI * 2, b = a + sw, L = sw > Math.PI ? 1 : 0;
        const [x1, y1] = pt(a, R), [x2, y2] = pt(b, R), [x3, y3] = pt(b, r0), [x4, y4] = pt(a, r0);
        a = b;
        return <path key={id} d={`M${x1} ${y1}A${R} ${R} 0 ${L} 1 ${x2} ${y2}L${x3} ${y3}A${r0} ${r0} 0 ${L} 0 ${x4} ${y4}Z`} fill={CHART[i % CHART.length]} stroke="var(--card)" strokeWidth={2} />;
      })}
      <text x={cx} y={cy - 2} textAnchor="middle" fill="var(--foreground)" fontWeight={900} fontStyle="italic" fontFamily="var(--font-display)" fontSize={30}>{total}</text>
      <text x={cx} y={cy + 20} textAnchor="middle" fill="var(--muted-foreground)" fontSize={11} fontWeight={700} letterSpacing="0.14em">PONT</text>
    </svg>
  );
}

export function PayoutCard() {
  const { points, editorPool, leadUI, revenue, leadPct, periodSel, nm } = useStore();
  const rows = points.filter((p) => p.points > 0).map((p) => ({ id: p.user_id, v: p.points }));
  const total = rows.reduce((s, r) => s + r.v, 0);
  const rev = periodSel ? revenue[periodSel] || 0 : 0;
  const lp = leadPct ?? 60;
  return (
    <Card className="xl:sticky xl:top-20">
      <div className="grid gap-3 px-6 pt-7">
        <h2><Label className="whitespace-nowrap">Editor kifizetés</Label></h2>
        <div className="flex items-center justify-between gap-3"><p className="micro text-white/60">Pontarányos elosztás</p><PeriodSelect /></div>
      </div>
      <div className="mt-4"><Donut rows={rows} total={total} /></div>
      <div className="mt-4 px-6">
        {leadUI ? (
          <>
            <div className="flex justify-between text-sm"><span className="inline-flex items-center gap-1.5 text-muted-foreground"><span className="size-2 rounded-full bg-white" />Leadek {lp}%</span><span className="num">{huf((rev * lp) / 100)}</span></div>
            <div className="mt-1 flex justify-between text-sm"><span className="inline-flex items-center gap-1.5 text-muted-foreground"><span className="size-2 rounded-full bg-lime" />Editorok {100 - lp}%</span><span className="font-display text-lime num">{huf(editorPool)}</span></div>
            <div className="mt-3 h-2 -skew-x-12 overflow-hidden rounded-sm bg-white/25"><div className="h-full bg-lime" style={{ width: `${100 - lp}%` }} /></div>
          </>
        ) : (
          <div className="flex items-center justify-between gap-2 rounded-sm border border-lime/30 bg-lime/10 px-3 py-2.5">
            <span className="micro inline-flex items-center gap-1.5 text-white/80"><span className="size-2 rounded-full bg-lime" />Editor keret</span>
            <span className="font-display text-lg text-lime num">{huf(editorPool)}</span>
          </div>
        )}
      </div>
      <ul className="grid px-6 pb-2 pt-2">
        {!rows.length && <li className="py-2 text-sm text-muted-foreground">Ebben az időszakban még nincs jóváhagyott pont.</li>}
        {rows.map((r, i) => (
          <li key={r.id} className="flex items-center gap-2 border-b py-2 text-sm last:border-0">
            <span className="size-2.5 shrink-0 rounded-[2px]" style={{ background: CHART[i % CHART.length] }} />
            <span className="flex-1 truncate">{nm(r.id)} <span className="text-muted-foreground num">{r.v} p · {((r.v / total) * 100).toFixed(1)}%</span></span>
            <span className="whitespace-nowrap font-medium num">{huf((editorPool * r.v) / total)}</span>
          </li>
        ))}
      </ul>
      <p className="border-t px-6 pb-6 pt-2 text-xs italic text-muted-foreground">A pont a lead jóváhagyásakor számít, a jóváhagyáskor aktív időszakhoz.</p>
    </Card>
  );
}

function Stat({ label, value, sub, icon: Icon, tone }: { label: string; value: React.ReactNode; sub: string; icon: React.ComponentType<{ className?: string }>; tone: string }) {
  return (
    <Card className="grid gap-1 px-6 py-5">
      <div className="flex items-center justify-between gap-2"><span className="micro text-white/70">{label}</span><span className={cn("flex size-8 -skew-x-6 items-center justify-center rounded-sm", tone)}><Icon className="size-4 skew-x-6" /></span></div>
      <div className="whitespace-nowrap font-display text-3xl leading-tight num sm:text-[34px]">{value}</div>
      <div className="truncate text-xs italic text-muted-foreground">{sub}</div>
    </Card>
  );
}
const tB = "bg-lime text-ink", tA = "bg-white text-ink", tG = "bg-lime/15 text-lime ring-1 ring-lime/40", tV = "bg-purple text-white";

/** Lead: négy összesítő kártya felül. Editornak nem jelenik meg. */
export function StatsCards() {
  const { tasks, leadUI, editorPool, points, periods, periodSel, leadPct } = useStore();
  if (!leadUI) return null;
  const p = periods.find((x) => x.id === periodSel);
  const open = tasks.filter((t) => t.status === "open").length;
  const active = tasks.filter((t) => t.status === "assigned" || t.status === "review").length;
  const review = tasks.filter((t) => t.status === "review").length;
  const late = tasks.filter((t) => t.status !== "done" && (dayDiff(t.deadline) ?? 0) < 0).length;
  const pts = points.reduce((s, r) => s + r.points, 0);
  return (
    <section className="grid grid-cols-2 gap-4 xl:grid-cols-4">
      <Stat label="Szabad a poolban" value={open} sub="elvállalható task" icon={Inbox} tone={tB} />
      <Stat label="Folyamatban" value={active} sub={(review ? `${review} ellenőrzésre vár` : "nincs ellenőrzésre váró") + (late ? ` · ${late} lejárt` : "")} icon={Clock} tone={tA} />
      <Stat label="Editor keret" value={huf(editorPool)} sub={p ? `${p.name} · ${100 - (leadPct ?? 60)}%` : "nincs időszak"} icon={Coins} tone={tG} />
      <Stat label="Jóváhagyott pont" value={pts} sub={p?.name || "—"} icon={CheckCircle2} tone={tV} />
    </section>
  );
}

/** Editor: saját pontok és várható kifizetés az oldal alján. */
export function MySummary() {
  const { leadUI, viewer, points, editorPool, periods, periodSel, bonuses } = useStore();
  if (leadUI) return null;
  const p = periods.find((x) => x.id === periodSel);
  const total = points.reduce((s, r) => s + r.points, 0);
  const mine = points.find((r) => r.user_id === viewer)?.points || 0;
  const myB = bonuses.filter((b) => b.period_id === periodSel && b.editor_id === viewer);
  const bPts = myB.reduce((s, b) => s + b.points, 0);
  return (
    <section className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Stat label="Saját pontjaim" value={mine} sub={(total ? `${((mine / total) * 100).toFixed(1)}% a csapat ${total} pontjából` : "még nincs jóváhagyott pont") + (bPts ? ` · ebből ${bPts} extra` : "")} icon={CheckCircle2} tone={tV} />
        <Stat label="Várható kifizetésem" value={huf(total ? (editorPool * mine) / total : 0)} sub={p ? `${p.name} · a pontok arányában` : "nincs időszak"} icon={Coins} tone={tG} />
      </div>
      {myB.length > 0 && (
        <Card>
          <div className="px-6 pb-3 pt-6"><Label>Extra pontjaim</Label></div>
          {myB.map((b) => (
            <div key={b.id} className="flex items-center gap-3 border-t px-6 py-3 text-sm">
              <BrushBadge tone="lime" className="num">+{b.points} p</BrushBadge>
              <span className="flex-1 truncate">{b.reason}</span>
            </div>
          ))}
        </Card>
      )}
    </section>
  );
}
