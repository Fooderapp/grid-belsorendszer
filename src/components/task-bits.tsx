"use client";
import * as React from "react";
import { Box, Check, Code, MoreHorizontal, Paintbrush, Paperclip } from "lucide-react";
import { useStore } from "./data-provider";
import { useTaskActions } from "./use-task-actions";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Dropdown, DropdownContent, DropdownItem, DropdownSeparator, DropdownTrigger } from "./ui/dropdown";
import { cn, dayDiff, initials, relDeadline, stripHtml } from "@/lib/utils";
import { CATEGORY, STATUS_LABEL, type Task, type TaskStatus } from "@/lib/types";

export const STATUS_STYLE: Record<TaskStatus, { dot: string; badge: string }> = {
  open: { dot: "bg-blue-500", badge: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30" },
  assigned: { dot: "bg-amber-500", badge: "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30" },
  review: { dot: "bg-violet-500", badge: "bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-500/15 dark:text-violet-300 dark:border-violet-500/30" },
  done: { dot: "bg-emerald-500", badge: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30" },
};
export const LATE_BADGE = "bg-red-50 text-red-700 border-red-200 dark:bg-red-500/15 dark:text-red-300 dark:border-red-500/30";

const CAT_STYLE = {
  design: { Icon: Paintbrush, cls: "bg-pink-50 text-pink-600 dark:bg-pink-500/15 dark:text-pink-300" },
  ue: { Icon: Box, cls: "bg-sky-50 text-sky-600 dark:bg-sky-500/15 dark:text-sky-300" },
  cpp: { Icon: Code, cls: "bg-orange-50 text-orange-600 dark:bg-orange-500/15 dark:text-orange-300" },
} as const;

export function CategoryIcon({ cat, className }: { cat: Task["category"]; className?: string }) {
  const c = CAT_STYLE[cat] || CAT_STYLE.design;
  return (
    <span title={CATEGORY[cat]?.label} className={cn("flex size-9 shrink-0 items-center justify-center rounded-lg", c.cls, className)}>
      <c.Icon className="size-4" />
    </span>
  );
}
export const CAT_PICK_STYLE = CAT_STYLE;

export function StatusBadge({ status }: { status: TaskStatus }) {
  return (
    <Badge className={STATUS_STYLE[status].badge}>
      <span className={cn("size-1.5 rounded-full", STATUS_STYLE[status].dot)} />
      {STATUS_LABEL[status]}
    </Badge>
  );
}

export function Avatar({ id, size = "size-6 text-[10px]" }: { id: string; size?: string }) {
  const { profiles, nm } = useStore();
  const p = profiles[id];
  return p?.avatar_url ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={p.avatar_url} alt="" className={cn("shrink-0 rounded-full object-cover", size)} />
  ) : (
    <span className={cn("flex shrink-0 items-center justify-center rounded-full bg-muted font-medium", size)}>{initials(nm(id))}</span>
  );
}

const GRID = "md:grid-cols-[minmax(0,1fr)_140px_150px_110px_56px_auto]";

export function TaskTable({ tasks, empty }: { tasks: Task[]; empty: string }) {
  if (!tasks.length) return <div className="border-t px-6 py-14 text-center text-sm text-muted-foreground">{empty}</div>;
  return (
    <div>
      <div className={cn("hidden h-10 items-center gap-x-4 border-t pl-7 pr-6 text-sm font-medium text-muted-foreground md:grid", GRID)}>
        <span>Task</span><span>Státusz</span><span>Felelős</span><span>Határidő</span><span className="text-right">Pont</span><span className="w-8" />
      </div>
      {tasks.map((t) => <TaskRow key={t.id} t={t} />)}
    </div>
  );
}

export function TaskRow({ t }: { t: Task }) {
  const { openTask, attachments, nm } = useStore();
  const n = t.status !== "done" ? dayDiff(t.deadline) : null;
  const late = n !== null && n < 0, soon = n !== null && n >= 0 && n <= 2;
  const attCount = attachments.filter((a) => a.task_id === t.id).length;
  const brief = stripHtml(t.brief_html || "");
  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={`${t.title} megnyitása`}
      onClick={(e) => { if (!(e.target as HTMLElement).closest("button,a,[role=menu]")) openTask(t.id); }}
      onKeyDown={(e) => { if ((e.key === "Enter" || e.key === " ") && e.target === e.currentTarget) { e.preventDefault(); openTask(t.id); } }}
      className={cn("relative grid cursor-pointer gap-x-4 gap-y-2 border-t py-4 pl-7 pr-6 outline-none hover:bg-muted/40 focus-visible:bg-muted/60 md:items-center", GRID)}
    >
      <span className={cn("absolute inset-y-0 left-0 w-1", STATUS_STYLE[t.status].dot)} />
      <div className="flex min-w-0 items-start gap-3">
        <CategoryIcon cat={t.category} />
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 font-medium">
            <span className="text-muted-foreground num">#{t.number}</span>{t.title}
            {late && <Badge className={LATE_BADGE}>Lejárt</Badge>}
          </div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            {CATEGORY[t.category]?.label}
            {attCount > 0 && <span className="inline-flex items-center gap-0.5"><Paperclip className="size-3" />{attCount}</span>}
          </div>
          {brief && <div className="line-clamp-2 text-sm text-muted-foreground">{brief}</div>}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 md:contents">
        <div><StatusBadge status={t.status} /></div>
        <div className="flex items-center gap-2 text-sm">
          {t.assignee ? (<><Avatar id={t.assignee} /><span className="truncate">{nm(t.assignee)}</span></>) : <span className="text-muted-foreground">—</span>}
        </div>
        <div className="whitespace-nowrap text-sm leading-tight num">
          <span className={late ? "font-medium text-red-600 dark:text-red-400" : soon ? "font-medium text-amber-700 dark:text-amber-300" : "text-muted-foreground"}>{t.deadline || "—"}</span>
          {t.status !== "done" && t.deadline && <span className={cn("block text-xs", late ? "text-red-600 dark:text-red-400" : "text-muted-foreground")}>{relDeadline(t.deadline)}</span>}
        </div>
        <div className="whitespace-nowrap md:text-right">
          <span className="inline-flex items-center rounded-md bg-muted px-2 py-0.5 text-sm font-semibold num">{t.points}<span className="ml-1 text-xs font-normal text-muted-foreground">p</span></span>
        </div>
      </div>
      <div className="flex items-center gap-1 md:justify-end"><TaskPrimaryAction t={t} size="sm" /><TaskMenu t={t} /></div>
    </div>
  );
}

export function TaskPrimaryAction({ t, size = "sm" }: { t: Task; size?: "sm" | "default" }) {
  const { leadUI, viewer } = useStore();
  const a = useTaskActions();
  if (t.status === "open" && !leadUI) return <Button variant="blue" size={size} onClick={() => a.claim(t)}>Elvállalom</Button>;
  if (t.status === "assigned" && t.assignee === viewer) return <Button variant="violet" size={size} onClick={() => a.submit(t)}>Kész, ellenőrzésre</Button>;
  if (leadUI && t.status === "review") return <Button variant="green" size={size} onClick={() => a.approve(t)}><Check />Jóváhagyás</Button>;
  return null;
}

export function TaskMenu({ t }: { t: Task }) {
  const { leadUI, editTask } = useStore();
  const a = useTaskActions();
  if (!leadUI) return null;
  return (
    <Dropdown>
      <DropdownTrigger asChild><Button variant="ghost" size="icon" aria-label="Továbbiak"><MoreHorizontal /></Button></DropdownTrigger>
      <DropdownContent>
        {t.status === "review" && <DropdownItem onSelect={() => a.rework(t)}>Vissza javításra</DropdownItem>}
        {(t.status === "assigned" || t.status === "review") && <DropdownItem onSelect={() => a.release(t)}>Vissza a poolba</DropdownItem>}
        {t.status !== "done" && <DropdownItem onSelect={() => editTask(t)}>Szerkesztés</DropdownItem>}
        <DropdownSeparator />
        <DropdownItem className="text-destructive" onSelect={() => a.remove(t)}>Törlés</DropdownItem>
      </DropdownContent>
    </Dropdown>
  );
}
