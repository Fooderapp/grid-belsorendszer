import * as React from "react";
import { cn } from "@/lib/utils";
import { Label } from "./brand";

/** Kártya GRID/HUD Frame sarokjelölőkkel. */
export function Card({ className, hud = true, ...props }: React.ComponentProps<"div"> & { hud?: boolean }) {
  return <div className={cn("bg-card/90 text-card-foreground rounded-sm border backdrop-blur-[2px]", hud && "hud", className)} {...props} />;
}
export function CardHeader({ title, description, action, className }: { title: React.ReactNode; description?: React.ReactNode; action?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-wrap items-start justify-between gap-3 px-6 pt-7 pb-4", className)}>
      <div className="min-w-0">
        <h2><Label>{title}</Label></h2>
        {description && <p className="mt-3 text-sm italic text-muted-foreground">{description}</p>}
      </div>
      {action}
    </div>
  );
}
