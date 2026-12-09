"use client";
import * as React from "react";
import { FormPending } from "./button";

/** Űrlap, amely küldés alatt letiltja és pörgeti a submit gombját, és kétszeri küldést sem enged. */
export function Form({ onSubmit, children, ...props }: Omit<React.ComponentProps<"form">, "onSubmit"> & { onSubmit: (e: React.FormEvent<HTMLFormElement>) => unknown }) {
  const [busy, setBusy] = React.useState(false);
  const mounted = React.useRef(true);
  React.useEffect(() => () => { mounted.current = false; }, []);
  return (
    <form
      {...props}
      onSubmit={(e) => {
        e.preventDefault();
        if (busy) return;
        const r = onSubmit(e) as unknown;
        if (r && typeof (r as Promise<unknown>).then === "function") {
          setBusy(true);
          (r as Promise<unknown>).catch(() => {}).finally(() => mounted.current && setBusy(false));
        }
      }}
    >
      <FormPending.Provider value={busy}>{children}</FormPending.Provider>
    </form>
  );
}
