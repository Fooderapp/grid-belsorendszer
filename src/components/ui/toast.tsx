"use client";
import * as React from "react";

const Ctx = React.createContext<(msg: string) => void>(() => {});
export const useToast = () => React.useContext(Ctx);

export function Toaster({ children }: { children: React.ReactNode }) {
  const [msg, setMsg] = React.useState<string | null>(null);
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const show = React.useCallback((m: string) => {
    setMsg(m);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setMsg(null), 3200);
  }, []);
  return (
    <Ctx.Provider value={show}>
      {children}
      {msg && (
        <div role="status" className="fixed bottom-4 right-4 z-[60] max-w-[calc(100%-2rem)] rounded-lg border bg-popover px-4 py-3 text-sm font-medium text-popover-foreground shadow-lg">
          {msg}
        </div>
      )}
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
      {state && (
        <div className="fixed inset-0 z-[70] grid place-items-center bg-black/50 p-4" role="alertdialog" aria-modal="true">
          <div className="w-full max-w-md rounded-lg border bg-background p-6 shadow-lg">
            <h3 className="text-lg font-semibold">Biztos vagy benne?</h3>
            <p className="mt-2 text-sm text-muted-foreground">{state.text}</p>
            <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button className="h-9 rounded-md border bg-background px-4 text-sm font-medium hover:bg-accent" onClick={() => close(false)}>Mégse</button>
              <button className="h-9 rounded-md bg-destructive px-4 text-sm font-medium text-white hover:bg-destructive/90" onClick={() => close(true)} autoFocus>{state.yes}</button>
            </div>
          </div>
        </div>
      )}
    </ConfirmCtx.Provider>
  );
}
