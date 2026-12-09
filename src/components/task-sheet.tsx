"use client";
import * as React from "react";
import { Paperclip, X } from "lucide-react";
import { useStore } from "./data-provider";
import { Dialog, SheetContent } from "./ui/dialog";
import { Button } from "./ui/button";
import { Badge } from "./ui/badge";
import { AttachmentList } from "./attachments";
import { Avatar, CategoryIcon, LATE_BADGE, StatusBadge, TaskPrimaryAction } from "./task-bits";
import { useTaskActions } from "./use-task-actions";
import { CATEGORY } from "@/lib/types";
import { cn, dayDiff, relDeadline } from "@/lib/utils";

export function TaskSheet() {
  const { sheetTaskId, openTask, tasks, attachments, leadUI, editTask, nm } = useStore();
  const a = useTaskActions();
  const t = tasks.find((x) => x.id === sheetTaskId);
  const n = t && t.status !== "done" ? dayDiff(t.deadline) : null;
  const late = n !== null && n < 0;
  const attCount = t ? attachments.filter((x) => x.task_id === t.id).length : 0;
  return (
    <Dialog open={!!t} onOpenChange={(o) => !o && openTask(null)}>
      {t && (
        <SheetContent title={t.title}>
          <div className="sticky top-0 z-10 flex items-start gap-3 border-b bg-background/95 px-6 py-4 backdrop-blur">
            <CategoryIcon cat={t.category} />
            <div className="min-w-0 flex-1">
              <div className="text-xs text-muted-foreground">#{t.number} · {CATEGORY[t.category]?.label}</div>
              <h2 className="text-lg font-semibold leading-snug">{t.title}</h2>
            </div>
            <Button variant="ghost" size="icon" aria-label="Bezárás" onClick={() => openTask(null)}><X /></Button>
          </div>
          <div className="grid gap-6 px-6 py-5">
            <div className="grid grid-cols-2 gap-4 rounded-lg border p-4">
              <Meta label="Státusz"><StatusBadge status={t.status} /> {late && <Badge className={LATE_BADGE}>Lejárt</Badge>}</Meta>
              <Meta label="Pont"><span className="font-semibold num">{t.points}</span></Meta>
              <Meta label="Határidő">
                <span className="num">{t.deadline || "—"}</span>
                {t.status !== "done" && t.deadline && <span className={cn("text-xs", late ? "text-red-600 dark:text-red-400" : "text-muted-foreground")}> · {relDeadline(t.deadline)}</span>}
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
            </div>
            <section>
              <h3 className="mb-2 text-sm font-semibold">Brief</h3>
              {t.brief_html ? (
                // a brief mentéskor szerveroldalon szanitizálva van (sanitize-html)
                <div className="brief text-sm" dangerouslySetInnerHTML={{ __html: t.brief_html }} />
              ) : (
                <p className="text-sm text-muted-foreground">Ehhez a taskhoz még nincs brief.</p>
              )}
            </section>
            <section className="grid gap-2">
              <h3 className="flex items-center gap-2 text-sm font-semibold"><Paperclip className="size-4" />Csatolmányok <span className="font-normal text-muted-foreground num">{attCount}</span></h3>
              <AttachmentList taskId={t.id} />
            </section>
          </div>
        </SheetContent>
      )}
    </Dialog>
  );
}

function Meta({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="grid gap-1"><div className="text-xs text-muted-foreground">{label}</div><div className="text-sm">{children}</div></div>;
}
