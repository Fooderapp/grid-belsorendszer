"use client";
import { listDiscordForums, registerDiscordCommands, setPersonalForum } from "@/app/actions";
import * as React from "react";
import { Form } from "@/components/ui/form";
import Link from "next/link";
import { ChevronRight, Copy, Download, FileText, Plus, RefreshCw, Trash2 } from "lucide-react";
import { useStore } from "./data-provider";
import { SearchCtx } from "./app-shell";
import { Card, CardHeader } from "./ui/card";
import { Button } from "./ui/button";
import { Badge } from "./ui/badge";
import { BrushBadge, Label as BrandLabel } from "./ui/brand";
import { Dialog, DialogContent } from "./ui/dialog";
import { Input, Label, Select } from "./ui/input";
import { useConfirm, useToast } from "./ui/toast";
import { Avatar, STATUS_STYLE, TaskTable } from "./task-bits";
import { MySummary, PayoutCard, StatsCards } from "./payout";
import { CalendarSection } from "./calendar";
import { supabaseBrowser } from "@/lib/supabase/client";
import { STATUS_LABEL, type Task, type TaskStatus } from "@/lib/types";
import { cn, huf, stripHtml } from "@/lib/utils";

const byDeadline = (a: Task, b: Task) => (a.deadline || "9999").localeCompare(b.deadline || "9999");

function useFiltered(filter: (t: Task) => boolean) {
  const { tasks } = useStore();
  const q = React.useContext(SearchCtx).trim().toLowerCase();
  return tasks.filter((t) => filter(t) && (!q || `${t.number} ${t.title} ${stripHtml(t.brief_html)}`.toLowerCase().includes(q)));
}

/** Közös elrendezés: (lead) kártyák felül · bal: tartalom · jobb: kifizetés · (editor) saját összesítő alul */
function Layout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <StatsCards />
      <section className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_330px]">
        <Card className="pb-2">{children}</Card>
        <PayoutCard />
      </section>
      <MySummary />
    </>
  );
}

function SectionHead({ title, sub, href, linkLabel }: { title: string; sub?: string; href?: string; linkLabel?: string }) {
  return (
    <div className="flex items-end justify-between gap-2 px-6 pb-3 pt-6">
      <div><h2><BrandLabel>{title}</BrandLabel></h2>{sub && <div className="micro mt-3 text-white/60">{sub}</div>}</div>
      {href && <Button asChild variant="ghost" size="sm"><Link href={href}>{linkLabel}<ChevronRight /></Link></Button>}
    </div>
  );
}

export function DashboardView() {
  const { tasks, leadUI, loaded } = useStore();
  const open = useFiltered((t) => t.status === "open").sort(byDeadline);
  const counts = (Object.keys(STATUS_LABEL) as TaskStatus[]).map((k) => [k, tasks.filter((t) => t.status === k).length] as const);
  const total = counts.reduce((s, c) => s + c[1], 0);
  return (
    <Layout>
      <SectionHead title="Szabad taskok" sub={`${open.length} szabad task · ${open.reduce((s, t) => s + t.points, 0)} pont`} href="/pool" linkLabel="Összes" />
      {leadUI && total > 0 && (
        <div className="px-6 pb-4">
          <div className="flex h-2.5 w-full -skew-x-12 overflow-hidden rounded-sm bg-white/8">
            {counts.filter((c) => c[1]).map(([k, n]) => <div key={k} className={STATUS_STYLE[k].dot} style={{ width: `${(n / total) * 100}%` }} title={`${STATUS_LABEL[k]}: ${n}`} />)}
          </div>
          <div className="micro mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-white/60">
            {counts.map(([k, n]) => <span key={k} className="inline-flex items-center gap-1.5"><span className={cn("size-2 rounded-full", STATUS_STYLE[k].dot)} />{STATUS_LABEL[k]} <b className="text-foreground num">{n}</b></span>)}
          </div>
        </div>
      )}
      <TaskTable tasks={open} empty={!loaded ? "Adatok betöltése…" : leadUI ? "Üres a pool. Adj hozzá egy új taskot." : "Most nincs szabad task a poolban."} />
      <SectionHead title="Naptár" sub="Események és task-határidők" href="/calendar" linkLabel="Megnyitás" />
      <CalendarSection />
    </Layout>
  );
}

const LISTS = {
  pool: { title: "Pool", desc: "Szabad taskok, amiket bárki elvállalhat.", f: (t: Task) => t.status === "open", empty: "Most nincs szabad task a poolban." },
  active: { title: "Folyamatban", desc: "Elvállalt és ellenőrzésre váró taskok.", f: (t: Task) => t.status === "assigned" || t.status === "review", empty: "Senki nem dolgozik épp tasknak." },
  done: { title: "Kész", desc: "A kiválasztott időszakban jóváhagyott taskok.", f: (t: Task) => t.status === "done", empty: "Ebben az időszakban még nincs jóváhagyott task." },
  mine: { title: "Saját", desc: "A te taskjaid.", f: (_t: Task) => true, empty: "Még nincs saját taskod. Nézz körül a poolban." },
} as const;

export function ListView({ kind }: { kind: keyof typeof LISTS }) {
  const { viewer, periodSel } = useStore();
  const L = LISTS[kind];
  let list = useFiltered((t) => L.f(t) && (kind !== "mine" || t.assignee === viewer) && (kind !== "done" || t.period_id === periodSel));
  list = kind === "done" ? list.sort((a, b) => (b.done_at || "").localeCompare(a.done_at || "")) : kind === "active" ? list.sort((a, b) => Number(b.status === "review") - Number(a.status === "review") || byDeadline(a, b)) : list.sort(byDeadline);
  return (
    <Layout>
      <CardHeader title={L.title} description={L.desc} />
      <TaskTable tasks={list} empty={L.empty} />
    </Layout>
  );
}

export function CalendarView() {
  return (
    <Layout>
      <CardHeader title="Naptár" description="Nevesített események és task-határidők. Leadként kattints kétszer egy napra új eseményhez." />
      <CalendarSection full />
    </Layout>
  );
}

/** Lead: melyik Discord fórumba kerüljenek a tag elvállalt taskjai (alapból a bot keresi meg a saját kategóriájában). */
function ForumPicker({ profileId, value, forums, onOpen }: { profileId: string; value: string; forums: { id: string; name: string; category: string }[] | null; onOpen: () => void }) {
  const { refresh } = useStore();
  const toast = useToast();
  const [busy, setBusy] = React.useState(false);
  const known = forums?.find((f) => f.id === value);
  return (
    <select aria-label="Saját Discord fórum" value={value} disabled={busy} onFocus={onOpen} onMouseDown={onOpen}
      onChange={async (e) => {
        setBusy(true);
        const r = await setPersonalForum(profileId, e.target.value || null);
        setBusy(false);
        if (r.ok) toast.success(e.target.value ? "Saját fórum mentve, ide kerülnek az elvállalt taskjai." : "Saját fórum törölve, a bot keresi meg legközelebb."); else toast.error(r.error);
        refresh();
      }}
      className="h-8 max-w-56 rounded-sm border border-input bg-white/[.04] px-2 text-xs outline-none focus-visible:border-lime">
      <option value="">{value && !forums ? "Discord fórum beállítva" : "Discord fórum: automatikus"}</option>
      {value && forums && !known && <option value={value}>Ismeretlen fórum ({value})</option>}
      {forums?.map((f) => <option key={f.id} value={f.id}>{f.category ? `${f.category} / ` : ""}#{f.name}</option>)}
    </select>
  );
}

export function TeamView() {
  const { profiles, tasks, bonuses, leadUI, me, nm, periods, currentPeriodId, refresh } = useStore();
  const sb = supabaseBrowser();
  const toast = useToast();
  const confirm = useConfirm();
  const [bonusFor, setBonusFor] = React.useState<string | null | undefined>(undefined);
  const [forums, setForums] = React.useState<{ id: string; name: string; category: string }[] | null>(null);
  const loadForums = React.useCallback(async () => {
    if (forums) return;
    const r = await listDiscordForums();
    if (r.ok) setForums(r.forums); else toast.error("A Discord fórumok nem töltődtek be: " + r.error);
  }, [forums, toast]);
  const [form, setForm] = React.useState({ editor: "", points: "", period: "", reason: "" });
  const pending = Object.values(profiles).filter((p) => p.status === "pending").sort((a, b) => (a.onboarded_at || "").localeCompare(b.onboarded_at || ""));
  const people = Object.values(profiles).filter((p) => p.status === "approved").sort((a, b) => Number(b.role === "lead") - Number(a.role === "lead") || a.display_name.localeCompare(b.display_name));
  const editors = people.filter((p) => p.role === "editor");
  const ptsOf = (id: string) => tasks.filter((t) => t.assignee === id && t.status === "done").reduce((s, t) => s + t.points, 0) + bonuses.filter((b) => b.editor_id === id).reduce((s, b) => s + b.points, 0);

  function openBonus(id: string | null) {
    if (!periods.length) return toast.info("A havi időszak még létrejön, próbáld újra egy perc múlva.");
    setForm({ editor: id || editors[0]?.id || "", points: "", period: currentPeriodId || periods[0].id, reason: "" });
    setBonusFor(id);
  }
  async function saveBonus() {
    const { error } = await sb.from("bonuses").insert({ editor_id: form.editor, points: Math.max(1, Math.round(Number(form.points))), period_id: form.period, reason: form.reason.trim(), created_by: me.id });
    if (error) return toast.error("Nem sikerült: " + error.message);
    toast.success(`+${form.points} pont jóváírva, az editor Discordon értesítést kap.`);
    setBonusFor(undefined);
    refresh();
  }
  async function decide(id: string, ok: boolean, role: "lead" | "editor" = "editor") {
    if (!ok && !(await confirm("A jelentkező nem kap hozzáférést. Discordon értesítést kap.", "Elutasítás"))) return;
    const { error } = ok ? await sb.rpc("approve_member", { p_user: id, p_role: role }) : await sb.rpc("reject_member", { p_user: id, p_reason: "" });
    if (error) toast.error("Nem sikerült: " + error.message); else toast.success(ok ? "Jóváhagyva, értesítést kapott Discordon." : "Jelentkezés elutasítva.");
    refresh();
  }
  async function revoke(id: string) {
    if (!(await confirm("A tag elveszíti a hozzáférését a rendszerhez. Később újra jóváhagyható.", "Hozzáférés visszavonása"))) return;
    const { error } = await sb.rpc("reject_member", { p_user: id, p_reason: "A hozzáférést visszavonták." });
    if (error) toast.error("Nem sikerült: " + error.message); else toast.success("Hozzáférés visszavonva.");
    refresh();
  }
  async function setRole(id: string, role: "lead" | "editor") {
    const { error } = await sb.rpc("set_role", { p_user: id, p_role: role });
    if (error) toast.error("Nem sikerült: " + error.message); else toast.success(role === "lead" ? "Lead lett." : "Editor lett.");
    refresh();
  }

  return (
    <Layout>
      <CardHeader title="Csapat" description="Tagok, szerepek és összes pont. Új tag Discorddal lép be, bemutatkozik, és egy lead jóváhagyja." />
      {leadUI && pending.length > 0 && (
        <div className="border-t bg-purple/10 pb-2">
          <div className="px-6 pb-2 pt-4 text-sm font-semibold">Jóváhagyásra vár <span className="font-normal text-muted-foreground num">{pending.length}</span></div>
          {pending.map((p) => (
            <div key={p.id} className="mx-4 mb-2 grid gap-3 rounded-lg border bg-card p-4">
              <div className="flex items-start gap-3">
                <Avatar id={p.id} size="size-10 text-sm" />
                <div className="min-w-0 flex-1">
                  <div className="font-medium">{p.display_name} <span className="font-normal text-muted-foreground">· {p.full_name}</span></div>
                  <div className="text-xs text-muted-foreground">{p.skills.map((k) => ({ design: "Design", ue: "Unreal Engine", cpp: "C++" } as Record<string, string>)[k] || k).join(", ")}{p.onboarded_at ? ` · jelentkezett: ${new Date(p.onboarded_at).toLocaleDateString("hu-HU")}` : ""}</div>
                </div>
              </div>
              {p.bio && <p className="whitespace-pre-line text-sm">{p.bio}</p>}
              {p.portfolio_url?.startsWith("https://") && <a href={p.portfolio_url} target="_blank" rel="noopener noreferrer" className="w-fit text-sm text-lime underline">Portfólió megnyitása</a>}
              <div className="flex flex-wrap gap-2">
                <Button variant="green" size="sm" onClick={() => decide(p.id, true)}>Jóváhagyás editorként</Button>
                <Button variant="outline" size="sm" onClick={() => decide(p.id, true, "lead")}>Jóváhagyás leadként</Button>
                <Button variant="ghost" size="sm" className="text-destructive" onClick={() => decide(p.id, false)}>Elutasítás</Button>
              </div>
            </div>
          ))}
        </div>
      )}
      {people.map((p) => (
        <div key={p.id} className="flex flex-wrap items-center gap-3 border-t px-6 py-3">
          <Avatar id={p.id} size="size-8 text-xs" />
          <div className="min-w-0 flex-1"><div className="truncate font-medium">{p.display_name}</div><div className="text-sm text-muted-foreground num">{ptsOf(p.id)} jóváhagyott pont{p.discord_id ? " · Discord összekötve" : ""}</div></div>
          <Badge className={p.role === "lead" ? "border-transparent bg-primary text-primary-foreground" : ""}>{p.role === "lead" ? "Lead" : "Editor"}</Badge>
          {leadUI && p.role === "editor" && <ForumPicker profileId={p.id} value={p.discord_tasks_channel_id || ""} forums={forums} onOpen={loadForums} />}
          {leadUI && p.role === "editor" && <Button variant="green" size="sm" onClick={() => openBonus(p.id)}><Plus />Pont</Button>}
          {leadUI && p.id !== me.id && <Button variant="outline" size="sm" onClick={() => setRole(p.id, p.role === "lead" ? "editor" : "lead")}>{p.role === "lead" ? "Editorrá tesz" : "Leaddé tesz"}</Button>}
          {leadUI && p.id !== me.id && <Button variant="ghost" size="sm" className="text-destructive" onClick={() => revoke(p.id)}>Hozzáférés visszavonása</Button>}
        </div>
      ))}
      {leadUI && (
        <>
          <div className="flex items-center justify-between gap-2 px-6 pb-3 pt-6">
            <div><div className="text-sm font-semibold">Extra pontok</div><div className="mt-0.5 text-xs text-muted-foreground">Lead által, task nélkül adott pontok</div></div>
            <Button variant="green" size="sm" onClick={() => openBonus(null)}><Plus />Pont adása</Button>
          </div>
          {bonuses.length === 0 && <div className="border-t px-6 py-5 text-sm text-muted-foreground">Még nem adtál extra pontot.</div>}
          {bonuses.map((b) => (
            <div key={b.id} className="flex flex-wrap items-center gap-3 border-t px-6 py-3 text-sm">
              <BrushBadge tone="lime" className="num">+{b.points} p</BrushBadge>
              <span className="font-medium">{nm(b.editor_id)}</span>
              <span className="min-w-[140px] flex-1 truncate text-muted-foreground">{b.reason}</span>
              <span className="text-xs text-muted-foreground">{periods.find((p) => p.id === b.period_id)?.name}</span>
              <Button variant="ghost" size="sm" className="text-destructive" onClick={async () => { if (await confirm("Az extra pont törlődik, és kikerül az elosztásból.", "Törlés")) { const { error } = await sb.from("bonuses").delete().eq("id", b.id); if (error) toast.error("Nem sikerült: " + error.message); else toast.success("Extra pont törölve."); refresh(); } }}>Törlés</Button>
            </div>
          ))}
        </>
      )}
      <Dialog open={bonusFor !== undefined} onOpenChange={(o) => !o && setBonusFor(undefined)}>
        <DialogContent title="Extra pont adása" description="Task nélkül jóváírt pont, ugyanúgy beszámít az időszak editor-elosztásába. Az editor Discordon értesítést kap.">
          <Form onSubmit={saveBonus} className="grid gap-4">
            <Label>Editor<Select required value={form.editor} onChange={(e) => setForm({ ...form, editor: e.target.value })}>{editors.map((p) => <option key={p.id} value={p.id}>{p.display_name}</option>)}</Select></Label>
            <div className="grid grid-cols-2 gap-3">
              <Label>Pont<Input type="number" min={1} required value={form.points} onChange={(e) => setForm({ ...form, points: e.target.value })} /></Label>
              <Label>Időszak<Select required value={form.period} onChange={(e) => setForm({ ...form, period: e.target.value })}>{periods.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></Label>
            </div>
            <Label>Indoklás<Input required maxLength={200} value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} placeholder="pl. hétvégi crunch, extra segítség a buildnél" /></Label>
            <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
              <Button type="button" variant="outline" onClick={() => setBonusFor(undefined)}>Mégse</Button>
              <Button type="submit" variant="green">Pont jóváírása</Button>
            </div>
          </Form>
        </DialogContent>
      </Dialog>
    </Layout>
  );
}

export function PeriodsView() {
  const { periods, currentPeriodId, revenue, leadPct, leadUI, refresh } = useStore();
  const sb = supabaseBrowser();
  const toast = useToast();
  const [pct, setPct] = React.useState(String(leadPct ?? 60));
  const [pools, setPools] = React.useState<Record<string, number>>({});
  React.useEffect(() => setPct(String(leadPct ?? 60)), [leadPct]);
  React.useEffect(() => {
    Promise.all(periods.map(async (p) => [p.id, Number((await sb.rpc("editor_pool", { p_period: p.id })).data || 0)] as const)).then((r) => setPools(Object.fromEntries(r)));
  }, [sb, periods, revenue, leadPct]);

  return (
    <Layout>
      <CardHeader title="Időszakok" description={leadUI ? "Minden hónap automatikusan egy időszak. Itt adod meg a havi bevételt, az arányt, és innen tölthető le a kimutatás." : "Havi időszakok és az editor keret."} />
      {leadUI && (
        <>
          <Form onSubmit={async () => { const v = Math.min(100, Math.max(0, Math.round(Number(pct)))); const { error } = await sb.from("finance_settings").update({ lead_pct: v }).eq("id", 1); if (error) toast.error("Nem sikerült: " + error.message); else toast.success(`Arány mentve: ${v}% lead / ${100 - v}% editor.`); refresh(); }}
            className="flex flex-wrap items-end gap-3 border-t px-6 py-4">
            <Label>Leadek része (%)<Input type="number" min={0} max={100} value={pct} onChange={(e) => setPct(e.target.value)} className="w-28 text-right num" /></Label>
            <Button variant="outline" type="submit">Mentés</Button>
            <span className="pb-2 text-sm text-muted-foreground">A maradék {100 - (leadPct ?? 60)}% oszlik el az editorok között.</span>
          </Form>
        </>
      )}
      {!periods.length && <div className="border-t px-6 py-14 text-center text-sm text-muted-foreground">A folyó hónap időszaka hamarosan létrejön.</div>}
      {periods.map((p) => <PeriodRow key={p.id} id={p.id} name={p.name} active={p.id === currentPeriodId} revenue={revenue[p.id]} pool={pools[p.id] || 0} />)}
    </Layout>
  );
}

function PeriodRow({ id, name, active, revenue, pool }: { id: string; name: string; active: boolean; revenue?: number; pool: number }) {
  const { leadUI, refresh } = useStore();
  const sb = supabaseBrowser();
  const toast = useToast();
  const [v, setV] = React.useState(String(revenue ?? 0));
  React.useEffect(() => setV(String(revenue ?? 0)), [revenue]);
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t px-6 py-4">
      <div>
        <div className="flex items-center gap-3 font-display text-base">{name}{active && <BrushBadge tone="lime">Folyó hónap</BrushBadge>}</div>
        <div className="text-sm text-muted-foreground num">{leadUI && revenue !== undefined ? `Bevétel ${huf(revenue)} · ` : ""}Editor keret {huf(pool)}</div>
      </div>
      {leadUI && (
        <div className="flex flex-wrap items-center gap-2">
          <Form className="flex gap-2" onSubmit={async () => { const { error } = await sb.from("period_finance").upsert({ period_id: id, revenue: Math.max(0, Number(v) || 0), updated_at: new Date().toISOString() }); if (error) toast.error("Nem sikerült: " + error.message); else toast.success(`Bevétel mentve: ${name}.`); refresh(); }}>
            <Input type="number" min={0} step={1000} value={v} onChange={(e) => setV(e.target.value)} className="w-36 text-right num" aria-label="Bevétel Ft" />
            <Button variant="outline" size="sm" type="submit">Mentés</Button>
          </Form>
          <Button asChild variant="ghost" size="sm"><a href={`/api/export/payout?period=${id}`} onClick={() => toast.info("A CSV letöltése elindult.")}><Download />CSV</a></Button>
          <Button asChild variant="ghost" size="sm"><Link href={`/periods/${id}/report`}><FileText />Kimutatás</Link></Button>
        </div>
      )}
    </div>
  );
}

/** Lead beállítás: egy ember egyszerre hány taskot birtokolhat. */
function MaxActiveSetting() {
  const { maxActive, refresh } = useStore();
  const sb = supabaseBrowser();
  const toast = useToast();
  const [v, setV] = React.useState(String(maxActive));
  React.useEffect(() => setV(String(maxActive)), [maxActive]);
  return (
    <Form className="flex flex-wrap items-end gap-3 border-t px-6 py-4" onSubmit={async () => {
      const n = Math.min(50, Math.max(1, Math.round(Number(v) || 1)));
      const { error } = await sb.from("app_settings").update({ max_active_per_editor: n }).eq("id", 1);
      if (error) toast.error("Nem sikerült: " + error.message); else toast.success(`Mentve: egy ember egyszerre legfeljebb ${n} taskot birtokolhat.`);
      refresh();
    }}>
      <div className="grid gap-1">
        <div className="text-sm font-semibold">Egyszerre birtokolható taskok</div>
        <p className="text-sm text-muted-foreground">Ennyi elvállalt vagy ellenőrzésre váró taskja lehet egy embernek egyszerre. Ha eléri, újat csak egy beadása után vállalhat.</p>
        <Label className="mt-1">Darab / fő<Input type="number" min={1} max={50} value={v} onChange={(e) => setV(e.target.value)} className="w-28 text-right num" /></Label>
      </div>
      <Button variant="outline" type="submit">Mentés</Button>
    </Form>
  );
}

export function SettingsView() {
  const { me, profiles, leadUI, refresh } = useStore();
  const sb = supabaseBrowser();
  const toast = useToast();
  const confirm = useConfirm();
  const p = profiles[me.id] || me;
  const [notify, setNotify] = React.useState<Record<string, boolean>>(p.notify || {});
  const [hooks, setHooks] = React.useState<{ id: string; url: string; secret: string; events: string[]; active: boolean }[]>([]);
  const [audit, setAudit] = React.useState<{ id: number; actor: string | null; action: string; entity: string; at: string }[]>([]);
  const [hookUrl, setHookUrl] = React.useState("");
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const icsUrl = `${origin}/api/ics/${p.ics_token}.ics`;

  React.useEffect(() => {
    if (!leadUI) return;
    sb.from("webhooks").select("*").order("created_at").then(({ data }: { data: typeof hooks | null }) => setHooks(data || []));
    sb.from("audit_log").select("id,actor,action,entity,at").order("id", { ascending: false }).limit(30).then(({ data }: { data: typeof audit | null }) => setAudit(data || []));
  }, [sb, leadUI]);

  async function saveNotify(k: string, v: boolean) {
    const n = { ...notify, [k]: v };
    setNotify(n);
    const { error } = await sb.from("profiles").update({ notify: n }).eq("id", me.id);
    if (error) toast.error("Nem sikerült menteni: " + error.message); else toast.success(v ? "Értesítés bekapcsolva." : "Értesítés kikapcsolva.");
  }
  const NOTIFY: [string, string][] = [
    ["discord_dm", "Discord privát üzenet (DM)"], ["email", "E-mail is"], ["claimed", "Elvállalt / visszarakott task"], ["rework", "Vissza javításra"],
    ["approved", "Jóváhagyás, pont jóváírás"], ["bonus", "Extra pont"], ["deadline", "Határidő-emlékeztetők (48 óra, 24 óra, lejárt)"],
  ];
  return (
    <Layout>
      <CardHeader title="Beállítások" description="Értesítések, naptár-feliratkozás és integrációk." />
      <div className="border-t px-6 py-4">
        <div className="mb-2 text-sm font-semibold">Értesítéseim</div>
        <div className="grid gap-2 sm:grid-cols-2">
          {NOTIFY.map(([k, l]) => (
            <label key={k} className="flex items-center gap-3 rounded-md border px-3 py-2 text-sm">
              <input type="checkbox" className="size-4 accent-[#b0f700]" checked={notify[k] !== false && (k !== "email" || !!notify.email)} onChange={(e) => saveNotify(k, e.target.checked)} />{l}
            </label>
          ))}
        </div>
      </div>
      <div className="border-t px-6 py-4">
        <div className="text-sm font-semibold">Naptár-feliratkozás</div>
        <p className="mt-1 text-sm text-muted-foreground">Vedd fel ezt a linket a Google, Apple vagy Outlook naptáradba „feliratkozás URL-ről” módon. Benne vannak a határidőid és a stúdió eseményei. Ne oszd meg másokkal.</p>
        <div className="mt-2 flex gap-2">
          <Input readOnly value={icsUrl} onFocus={(e) => e.target.select()} />
          <Button variant="outline" onClick={() => navigator.clipboard.writeText(icsUrl).then(() => toast.success("Naptárlink a vágólapon."), () => toast.error("Nem sikerült másolni."))}><Copy />Másolás</Button>
          <Button variant="ghost" size="icon" aria-label="Új link" title="Új link (a régi megszűnik)" onClick={async () => { if (await confirm("A régi naptárlink megszűnik, újat kell felvenned.", "Új link")) { const { error } = await sb.from("profiles").update({ ics_token: crypto.randomUUID() }).eq("id", me.id); if (error) toast.error("Nem sikerült: " + error.message); else toast.success("Új naptárlink készült, a régi megszűnt."); refresh(); } }}><RefreshCw /></Button>
        </div>
      </div>
      {leadUI && (
        <>
          <MaxActiveSetting />
          <div className="border-t px-6 py-4">
            <div className="text-sm font-semibold">Discord parancsok</div>
            <p className="mt-1 text-sm text-muted-foreground">A /pool, /sajat és /pontjaim parancsok felvétele a stúdió Discord szerverére. Elég egyszer lefuttatni, illetve ha a parancsok változnak.</p>
            <Button className="mt-2" variant="outline" onClick={async () => { const r = await registerDiscordCommands(); if (r.ok) toast.success("Kész: a /pool, /sajat és /pontjaim parancs él a Discordon."); else toast.error(r.error); }}><RefreshCw />Parancsok regisztrálása</Button>
          </div>
          <div className="border-t px-6 py-4">
            <div className="text-sm font-semibold">Kimenő webhookok</div>
            <p className="mt-1 text-sm text-muted-foreground">Minden eseményről (új task, elvállalás, jóváhagyás, extra pont, naptár…) JSON üzenet megy ide, például n8n-be. Aláírás: <code>X-Grid-Signature</code> (HMAC-SHA256 a titokkal).</p>
            {hooks.map((h) => (
              <div key={h.id} className="mt-2 flex flex-wrap items-center gap-2 rounded-md border px-3 py-2 text-sm">
                <span className="min-w-0 flex-1 truncate">{h.url}</span>
                <Button variant="ghost" size="sm" onClick={() => navigator.clipboard.writeText(h.secret).then(() => toast.success("Webhook titok a vágólapon."), () => toast.error("Nem sikerült másolni."))}><Copy />Titok</Button>
                <Button variant="ghost" size="icon" aria-label="Törlés" onClick={async () => { if (!(await confirm("A webhook törlődik, ide többé nem mennek események.", "Törlés"))) return; const { error } = await sb.from("webhooks").delete().eq("id", h.id); if (error) return toast.error("Nem sikerült: " + error.message); setHooks(hooks.filter((x) => x.id !== h.id)); toast.success("Webhook törölve."); }}><Trash2 /></Button>
              </div>
            ))}
            <Form className="mt-2 flex gap-2" onSubmit={async () => { const { data, error } = await sb.from("webhooks").insert({ url: hookUrl.trim() }).select("*").single(); if (error) return toast.error("Nem sikerült: " + error.message); setHooks([...hooks, data]); setHookUrl(""); toast.success("Webhook hozzáadva."); }}>
              <Input type="url" required placeholder="https://n8n.gridproject.hu/webhook/…" value={hookUrl} onChange={(e) => setHookUrl(e.target.value)} />
              <Button variant="outline" type="submit"><Plus />Hozzáadás</Button>
            </Form>
          </div>
          <div className="border-t px-6 py-4">
            <div className="text-sm font-semibold">Verziókezelő (Lore / Git)</div>
            <p className="mt-1 text-sm text-muted-foreground">
              Webhook URL: <code className="break-all">{origin}/api/hooks/vcs</code> (fejléc: <code>X-Grid-Secret</code>). Ha egy commit üzenete tartalmazza a task számát (pl. <code>#42</code> vagy <code>GRID-42</code>), a commit felkerül a taskra; ha a „kész” vagy „done” szó is benne van, a task ellenőrzésre kerül.
            </p>
          </div>
          <div className="border-t px-6 py-4">
            <div className="mb-2 text-sm font-semibold">Napló (utolsó 30 változás)</div>
            {audit.map((a) => (
              <div key={a.id} className="flex gap-3 border-b py-1.5 text-xs last:border-0">
                <span className="w-32 shrink-0 text-muted-foreground num">{new Date(a.at).toLocaleString("hu-HU")}</span>
                <span className="flex-1">{a.actor ? profiles[a.actor]?.display_name || "?" : "rendszer"} · {a.action} · {a.entity}</span>
              </div>
            ))}
          </div>
        </>
      )}
    </Layout>
  );
}
