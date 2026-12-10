"use client";
import * as React from "react";
import { Box, Check, Code, MoreHorizontal, Paintbrush, Paperclip } from "lucide-react";
import { useStore } from "./data-provider";
import { useTaskActions } from "./use-task-actions";
import { Badge } from "./ui/badge";
import { BrushBadge, NumBrush } from "./ui/brand";
import { Button } from "./ui/button";
import { Dropdown, DropdownContent, DropdownItem, DropdownSeparator, DropdownTrigger } from "./ui/dropdown";
import { cn, dayDiff, initials, relDeadline, stripHtml } from "@/lib/utils";
import { CATEGORY, STATUS_LABEL, type Task, type TaskStatus } from "@/lib/types";

// Státuszok a GRID színeivel: szabad = lime, folyamatban = fehér, ellenőrzés = lila, kész = halvány lime
export const STATUS_STYLE: Record<TaskStatus, { dot: string; tone: "lime" | "white" | "purple" | null }> = {
  open: { dot: "bg-lime", tone: "lime" },
  assigned: { dot: "bg-white", tone: "white" },
  review: { dot: "bg-purple", tone: "purple" },
  done: { dot: "bg-lime/40", tone: null },
};
export const LATE_BADGE = "border-red-500/50 bg-red-500/15 text-red-300 font-display text-[11px] tracking-wide";

const CAT_STYLE = {
  design: { Icon: Paintbrush, cls: "bg-lime/12 text-lime ring-1 ring-lime/30" },
  ue: { Icon: Box, cls: "bg-purple/25 text-white ring-1 ring-purple/60" },
  cpp: { Icon: Code, cls: "bg-white/8 text-white ring-1 ring-white/20" },
} as const;

export function CategoryIcon({ cat, className }: { cat: Task["category"]; className?: string }) {
  const c = CAT_STYLE[cat] || CAT_STYLE.design;
  return (
    <span title={CATEGORY[cat]?.label} className={cn("flex size-9 shrink-0 -skew-x-6 items-center justify-center rounded-sm", c.cls, className)}>
      <c.Icon className="size-4 skew-x-6" />
    </span>
  );
}
export const CAT_PICK_STYLE = CAT_STYLE;

export function StatusBadge({ status }: { status: TaskStatus }) {
  const s = STATUS_STYLE[status];
  if (!s.tone) return <span className="inline-flex items-center gap-1.5 font-display text-[11px] text-lime/80"><Check className="size-3.5" />{STATUS_LABEL[status]}</span>;
  return <BrushBadge tone={s.tone}>{STATUS_LABEL[status]}</BrushBadge>;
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

const GRID = "md:grid-cols-[minmax(0,1fr)_96px_minmax(0,130px)_92px_52px_auto] md:gap-x-3";

export function TaskTable({ tasks, empty }: { tasks: Task[]; empty: string }) {
  if (!tasks.length) return <div className="border-t px-6 py-14 text-center text-sm text-muted-foreground">{empty}</div>;
  return (
    <div>
      <div className={cn("micro hidden h-10 items-center gap-x-4 border-t pl-7 pr-6 text-white/50 md:grid", GRID)}>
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
      className={cn("relative grid cursor-pointer gap-x-4 gap-y-2 border-t py-4 pl-7 pr-6 outline-none hover:bg-white/[.04] focus-visible:bg-white/[.06] md:items-center", GRID)}
    >
      <span className={cn("absolute inset-y-0 left-0 w-1", STATUS_STYLE[t.status].dot)} />
      <div className="flex min-w-0 items-start gap-4">
        <NumBrush className="mt-0.5 shrink-0">{String(t.number).padStart(2, "0")}</NumBrush>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-display text-[15px] leading-tight [overflow-wrap:anywhere]">{t.title}</span>
            {late && <Badge className={LATE_BADGE}>Lejárt</Badge>}
          </div>
          <div className="mt-1 flex items-center gap-2">
            <CategoryIcon cat={t.category} className="size-5 [&_svg]:size-3" />
            <span className="micro text-white/60">{CATEGORY[t.category]?.label}</span>
            {attCount > 0 && <span className="inline-flex items-center gap-0.5 text-xs text-muted-foreground"><Paperclip className="size-3" />{attCount}</span>}
          </div>
          {brief && <div className="mt-1 line-clamp-2 text-sm italic text-muted-foreground">{brief}</div>}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 md:contents">
        <div><StatusBadge status={t.status} /></div>
        <div className="flex items-center gap-2 text-sm">
          {t.assignee ? (<><Avatar id={t.assignee} /><span className="truncate">{nm(t.assignee)}</span></>) : <span className="text-muted-foreground">—</span>}
        </div>
        <div className="whitespace-nowrap text-sm leading-tight num">
          <span className={late ? "font-medium text-red-400" : soon ? "font-medium text-lime" : "text-muted-foreground"}>{t.deadline || "—"}</span>
          {t.status !== "done" && t.deadline && <span className={cn("block text-xs italic", late ? "text-red-400" : "text-muted-foreground")}>{relDeadline(t.deadline)}</span>}
        </div>
        <div className="whitespace-nowrap md:text-right">
          <span className="font-display text-lg text-lime num">{t.points}<span className="ml-0.5 text-xs text-white/50">p</span></span>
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
