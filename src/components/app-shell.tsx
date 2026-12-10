"use client";
import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Calendar, CheckCircle2, Clock, Coins, Eye, Home, Inbox, LogOut, Plus, Search, Settings, User, Users } from "lucide-react";
import { useStore } from "./data-provider";
import { Button } from "./ui/button";
import { Select } from "./ui/input";
import { Avatar } from "./task-bits";
import { GridLogo } from "./ui/brand";
import { TaskSheet } from "./task-sheet";
import { TaskForm } from "./task-form";
import { EventForm } from "./calendar";
import { supabaseBrowser } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

const NAV_TASKS = [
  { href: "/", label: "Áttekintés", icon: Home },
  { href: "/pool", label: "Pool", icon: Inbox, count: "pool" },
  { href: "/active", label: "Folyamatban", icon: Clock, count: "active" },
  { href: "/done", label: "Kész", icon: CheckCircle2 },
  { href: "/mine", label: "Saját", icon: User, count: "mine" },
] as const;
const NAV_STUDIO = [
  { href: "/team", label: "Csapat", icon: Users, count: "team" },
  { href: "/calendar", label: "Naptár", icon: Calendar },
  { href: "/periods", label: "Időszakok", icon: Coins },
  { href: "/settings", label: "Beállítások", icon: Settings },
] as const;
const ALL = [...NAV_TASKS, ...NAV_STUDIO];

export const SearchCtx = React.createContext("");

export function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const { tasks, viewer, profiles, me, isLead, leadUI, previewAs, setPreviewAs, editTask, editEvent } = useStore();
  const [q, setQ] = React.useState("");
  const counts: Record<string, number> = {
    pool: tasks.filter((t) => t.status === "open").length,
    active: tasks.filter((t) => t.status === "assigned" || t.status === "review").length,
    mine: tasks.filter((t) => t.assignee === viewer && t.status !== "done").length,
    team: leadUI ? Object.values(profiles).filter((p) => p.status === "pending").length : 0,
  };
  const current = ALL.find((n) => (n.href === "/" ? path === "/" : path.startsWith(n.href))) || ALL[0];
  const editors = Object.values(profiles).filter((p) => p.role === "editor" && p.status === "approved");

  const navItem = (n: (typeof ALL)[number]) => {
    const active = n === current;
    const c = "count" in n ? counts[n.count] : 0;
    return (
      <Link key={n.href} href={n.href} data-active={active}
        className="group relative flex h-9 items-center gap-2.5 rounded-sm px-3 text-[13px] text-white/70 outline-none hover:bg-white/[.05] hover:text-white focus-visible:ring-2 focus-visible:ring-lime/70 data-[active=true]:bg-white/[.07] data-[active=true]:text-white">
        <span className="absolute inset-y-1.5 left-0 w-[3px] bg-lime opacity-0 group-data-[active=true]:opacity-100" />
        <n.icon className="size-4 group-data-[active=true]:text-lime" /><span className="flex-1 font-medium">{n.label}</span>{c > 0 && <span className="font-display text-xs text-lime num">{c}</span>}
      </Link>
    );
  };

  return (
    <SearchCtx.Provider value={q}>
      <div className="flex min-h-screen">
        <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r bg-sidebar md:flex">
          <div className="flex h-16 items-center gap-2 border-b px-4">
            <GridLogo />
            <div className="font-display text-[13px] leading-tight text-white/90">Grid<br /><span className="text-lime">Project</span></div>
          </div>
          <nav className="flex-1 overflow-y-auto p-2">
            <div className="micro flex h-8 items-center px-3 text-white/40">Taskok</div>
            <div className="grid gap-1">{NAV_TASKS.map(navItem)}</div>
            <div className="micro mt-4 flex h-8 items-center px-3 text-white/40">Studio</div>
            <div className="grid gap-1">{NAV_STUDIO.map(navItem)}</div>
          </nav>
          <div className="flex items-center gap-2 border-t p-3 text-sm">
            <Avatar id={viewer} size="size-8 text-xs" />
            <div className="min-w-0 flex-1 leading-tight">
              <div className="truncate font-medium">{profiles[viewer]?.display_name || me.display_name}</div>
              <div className="micro mt-0.5 text-lime/80">{leadUI ? "Lead" : "Editor"}{previewAs ? " · előnézet" : ""}</div>
            </div>
            <Button variant="ghost" size="icon" aria-label="Kijelentkezés" onClick={async () => { await supabaseBrowser().auth.signOut(); location.href = "/login"; }}><LogOut /></Button>
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-20 border-b bg-background/85 backdrop-blur">
            <div className="flex min-h-14 flex-wrap items-center gap-3 px-4 py-2 lg:px-6">
              <div className="flex shrink-0 items-center gap-2 md:hidden">
                <GridLogo className="h-9 w-24" />
              </div>
              <nav className="flex min-w-0 items-center gap-1.5 text-sm text-muted-foreground">
                <span className="micro hidden text-white/40 md:inline">Grid Project</span><span className="hidden h-3 w-px bg-white/30 md:inline-block" />
                <span className="truncate font-display text-base text-white">{current.label}</span>
              </nav>
              <div className="ml-auto flex items-center gap-2">
                {isLead && (
                  <div className="flex items-center gap-2">
                    <div className="inline-flex h-9 items-center rounded-sm border border-white/15 p-[3px] text-white/60">
                      <button onClick={() => setPreviewAs(null)} className={cn("micro inline-flex h-full items-center rounded-[2px] px-3", !previewAs && "bg-lime text-ink")}>Lead</button>
                      <button onClick={() => setPreviewAs(previewAs || editors[0]?.id || "__new")} className={cn("micro inline-flex h-full items-center gap-1 rounded-[2px] px-3", previewAs && "bg-lime text-ink")}><Eye className="size-3.5" />Editor nézet</button>
                    </div>
                    {previewAs && (
                      <Select aria-label="Kinek a szemével" value={previewAs} onChange={(e) => setPreviewAs(e.target.value)} className="max-w-[160px]">
                        {editors.map((p) => <option key={p.id} value={p.id}>{p.display_name}</option>)}
                        <option value="__new">Új editor (üres)</option>
                      </Select>
                    )}
                  </div>
                )}
                <div className="relative hidden sm:block">
                  <Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <input value={q} onChange={(e) => setQ(e.target.value)} type="search" placeholder="Keresés…" className="h-9 w-56 rounded-sm border border-input bg-white/[.04] pl-8 pr-3 text-base outline-none placeholder:italic focus-visible:border-lime focus-visible:ring-2 focus-visible:ring-lime/30 md:text-sm" />
                </div>
                {leadUI && (
                  <Button variant="blue" onClick={() => (path.startsWith("/calendar") ? editEvent({ event: null }) : editTask(null))}>
                    <Plus />{path.startsWith("/calendar") ? "Új esemény" : "Új task"}
                  </Button>
                )}
              </div>
            </div>
            <div className="overflow-x-auto px-4 pb-3 md:hidden">
              <div className="inline-flex h-10 w-max items-center rounded-sm border border-white/15 p-[3px] text-white/60">
                {ALL.map((n) => (
                  <Link key={n.href} href={n.href} className={cn("micro inline-flex h-full items-center whitespace-nowrap rounded-[2px] px-3", n === current && "bg-lime text-ink")}>{n.label}</Link>
                ))}
              </div>
            </div>
          </header>
          {previewAs && (
            <div className="px-4 pt-4 lg:px-6">
              <div className="flex flex-wrap items-center gap-3 rounded-sm border border-purple/60 bg-purple/15 px-4 py-3 text-sm">
                <Eye className="size-4" />
                <span className="min-w-[200px] flex-1"><b>Editor nézet</b> · így látja a rendszert <b>{previewAs === "__new" ? "egy új editor" : profiles[previewAs]?.display_name}</b>. Csak előnézet, a gombok nem módosítanak.</span>
                <Button variant="outline" size="sm" onClick={() => setPreviewAs(null)}>Vissza a lead nézethez</Button>
              </div>
            </div>
          )}
          <main className="grid flex-1 gap-6 px-4 py-6 lg:px-6">{children}</main>
        </div>
      </div>
      <TaskSheet />
      <TaskForm />
      <EventForm />
    </SearchCtx.Provider>
  );
}
