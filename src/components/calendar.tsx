"use client";
import * as React from "react";
import { Form } from "@/components/ui/form";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { useStore } from "./data-provider";
import { Button } from "./ui/button";
import { Dialog, DialogContent } from "./ui/dialog";
import { Input, Label, Select, Textarea } from "./ui/input";
import { useConfirm, useToast } from "./ui/toast";
import { StatusBadge, STATUS_STYLE } from "./task-bits";
import { supabaseBrowser } from "@/lib/supabase/client";
import { EVENT_CATEGORY, type CalendarEvent, type EventCategory } from "@/lib/types";
import { cn, dayDiff, todayStr } from "@/lib/utils";

const WD = ["H", "K", "Sze", "Cs", "P", "Szo", "V"];
const ds = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const EV_CHIP: Record<EventCategory, string> = {
  milestone: "bg-violet-50 text-violet-800 border-violet-500 dark:bg-violet-500/15 dark:text-violet-200",
  playtest: "bg-emerald-50 text-emerald-800 border-emerald-500 dark:bg-emerald-500/15 dark:text-emerald-200",
  meeting: "bg-blue-50 text-blue-800 border-blue-500 dark:bg-blue-500/15 dark:text-blue-200",
  release: "bg-rose-50 text-rose-800 border-rose-500 dark:bg-rose-500/15 dark:text-rose-200",
  other: "bg-slate-100 text-slate-700 border-slate-400 dark:bg-slate-500/20 dark:text-slate-200",
};

function useCalState() {
  const [month, setMonth] = React.useState(() => { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), 1); });
  const [sel, setSel] = React.useState(todayStr());
  return { month, setMonth, sel, setSel };
}
type CalState = ReturnType<typeof useCalState>;

export function CalendarGrid({ cal }: { cal: CalState }) {
  const { events, tasks, leadUI, editEvent } = useStore();
  const { month, setMonth, sel, setSel } = cal;
  const y = month.getFullYear(), m = month.getMonth();
  const off = (new Date(y, m, 1).getDay() + 6) % 7, days = new Date(y, m + 1, 0).getDate();
  const cells = Math.ceil((off + days) / 7) * 7, td = todayStr();
  const evBy = React.useMemo(() => {
    const o: Record<string, CalendarEvent[]> = {};
    events.forEach((e) => (o[e.date] ||= []).push(e));
    Object.values(o).forEach((l) => l.sort((a, b) => (a.time || "").localeCompare(b.time || "")));
    return o;
  }, [events]);
  const dlBy = React.useMemo(() => {
    const o: Record<string, typeof tasks> = {};
    tasks.filter((t) => t.deadline && t.status !== "done").forEach((t) => (o[t.deadline!] ||= []).push(t));
    return o;
  }, [tasks]);
  const mName = new Intl.DateTimeFormat("hu-HU", { year: "numeric", month: "long" }).format(month);

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2 px-6 pb-3">
        <div className="text-base font-semibold capitalize">{mName}</div>
        <div className="flex items-center gap-1">
          <Button variant="outline" size="icon" aria-label="Előző hónap" onClick={() => setMonth(new Date(y, m - 1, 1))}><ChevronLeft /></Button>
          <Button variant="outline" size="sm" onClick={() => { const n = new Date(); setMonth(new Date(n.getFullYear(), n.getMonth(), 1)); setSel(td); }}>Ma</Button>
          <Button variant="outline" size="icon" aria-label="Következő hónap" onClick={() => setMonth(new Date(y, m + 1, 1))}><ChevronRight /></Button>
        </div>
      </div>
      <div className="mx-3 overflow-hidden rounded-lg border sm:mx-6">
        <div className="grid grid-cols-7 bg-muted/40 text-xs font-medium text-muted-foreground">
          {WD.map((w) => <div key={w} className="border-l px-2 py-2 first:border-l-0">{w}</div>)}
        </div>
        <div className="grid grid-cols-7">
          {Array.from({ length: cells }, (_, i) => {
            const d = new Date(y, m, i - off + 1), k = ds(d), inM = d.getMonth() === m;
            const items = [
              ...(evBy[k] || []).map((e) => (
                <span key={e.id} title={e.title} className={cn("block truncate rounded-[4px] border-l-[3px] px-1 py-px text-[10px] font-medium leading-tight sm:text-[11px]", EV_CHIP[e.category])}>
                  {e.time && <span className="hidden sm:inline">{e.time.slice(0, 5)} </span>}{e.title}
                </span>
              )),
              ...(dlBy[k] || []).map((t) => (
                <span key={t.id} title={`Határidő: ${t.title}`} className="flex items-center gap-1 truncate rounded-[4px] bg-muted/60 px-1 py-px text-[10px] leading-tight text-muted-foreground sm:text-[11px]">
                  <span className={cn("size-1.5 shrink-0 rounded-full", (dayDiff(t.deadline) ?? 0) < 0 ? "bg-red-500" : STATUS_STYLE[t.status].dot)} /><span className="truncate">{t.title}</span>
                </span>
              )),
            ];
            return (
              <button key={k} type="button" aria-label={k}
                onClick={() => (sel === k && leadUI ? editEvent({ event: null, date: k }) : setSel(k))}
                className={cn("flex min-h-20 flex-col border-l border-t p-1 text-left align-top outline-none hover:bg-accent/70 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:min-h-28 sm:p-1.5", i % 7 === 0 && "border-l-0", !inM && "bg-muted/40 text-muted-foreground", k === sel && "bg-blue-50/70 dark:bg-blue-500/10")}>
                <span className={cn("inline-flex size-6 items-center justify-center rounded-md text-xs num", k === td && "bg-blue-600 font-semibold text-white")}>{d.getDate()}</span>
                <div className="mt-0.5 grid w-full gap-0.5">
                  {items.slice(0, 3)}
                  {items.length > 3 && <span className="px-1 text-[10px] text-muted-foreground">+{items.length - 3} további</span>}
                </div>
              </button>
            );
          })}
        </div>
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 px-6 pt-3 text-xs text-muted-foreground">
        {Object.values(EVENT_CATEGORY).map((c) => <span key={c.label} className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-[3px]" style={{ background: c.color }} />{c.label}</span>)}
        <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full bg-muted-foreground/60" />Task-határidő</span>
      </div>
    </div>
  );
}

export function EventRow({ e }: { e: CalendarEvent }) {
  const { leadUI, editEvent } = useStore();
  const n = dayDiff(e.date);
  return (
    <div className="flex items-start gap-3 border-t px-6 py-3">
      <span className={cn("mt-0.5 flex w-11 shrink-0 flex-col items-center rounded-md border-l-[3px] py-1", EV_CHIP[e.category])}>
        <span className="text-[10px] uppercase leading-none">{new Intl.DateTimeFormat("hu-HU", { month: "short" }).format(new Date(e.date + "T12:00:00"))}</span>
        <span className="text-base font-semibold leading-tight num">{Number(e.date.slice(8))}</span>
      </span>
      <div className="min-w-0 flex-1">
        <div className="font-medium">{e.title}</div>
        <div className="text-sm text-muted-foreground num">
          {EVENT_CATEGORY[e.category].label}{e.time ? ` · ${e.time.slice(0, 5)}` : ""}{n === 0 ? " · ma" : n === 1 ? " · holnap" : n && n > 1 ? ` · ${n} nap múlva` : ""}
        </div>
        {e.note && <div className="mt-1 whitespace-pre-line text-sm text-muted-foreground">{e.note}</div>}
      </div>
      {leadUI && <Button variant="ghost" size="sm" onClick={() => editEvent({ event: e })}>Szerkesztés</Button>}
    </div>
  );
}

export function Upcoming({ limit = 6 }: { limit?: number }) {
  const { events, leadUI } = useStore();
  const td = todayStr();
  const up = events.filter((e) => e.date >= td).sort((a, b) => (a.date + (a.time || "")).localeCompare(b.date + (b.time || ""))).slice(0, limit);
  return up.length ? <>{up.map((e) => <EventRow key={e.id} e={e} />)}</> : (
    <div className="border-t px-6 py-6 text-sm text-muted-foreground">{leadUI ? "Még nincs esemény. Kattints kétszer egy napra, és add hozzá az elsőt." : "Nincs közelgő esemény."}</div>
  );
}

export function CalendarSection({ full = false }: { full?: boolean }) {
  const cal = useCalState();
  const { events, tasks, leadUI, editEvent, openTask, nm } = useStore();
  const selEv = events.filter((e) => e.date === cal.sel);
  const selDl = tasks.filter((t) => t.deadline === cal.sel && t.status !== "done");
  const label = new Intl.DateTimeFormat("hu-HU", { month: "long", day: "numeric", weekday: "long" }).format(new Date(cal.sel + "T12:00:00"));
  return (
    <div>
      <CalendarGrid cal={cal} />
      {full && (
        <>
          <div className="flex items-center justify-between gap-2 px-6 pb-3 pt-6">
            <div className="text-sm font-semibold capitalize">{label}</div>
            {leadUI && <Button variant="blue" size="sm" onClick={() => editEvent({ event: null, date: cal.sel })}><Plus />Esemény erre a napra</Button>}
          </div>
          {selEv.map((e) => <EventRow key={e.id} e={e} />)}
          {selDl.map((t) => (
            <button key={t.id} type="button" onClick={() => openTask(t.id)} className="flex w-full items-center gap-3 border-t px-6 py-3 text-left hover:bg-muted/40">
              <span className={cn("size-2 shrink-0 rounded-full", STATUS_STYLE[t.status].dot)} />
              <div className="min-w-0 flex-1"><div className="truncate font-medium">{t.title}</div><div className="text-sm text-muted-foreground">Határidő · {t.assignee ? nm(t.assignee) : "szabad a poolban"}</div></div>
              <StatusBadge status={t.status} />
            </button>
          ))}
          {!selEv.length && !selDl.length && <div className="border-t px-6 py-6 text-sm text-muted-foreground">Erre a napra nincs esemény vagy határidő.</div>}
        </>
      )}
      <div className="px-6 pb-3 pt-6 text-sm font-semibold">Közelgő események</div>
      <Upcoming limit={full ? 6 : 4} />
    </div>
  );
}

export function EventForm() {
  const { eventForm, editEvent, refresh, me } = useStore();
  const sb = supabaseBrowser();
  const toast = useToast();
  const confirm = useConfirm();
  const ev = eventForm?.event || null;
  const [f, setF] = React.useState({ title: "", date: "", time: "", category: "milestone" as EventCategory, note: "" });
  React.useEffect(() => {
    if (eventForm) setF({ title: ev?.title || "", date: ev?.date || eventForm.date || todayStr(), time: ev?.time?.slice(0, 5) || "", category: ev?.category || "milestone", note: ev?.note || "" });
  }, [eventForm, ev]);

  async function save() {
    const row = { title: f.title.trim(), date: f.date, time: f.time || null, category: f.category, note: f.note.trim() };
    const { error } = ev ? await sb.from("calendar_events").update(row).eq("id", ev.id) : await sb.from("calendar_events").insert({ ...row, created_by: me.id });
    if (error) return toast.error("Nem sikerült menteni: " + error.message);
    toast.success(ev ? "Esemény mentve." : "Esemény felkerült a naptárba és a Discordra.");
    editEvent(null);
    refresh();
  }
  async function del() {
    if (!ev || !(await confirm("Az esemény törlődik a naptárból és a Discordról.", "Törlés"))) return;
    const { error } = await sb.from("calendar_events").delete().eq("id", ev.id);
    if (error) return toast.error("Nem sikerült törölni: " + error.message);
    toast.success("Esemény törölve.");
    editEvent(null);
    refresh();
  }
  return (
    <Dialog open={!!eventForm} onOpenChange={(o) => !o && editEvent(null)}>
      <DialogContent title={ev ? "Esemény szerkesztése" : "Új esemény"} description="Mindenki látja a naptárban, és Discord eseményként is megjelenik.">
        <Form onSubmit={save} className="grid gap-4">
          <Label>Esemény neve<Input required maxLength={120} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="pl. Playtest, Demo leadás, Milestone review" /></Label>
          <div className="grid grid-cols-2 gap-3">
            <Label>Dátum<Input type="date" required value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Label>
            <Label>Időpont (opcionális)<Input type="time" value={f.time} onChange={(e) => setF({ ...f, time: e.target.value })} /></Label>
          </div>
          <Label>Típus (szín)
            <Select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value as EventCategory })}>
              {(Object.keys(EVENT_CATEGORY) as EventCategory[]).map((k) => <option key={k} value={k}>{EVENT_CATEGORY[k].label}</option>)}
            </Select>
          </Label>
          <Label>Megjegyzés<Textarea rows={3} maxLength={1000} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></Label>
          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:items-center">
            {ev && <Button type="button" variant="ghost" className="text-destructive sm:mr-auto" onClick={del}>Törlés</Button>}
            <Button type="button" variant="outline" className="sm:ml-auto" onClick={() => editEvent(null)}>Mégse</Button>
            <Button type="submit" variant="blue">Mentés</Button>
          </div>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
