import * as React from "react";
import { cn } from "@/lib/utils";

/** GRID/Label: lime ecsetsáv, rajta Saira Black Italic felirat. */
export function Label({ children, className }: { children: React.ReactNode; className?: string }) {
  return <span className={cn("brush brush-label inline-block px-2 py-0.5 font-display text-lg leading-tight text-ink", className)}>{children}</span>;
}

/** GRID/Badge: tömör kis ecsetcímke (lime / lila / fehér). */
export function BrushBadge({ tone = "lime", children, className }: { tone?: "lime" | "purple" | "white"; children: React.ReactNode; className?: string }) {
  return (
    <span className={cn("brush inline-flex w-fit items-center gap-1 whitespace-nowrap px-2 py-px font-display text-[11px] leading-tight",
      tone === "lime" && "brush-badge-lime text-ink", tone === "purple" && "brush-badge-purple text-white", tone === "white" && "brush-badge-white text-ink", className)}>
      {children}
    </span>
  );
}

/** GRID/Patch Item számozás: lila ecsetfolt, rajta a szám. */
export function NumBrush({ children, className }: { children: React.ReactNode; className?: string }) {
  return <span className={cn("brush brush-num inline-flex h-8 min-w-11 items-center justify-center px-1.5 font-display text-base text-white num", className)}>{children}</span>;
}

/** GRID/News Meta: lime sorszám · kategória · dátum, függőleges elválasztókkal. */
export function NewsMeta({ items, className }: { items: React.ReactNode[]; className?: string }) {
  return (
    <div className={cn("flex flex-wrap items-center gap-2.5", className)}>
      {items.filter(Boolean).map((it, i) => (
        <React.Fragment key={i}>
          {i > 0 && <span className="h-3 w-px bg-white/40" />}
          <span className={i === 0 ? "font-display text-sm text-lime" : "micro text-white/80"}>{it}</span>
        </React.Fragment>
      ))}
    </div>
  );
}

/** GRID/Stat Bar: 1–5 ecsetszegmens. */
export function StatBar({ level, label }: { level: number; label?: string }) {
  return (
    <div className="grid gap-1.5">
      {label && <span className="micro text-white/80">{label}</span>}
      <span className="flex gap-1">{[1, 2, 3, 4, 5].map((i) => <span key={i} className={cn("seg", i <= level && "seg-on")} />)}</span>
    </div>
  );
}

/** THE GRID logó (Figma GRID/Logo). */
export function GridLogo({ className }: { className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  // a forrás négyzetes, a felirat középen van: széles dobozba vágjuk
  return <img src="/api/brand/grid-logo" alt="THE GRID" className={cn("h-11 w-28 object-cover", className)} />;
}
