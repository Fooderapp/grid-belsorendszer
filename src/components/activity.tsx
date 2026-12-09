"use client";
import * as React from "react";
import { ArrowRightLeft, CheckCircle2, CircleDot, Hand, MessageSquare, Paperclip, RotateCcw, Send, Sparkles } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import type { TaskActivity } from "@/lib/types";
import { cn, initials } from "@/lib/utils";
import { useStore } from "./data-provider";
import { Button } from "./ui/button";
import { Textarea } from "./ui/input";
import { useToast } from "./ui/toast";

const fmt = new Intl.DateTimeFormat("hu-HU", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });

/** Discord-jelölések olvashatóvá tétele: <@123> → @Név, egyéni emojik → :név: */
function prettify(text: string, byDiscord: Map<string, string>) {
  return text
    .replace(/<@!?(\d+)>/g, (_, id) => `@${byDiscord.get(id) || "valaki"}`)
    .replace(/<a?:(\w+):\d+>/g, ":$1:")
    .replace(/@everyone/g, "@mindenki");
}

const EVENT: Record<string, { icon: React.ElementType; cls: string; text: (who: string, a: TaskActivity, nm: (id?: string | null) => string) => string }> = {
  created: { icon: Sparkles, cls: "bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300", text: (w, a) => `${w} kiírta a taskot (${a.meta.points ?? "?"} pont)` },
  claimed: { icon: Hand, cls: "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300", text: (w) => `${w} elvállalta` },
  submitted: { icon: CircleDot, cls: "bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300", text: (w) => `${w} beadta ellenőrzésre` },
  rework: { icon: RotateCcw, cls: "bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300", text: (w) => `${w} visszaküldte javításra` },
  approved: { icon: CheckCircle2, cls: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300", text: (w, a) => `${w} jóváhagyta, +${a.meta.points ?? "?"} pont` },
  released: { icon: ArrowRightLeft, cls: "bg-slate-100 text-slate-700 dark:bg-slate-500/15 dark:text-slate-300", text: (w, a, nm) => `${w} visszarakta a poolba${a.meta.assignee ? ` (${nm(a.meta.assignee)} elől)` : ""}` },
  attachment: { icon: Paperclip, cls: "bg-slate-100 text-slate-700 dark:bg-slate-500/15 dark:text-slate-300", text: (w, a) => `${w} csatolta: ${a.body}` },
};

export function ActivityPanel({ taskId, onCount }: { taskId: string; onCount?: (n: number) => void }) {
  const sb = supabaseBrowser();
  const toast = useToast();
  const { profiles, me, nm, previewAs } = useStore();
  const [items, setItems] = React.useState<TaskActivity[] | null>(null);
  const [text, setText] = React.useState("");
  const [sending, setSending] = React.useState(false);
  const endRef = React.useRef<HTMLDivElement>(null);
  const byDiscord = React.useMemo(() => new Map(Object.values(profiles).filter((p) => p.discord_id).map((p) => [p.discord_id as string, p.display_name])), [profiles]);

  React.useEffect(() => {
    let alive = true;
    setItems(null);
    sb.from("task_activity").select("*").eq("task_id", taskId).order("id").then(({ data, error }: { data: TaskActivity[] | null; error: { message: string } | null }) => {
      if (!alive) return;
      if (error) toast.error("Az aktivitás nem töltődött be: " + error.message);
      setItems(data || []);
    });
    const ch = sb.channel(`activity-${taskId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "task_activity", filter: `task_id=eq.${taskId}` }, (payload: { eventType: string; new: TaskActivity }) => {
        setItems((xs) => {
          const list = xs || [];
          const i = list.findIndex((x) => x.id === payload.new.id);
          if (i >= 0) { const c = [...list]; c[i] = payload.new; return c; }
          return [...list, payload.new].sort((a, b) => a.id - b.id);
        });
      })
      .subscribe();
    return () => { alive = false; sb.removeChannel(ch); };
  }, [sb, taskId, toast]);

  React.useEffect(() => {
    onCount?.(items?.filter((x) => x.kind === "comment").length || 0);
    endRef.current?.scrollIntoView({ block: "nearest" });
  }, [items, onCount]);

  async function send() {
    const body = text.trim();
    if (!body) return;
    if (previewAs) return toast.info("Editor előnézet: itt nem lehet hozzászólni.");
    setSending(true);
    const { error } = await sb.from("task_activity").insert({ task_id: taskId, kind: "comment", source: "portal", author_id: me.id, body });
    setSending(false);
    if (error) return toast.error("Nem sikerült elküldeni: " + error.message);
    setText("");
    toast.success("Elküldve, a Discord szálban is megjelenik.");
  }

  const who = (a: TaskActivity) => (a.author_id ? nm(a.author_id) : a.author_name || "Rendszer");

  return (
    <div className="grid gap-4">
      {items === null && <p className="text-sm text-muted-foreground">Betöltés…</p>}
      {items?.length === 0 && <p className="text-sm text-muted-foreground">Még nincs aktivitás ennél a tasknál.</p>}
      <ol className="grid gap-3">
        {items?.map((a) => {
          if (a.kind === "event") {
            const E = EVENT[a.event || ""] || EVENT.created;
            return (
              <li key={a.id} className="flex items-start gap-3 text-sm">
                <span className={cn("mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full", E.cls)}><E.icon className="size-3.5" /></span>
                <div className="min-w-0 flex-1">
                  <span className="text-muted-foreground">{E.text(who(a), a, nm)}</span>
                  {a.event === "rework" && a.body && <div className="mt-1 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-red-800 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-200">{a.body}</div>}
                  <div className="text-xs text-muted-foreground/80">{fmt.format(new Date(a.created_at))}</div>
                </div>
              </li>
            );
          }
          const p = a.author_id ? profiles[a.author_id] : null;
          const avatar = p?.avatar_url || a.author_avatar;
          return (
            <li key={a.id} className="flex items-start gap-3">
              {avatar
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={avatar} alt="" className="size-7 shrink-0 rounded-full object-cover" />
                : <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-muted text-[10px] font-medium">{initials(who(a))}</span>}
              <div className="min-w-0 flex-1 rounded-lg border bg-card px-3 py-2">
                <div className="flex flex-wrap items-center gap-x-2 text-xs">
                  <span className="font-semibold text-foreground">{who(a)}</span>
                  <span className="text-muted-foreground">{fmt.format(new Date(a.created_at))}</span>
                  <span className={cn("inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium", a.source === "discord" ? "bg-[#5865F2]/15 text-[#5865F2]" : "bg-muted text-muted-foreground")}>
                    {a.source === "discord" ? "Discord" : <><MessageSquare className="size-3" />Portál</>}
                  </span>
                </div>
                {a.body && <p className="mt-1 whitespace-pre-wrap break-words text-sm">{prettify(a.body, byDiscord)}</p>}
                {a.meta.attachments?.map((f) => (
                  <a key={f.url} href={f.url} target="_blank" rel="noreferrer" className="mt-1 flex items-center gap-1.5 text-sm text-blue-600 hover:underline dark:text-blue-400"><Paperclip className="size-3.5" />{f.name}</a>
                ))}
              </div>
            </li>
          );
        })}
      </ol>
      <div ref={endRef} />
      <div className="sticky bottom-0 -mx-6 border-t bg-background/95 px-6 py-3 backdrop-blur">
        <Textarea rows={2} value={text} maxLength={2000} placeholder="Írj hozzászólást… (Ctrl+Enter a küldéshez)"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); send(); } }} />
        <div className="mt-2 flex items-center justify-between gap-2">
          <span className="text-xs text-muted-foreground">A Discord szálban is megjelenik, onnan írt üzenetek kb. 1 percen belül érkeznek ide.</span>
          <Button variant="blue" size="sm" onClick={send} loading={sending} disabled={!text.trim()}><Send />Küldés</Button>
        </div>
      </div>
    </div>
  );
}
