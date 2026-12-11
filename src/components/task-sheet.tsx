"use client";
import * as React from "react";
import { MessageSquare, Paperclip, X } from "lucide-react";
import { ActivityPanel } from "./activity";
import { Label, NewsMeta } from "./ui/brand";
import { useStore } from "./data-provider";
import { Dialog, SheetContent } from "./ui/dialog";
import { Button } from "./ui/button";
import { Badge } from "./ui/badge";
import { AttachmentList } from "./attachments";
import { Avatar, CategoryIcon, LATE_BADGE, StatusBadge, TaskPrimaryAction } from "./task-bits";
import { useTaskActions } from "./use-task-actions";
import { CATEGORY, type Task } from "@/lib/types";
import { cn, dayDiff, relDeadline } from "@/lib/utils";

export function TaskSheet() {
  const { sheetTaskId, openTask, tasks, attachments, leadUI, editTask, nm } = useStore();
  const a = useTaskActions();
  const t = tasks.find((x) => x.id === sheetTaskId);
  const n = t && t.status !== "done" ? dayDiff(t.deadline) : null;
  const late = n !== null && n < 0;
  const attCount = t ? attachments.filter((x) => x.task_id === t.id).length : 0;
  const [tab, setTab] = React.useState<"details" | "activity">("details");
  const [comments, setComments] = React.useState(0);
  React.useEffect(() => { setTab("details"); setComments(0); }, [sheetTaskId]);
  return (
    <Dialog open={!!t} onOpenChange={(o) => !o && openTask(null)}>
      {t && (
        <SheetContent title={t.title}>
          <div className="sticky top-0 z-10 flex items-start gap-3 border-b bg-background/95 px-6 py-4 backdrop-blur">
            <CategoryIcon cat={t.category} />
            <div className="min-w-0 flex-1">
              <NewsMeta items={[`#${t.number}`, CATEGORY[t.category]?.label, t.deadline]} />
              <h2 className="font-display text-xl leading-tight">{t.title}</h2>
            </div>
            <Button variant="ghost" size="icon" aria-label="Bezárás" onClick={() => openTask(null)}><X /></Button>
          </div>
          <div role="tablist" className="flex gap-1 border-b px-6">
            {([["details", "Részletek"], ["activity", "Aktivitás"]] as const).map(([k, l]) => (
              <button key={k} role="tab" type="button" aria-selected={tab === k} onClick={() => setTab(k)}
                className={cn("micro -mb-px inline-flex items-center gap-1.5 border-b-2 px-3 py-3", tab === k ? "border-lime text-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}>
                {k === "activity" && <MessageSquare className="size-4" />}{l}
                {k === "activity" && comments > 0 && <span className="-skew-x-6 bg-lime px-1.5 font-display text-[10px] text-ink num">{comments}</span>}
              </button>
            ))}
          </div>
          <div className={cn("px-6 pt-5", tab !== "activity" && "hidden")}>
            <ActivityPanel taskId={t.id} onCount={setComments} />
          </div>
          <div className={cn("grid gap-6 px-6 py-5", tab !== "details" && "hidden")}>
            <div className="hud grid grid-cols-2 gap-4 rounded-sm border bg-white/[.03] p-5">
              <Meta label="Státusz"><StatusBadge status={t.status} /> {late && <Badge className={LATE_BADGE}>Lejárt</Badge>}</Meta>
              <Meta label="Pont"><span className="font-display text-xl text-lime num">{t.points}</span></Meta>
              <Meta label="Határidő">
                <span className="num">{t.deadline || "—"}</span>
                {t.status !== "done" && t.deadline && <span className={cn("text-xs", late ? "text-red-400" : "text-muted-foreground")}> · {relDeadline(t.deadline)}</span>}
              </Meta>
              <Meta label="Felelős">
                {t.assignee ? <span className="inline-flex items-center gap-2"><Avatar id={t.assignee} />{nm(t.assignee)}</span> : <span className="text-muted-foreground">Szabad</span>}
              </Meta>
            </div>
            <div className="flex flex-wrap gap-2">
              <TaskPrimaryAction t={t} size="default" />
              {leadUI && t.status === "review" && <Button variant="outline" onClick={() => a.rework(t)}>Vissza javításra</Button>}
              {leadUI && (t.status === "assigned" || t.status === "review") && <Button variant="outline" onClick={() => a.release(t)}>Vissza a poolba</Button>}
              {leadUI && t.status !== "done" && <Button variant="outline" onClick={() => { openTask(null); editTask(t); }}>Szerkesztés</Button>}
              {leadUI && t.status !== "done" && <AssignControl task={t} />}
            </div>
            <section>
              <h3 className="mb-3"><Label className="text-base">Brief</Label></h3>
              {t.brief_html ? (
                // a brief mentéskor szerveroldalon szanitizálva van (sanitize-html)
                <div className="brief text-sm" dangerouslySetInnerHTML={{ __html: t.brief_html }} />
              ) : (
                <p className="text-sm text-muted-foreground">Ehhez a taskhoz még nincs brief.</p>
              )}
            </section>
            <section className="grid gap-2">
              <h3 className="flex items-center gap-5"><Label className="text-base">Csatolmányok</Label><span className="font-display text-lime num">{attCount}</span></h3>
              <AttachmentList taskId={t.id} />
            </section>
          </div>
        </SheetContent>
      )}
    </Dialog>
  );
}

function Meta({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="grid gap-1"><div className="micro text-white/50">{label}</div><div className="text-sm">{children}</div></div>;
}

/** Lead: kézi kiosztás vagy átadás egy jóváhagyott editornak (a limit itt is érvényes). */
function AssignControl({ task }: { task: Task }) {
  const { profiles, tasks, maxActive } = useStore();
  const a = useTaskActions();
  const editors = Object.values(profiles).filter((p) => p.role === "editor" && p.status === "approved" && p.id !== task.assignee)
    .sort((x, y) => x.display_name.localeCompare(y.display_name, "hu"));
  const [who, setWho] = React.useState("");
  const load = (id: string) => tasks.filter((x) => x.assignee === id && (x.status === "assigned" || x.status === "review")).length;
  if (!editors.length) return null;
  return (
    <div className="flex items-center gap-2">
      <select value={who} onChange={(e) => setWho(e.target.value)} aria-label="Kinek"
        className="h-9 rounded-sm border border-input bg-white/[.04] px-2 text-sm outline-none focus-visible:border-lime">
        <option value="">{task.assignee ? "Átadás…" : "Kiosztás…"}</option>
        {editors.map((p) => { const n = load(p.id); return <option key={p.id} value={p.id} disabled={n >= maxActive}>{p.display_name} ({n}/{maxActive})</option>; })}
      </select>
      <Button variant="outline" disabled={!who} onClick={async () => { const p = profiles[who]; await a.assign(task, who, p?.display_name || ""); setWho(""); }}>
        {task.assignee ? "Átadás" : "Kiosztás"}
      </Button>
    </div>
  );
}
