"use client";
import * as React from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { Loader2 } from "lucide-react";

const ERR: Record<string, string> = {
  guild: "Csak a Grid Project Discord szerverének tagjai léphetnek be. Kérj meghívót egy leadtől.",
  auth: "A belépés nem sikerült, próbáld újra.",
};

export default function LoginPage() {
  const [err, setErr] = React.useState<string | null>(null);
  React.useEffect(() => setErr(new URLSearchParams(location.search).get("error")), []);
  const [busy, setBusy] = React.useState(false);
  const login = async () => {
    setBusy(true); setErr(null);
    const { error } = await supabaseBrowser().auth.signInWithOAuth({ provider: "discord", options: { redirectTo: `${location.origin}/auth/callback`, scopes: "identify email guilds" } });
    if (error) { setBusy(false); setErr("auth"); }
  };
  return (
    <main className="grid min-h-screen place-items-center p-6">
      <div className="w-full max-w-sm rounded-xl border bg-card p-8 text-center shadow-sm">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/grid-icon.svg" alt="Grid Project logó" className="mx-auto h-20 w-auto" />
        <h1 className="mt-4 text-2xl font-semibold">Grid Project</h1>
        <p className="mt-1 text-sm text-muted-foreground">Lépj be a Discord fiókoddal. Első belépéskor egy rövid bemutatkozás után egy lead hagyja jóvá a hozzáférésedet.</p>
        {err && <p role="alert" className="mt-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/15 dark:text-red-300">{ERR[err] || ERR.auth}</p>}
        <button onClick={login} disabled={busy} aria-busy={busy} className="mt-6 inline-flex h-10 w-full items-center justify-center gap-2 rounded-md bg-[#5865F2] px-4 text-sm font-medium text-white hover:bg-[#4752c4] disabled:opacity-70">
          {busy && <Loader2 className="size-4 animate-spin" />}{busy ? "Átirányítás a Discordra…" : "Belépés Discorddal"}
        </button>
      </div>
    </main>
  );
}
