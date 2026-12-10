"use client";
import * as React from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import type { Attachment, Bonus, CalendarEvent, Period, Profile, Task } from "@/lib/types";

type PointsRow = { user_id: string; points: number };

interface Store {
  me: Profile;
  isLead: boolean;              // valódi szerep
  leadUI: boolean;              // lead felület (editor-előnézetben false)
  viewer: string;               // akinek a szemével nézünk
  previewAs: string | null;
  setPreviewAs: (id: string | null) => void;
  profiles: Record<string, Profile>;
  tasks: Task[];
  attachments: Attachment[];
  periods: Period[];
  currentPeriodId: string | null;
  maxActive: number;
  bonuses: Bonus[];
  events: CalendarEvent[];
  revenue: Record<string, number>;   // csak leadnek
  leadPct: number | null;            // csak leadnek
  periodSel: string | null;
  setPeriodSel: (id: string) => void;
  points: PointsRow[];
  editorPool: number;
  loaded: boolean;
  nm: (id: string | null | undefined) => string;
  // felület
  sheetTaskId: string | null;
  openTask: (id: string | null) => void;
  formTask: Task | null | undefined; // undefined = zárva, null = új
  editTask: (t: Task | null | undefined) => void;
  eventForm: { event: CalendarEvent | null; date?: string } | null;
  editEvent: (v: { event: CalendarEvent | null; date?: string } | null) => void;
  refresh: () => void;
}

const Ctx = React.createContext<Store | null>(null);
export const useStore = () => {
  const s = React.useContext(Ctx);
  if (!s) throw new Error("DataProvider hiányzik");
  return s;
};

export function DataProvider({ me, children }: { me: Profile; children: React.ReactNode }) {
  const sb = supabaseBrowser();
  const isLead = me.role === "lead";
  const [previewAs, setPreviewAs] = React.useState<string | null>(null);
  const [profiles, setProfiles] = React.useState<Record<string, Profile>>({ [me.id]: me });
  const [tasks, setTasks] = React.useState<Task[]>([]);
  const [attachments, setAttachments] = React.useState<Attachment[]>([]);
  const [periods, setPeriods] = React.useState<Period[]>([]);
  const [currentPeriodId, setCurrent] = React.useState<string | null>(null);
  const [maxActive, setMaxActive] = React.useState(2);
  const [bonuses, setBonuses] = React.useState<Bonus[]>([]);
  const [events, setEvents] = React.useState<CalendarEvent[]>([]);
  const [revenue, setRevenue] = React.useState<Record<string, number>>({});
  const [leadPct, setLeadPct] = React.useState<number | null>(null);
  const [periodSel, setPeriodSel] = React.useState<string | null>(null);
  const [points, setPoints] = React.useState<PointsRow[]>([]);
  const [editorPool, setEditorPool] = React.useState(0);
  const [loaded, setLoaded] = React.useState(false);
  const [sheetTaskId, openTask] = React.useState<string | null>(null);
  const [formTask, editTask] = React.useState<Task | null | undefined>(undefined);
  const [eventForm, editEvent] = React.useState<{ event: CalendarEvent | null; date?: string } | null>(null);
  const [tick, setTick] = React.useState(0);

  const loaders = React.useMemo(
    () => ({
      profiles: async () => {
        const { data } = await sb.from("profiles").select("*");
        setProfiles(Object.fromEntries((data || []).map((p: Profile) => [p.id, p])));
      },
      tasks: async () => setTasks(((await sb.from("tasks").select("*").order("created_at")).data || []) as Task[]),
      attachments: async () => setAttachments(((await sb.from("attachments").select("*").order("created_at")).data || []) as Attachment[]),
      periods: async () => setPeriods(((await sb.from("periods").select("*").order("created_at", { ascending: false })).data || []) as Period[]),
      app_settings: async () => {
        const d = (await sb.from("app_settings").select("current_period_id,max_active_per_editor").eq("id", 1).single()).data;
        setCurrent((d?.current_period_id as string) || null);
        setMaxActive(Number(d?.max_active_per_editor) || 2);
      },
      bonuses: async () => setBonuses(((await sb.from("bonuses").select("*").order("created_at", { ascending: false })).data || []) as Bonus[]),
      calendar_events: async () => setEvents(((await sb.from("calendar_events").select("*").order("date")).data || []) as CalendarEvent[]),
      finance: async () => {
        if (!isLead) return;
        const [{ data: f }, { data: s }] = await Promise.all([sb.from("period_finance").select("*"), sb.from("finance_settings").select("lead_pct").eq("id", 1).single()]);
        setRevenue(Object.fromEntries((f || []).map((r: { period_id: string; revenue: number }) => [r.period_id, Number(r.revenue)])));
        setLeadPct(s ? Number(s.lead_pct) : 60);
      },
    }),
    [sb, isLead],
  );

  // első betöltés + realtime
  React.useEffect(() => {
    Promise.all(Object.values(loaders).map((f) => f())).then(() => setLoaded(true));
    const map: Record<string, () => Promise<void>> = { ...loaders, period_finance: loaders.finance, finance_settings: loaders.finance };
    const pending = new Set<string>();
    let t: ReturnType<typeof setTimeout> | null = null;
    const ch = sb.channel("grid-live");
    ["tasks", "attachments", "calendar_events", "bonuses", "periods", "app_settings", "profiles"].forEach((table) =>
      ch.on("postgres_changes", { event: "*", schema: "public", table }, () => {
        pending.add(table);
        if (t) clearTimeout(t);
        t = setTimeout(() => {
          pending.forEach((k) => map[k]?.());
          pending.clear();
          setTick((x) => x + 1);
        }, 250);
      }),
    );
    ch.subscribe();
    // Discordból érkező link: /?task=<id>
    const q = new URLSearchParams(window.location.search).get("task");
    if (q) openTask(q);
    return () => {
      sb.removeChannel(ch);
    };
  }, [sb, loaders]);

  // kiválasztott időszak alapértéke
  React.useEffect(() => {
    if (!periodSel || !periods.some((p) => p.id === periodSel)) setPeriodSel(currentPeriodId || periods[0]?.id || null);
  }, [periods, currentPeriodId, periodSel]);

  // pontok és editor keret a kiválasztott időszakra
  React.useEffect(() => {
    if (!periodSel) { setPoints([]); setEditorPool(0); return; }
    sb.rpc("period_points", { p_period: periodSel }).then(({ data }: { data: unknown }) => setPoints(((data || []) as PointsRow[]).map((r) => ({ ...r, points: Number(r.points) }))));
    sb.rpc("editor_pool", { p_period: periodSel }).then(({ data }: { data: unknown }) => setEditorPool(Number(data || 0)));
  }, [sb, periodSel, tasks, bonuses, revenue, leadPct, tick]);

  const refresh = React.useCallback(() => {
    Object.values(loaders).forEach((f) => f());
    setTick((x) => x + 1);
  }, [loaders]);

  const viewer = previewAs || me.id;
  const nm = React.useCallback(
    (id: string | null | undefined) => (!id ? "—" : id === viewer ? (previewAs ? `${profiles[id]?.display_name || "Editor"} (te)` : "Te") : profiles[id]?.display_name || "Csapattag"),
    [profiles, viewer, previewAs],
  );

  const value: Store = {
    me, isLead, leadUI: isLead && !previewAs, viewer, previewAs, setPreviewAs,
    profiles, tasks, attachments, periods, currentPeriodId, maxActive, bonuses, events, revenue, leadPct,
    periodSel, setPeriodSel, points, editorPool, loaded, nm,
    sheetTaskId, openTask, formTask, editTask, eventForm, editEvent, refresh,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
