import * as React from "react";
import { cn } from "@/lib/utils";

/** Alap címke. Ecsetes változatok: brand.tsx → BrushBadge. */
export function Badge({ className, ...props }: React.ComponentProps<"span">) {
  return <span className={cn("inline-flex w-fit items-center gap-1 whitespace-nowrap rounded-sm border px-2 py-0.5 text-xs font-medium", className)} {...props} />;
}
