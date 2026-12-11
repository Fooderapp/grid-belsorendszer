"use client";
import * as React from "react";
import { CheckCircle2, Info, Loader2, X, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import * as D from "@radix-ui/react-dialog";

type Variant = "success" | "error" | "info" | "loading";
type Item = { id: number; msg: string; variant: Variant; leaving?: boolean };
export type ToastFn = ((msg: string, variant?: Variant) => number) & {
  success: (msg: string) => number;
  error: (msg: string) => number;
  info: (msg: string) => number;
  loading: (msg: string) => number;
  /** Egy betöltés-toast lecserélése az eredményre. */
  update: (id: number, msg: string, variant: Variant) => void;
  dismiss: (id: number) => void;
  /** Futtat egy műveletet: közben „…” toast, utána siker vagy hiba. */
  promise: <T>(p: Promise<T>, msgs: { loading: string; success: string | ((v: T) => string); error?: string | ((e: unknown) => string) }) => Promise<T>;
};

const noop = (() => 0) as unknown as ToastFn;
const Ctx = React.createContext<ToastFn>(noop);
export const useToast = () => React.useContext(Ctx);

const ICON: Record<Variant, React.ReactNode> = {
  success: <CheckCircle2 className="size-5 shrink-0 text-emerald-500" />,
  error: <XCircle className="size-5 shrink-0 text-red-500" />,
  info: <Info className="size-5 shrink-0 text-blue-500" />,
  loading: <Loader2 className="size-5 shrink-0 animate-spin text-muted-foreground" />,
};
const BAR: Record<Variant, string> = { success: "bg-emerald-500", error: "bg-red-500", info: "bg-blue-500", loading: "bg-muted-foreground/40" };
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String((e as { message?: string })?.message || e));

export function Toaster({ children }: { children: React.ReactNode }) {
  const [items, setItems] = React.useState<Item[]>([]);
  const seq = React.useRef(0);
  const timers = React.useRef(new Map<number, ReturnType<typeof setTimeout>>());

  const remove = React.useCallback((id: number) => {
    setItems((xs) => xs.map((x) => (x.id === id ? { ...x, leaving: true } : x)));
    setTimeout(() => setItems((xs) => xs.filter((x) => x.id !== id)), 180);
  }, []);
  const schedule = React.useCallback((id: number, variant: Variant) => {
    const old = timers.current.get(id);
    if (old) clearTimeout(old);
    if (variant === "loading") return;
    timers.current.set(id, setTimeout(() => remove(id), variant === "error" ? 6000 : 3500));
  }, [remove]);

  const api = React.useMemo(() => {
    const show = ((msg: string, variant: Variant = "info") => {
      const id = ++seq.current;
      setItems((xs) => [...xs.slice(-3), { id, msg, variant }]);
      schedule(id, variant);
      return id;
    }) as ToastFn;
    show.success = (m) => show(m, "success");
    show.error = (m) => show(m, "error");
    show.info = (m) => show(m, "info");
    show.loading = (m) => show(m, "loading");
    show.update = (id, msg, variant) => { setItems((xs) => xs.map((x) => (x.id === id ? { ...x, msg, variant } : x))); schedule(id, variant); };
    show.dismiss = remove;
    show.promise = async (p, m) => {
      const id = show.loading(m.loading);
      try {
        const v = await p;
        show.update(id, typeof m.success === "function" ? m.success(v) : m.success, "success");
        return v;
      } catch (e) {
        show.update(id, typeof m.error === "function" ? m.error(e) : m.error ? `${m.error} ${errMsg(e)}` : `Nem sikerült: ${errMsg(e)}`, "error");
        throw e;
      }
    };
    return show;
  }, [schedule, remove]);

  return (
    <Ctx.Provider value={api}>
      {children}
      <div className="pointer-events-none fixed bottom-4 right-4 z-[80] flex w-[min(380px,calc(100%-2rem))] flex-col gap-2" aria-live="polite">
        {items.map((t) => (
          <div key={t.id} role={t.variant === "error" ? "alert" : "status"}
            className={cn("toast-in pointer-events-auto relative flex items-start gap-3 overflow-hidden rounded-lg border bg-popover py-3 pl-4 pr-9 text-sm font-medium text-popover-foreground shadow-lg", t.leaving && "toast-out")}>
            <span className={cn("absolute inset-y-0 left-0 w-1", BAR[t.variant])} />
            {ICON[t.variant]}
            <span className="pt-0.5 leading-snug">{t.msg}</span>
            <button type="button" aria-label="Bezárás" onClick={() => remove(t.id)} className="absolute right-2 top-2 rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground"><X className="size-3.5" /></button>
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}

/** Megerősítő párbeszéd hook (AlertDialog). */
const ConfirmCtx = React.createContext<(text: string, yes?: string) => Promise<boolean>>(async () => false);
export const useConfirm = () => React.useContext(ConfirmCtx);
export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = React.useState<{ text: string; yes: string; resolve: (v: boolean) => void } | null>(null);
  const ask = React.useCallback((text: string, yes = "Folytatás") => new Promise<boolean>((resolve) => setState({ text, yes, resolve })), []);
  const close = (v: boolean) => { state?.resolve(v); setState(null); };
  return (
    <ConfirmCtx.Provider value={ask}>
      {children}
      {/* Radix dialógus, hogy egy másik (pl. a task panel) dialógus fölött is kattintható és fókuszálható legyen */}
      <D.Root open={!!state} onOpenChange={(o) => { if (!o) close(false); }}>
        <D.Portal>
          <D.Overlay className="fixed inset-0 z-[70] bg-black/60" />
          <D.Content role="alertdialog" className="fixed left-1/2 top-1/2 z-[71] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-sm border bg-popover p-6 shadow-lg">
            <D.Title className="font-display text-lg">Biztos vagy benne?</D.Title>
            <D.Description className="mt-2 text-sm text-muted-foreground">{state?.text}</D.Description>
            <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button className="micro h-9 rounded-sm border border-white/20 px-4 hover:border-lime hover:text-lime" onClick={() => close(false)}>Mégse</button>
              <button className="h-9 rounded-sm bg-destructive px-4 font-display text-sm text-white hover:bg-destructive/90" onClick={() => close(true)} autoFocus>{state?.yes}</button>
            </div>
          </D.Content>
        </D.Portal>
      </D.Root>
    </ConfirmCtx.Provider>
  );
}
