"use client";
import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "@radix-ui/react-slot";
import { cn } from "@/lib/utils";
import { Loader2 } from "lucide-react";

// GRID/CTA: ecsetsávos, Saira Black Italic gombok (lila és lime), mellettük visszafogott outline/ghost
export const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-sm text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-lime/70 disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "brush brush-cta-purple font-display text-white tracking-wide",
        blue: "brush brush-cta-purple font-display text-white tracking-wide",
        violet: "brush brush-cta-purple font-display text-white tracking-wide",
        lime: "brush brush-cta-lime font-display text-ink tracking-wide",
        green: "brush brush-cta-lime font-display text-ink tracking-wide",
        outline: "border border-white/20 bg-transparent micro hover:border-lime hover:text-lime",
        secondary: "bg-white/8 text-white hover:bg-white/12",
        ghost: "text-white/80 hover:bg-white/8 hover:text-white",
        destructive: "bg-destructive font-display text-white hover:bg-destructive/90",
      },
      size: {
        default: "h-9 px-5 max-sm:h-10",
        sm: "h-8 px-3.5 text-[13px] max-sm:h-10",
        icon: "size-8 max-sm:size-10",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
);

/** A <Form> küldés közbeni állapota, hogy a submit gomb pörögjön. */
export const FormPending = React.createContext(false);

type ButtonProps = React.ComponentProps<"button"> & VariantProps<typeof buttonVariants> & { asChild?: boolean; loading?: boolean };

export function Button({ className, variant, size, asChild, loading, onClick, disabled, children, type, ...props }: ButtonProps) {
  const [busy, setBusy] = React.useState(false);
  const formBusy = React.useContext(FormPending);
  const mounted = React.useRef(true);
  React.useEffect(() => () => { mounted.current = false; }, []);
  const pending = !!loading || busy || (type === "submit" && formBusy);
  const handle = onClick && ((e: React.MouseEvent<HTMLButtonElement>) => {
    const r = onClick(e) as unknown;
    if (r && typeof (r as Promise<unknown>).then === "function") {
      setBusy(true);
      (r as Promise<unknown>).catch(() => {}).finally(() => mounted.current && setBusy(false));
    }
  });
  if (asChild) return <Slot className={cn(buttonVariants({ variant, size }), className)} onClick={onClick} {...props}>{children}</Slot>;
  return (
    <button type={type} className={cn(buttonVariants({ variant, size }), className)} onClick={handle} disabled={disabled || pending} aria-busy={pending || undefined} {...props}>
      {pending && <Loader2 className="animate-spin" />}
      {pending && size === "icon" ? null : children}
    </button>
  );
}
