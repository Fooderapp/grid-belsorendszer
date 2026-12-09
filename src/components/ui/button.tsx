"use client";
import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "@radix-ui/react-slot";
import { cn } from "@/lib/utils";
import { Loader2 } from "lucide-react";

export const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground shadow-xs hover:bg-primary/90",
        outline: "border bg-background shadow-xs hover:bg-accent hover:text-accent-foreground",
        secondary: "bg-secondary text-secondary-foreground hover:bg-secondary/80",
        ghost: "hover:bg-accent hover:text-accent-foreground",
        destructive: "bg-destructive text-white shadow-xs hover:bg-destructive/90",
        blue: "bg-blue-600 text-white shadow-xs hover:bg-blue-700",
        violet: "bg-violet-600 text-white shadow-xs hover:bg-violet-700",
        green: "bg-emerald-600 text-white shadow-xs hover:bg-emerald-700",
      },
      size: {
        default: "h-9 px-4 max-sm:h-10",
        sm: "h-8 px-3 max-sm:h-10",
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
