"use client";
import * as React from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { Loader2 } from "lucide-react";
import { GridLogo, Label } from "@/components/ui/brand";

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
      <div className="hud w-full max-w-sm rounded-sm border bg-card/90 px-8 pb-9 pt-10 text-center backdrop-blur-[2px]">
        <GridLogo className="mx-auto h-24 w-60" />
        <h1 className="mt-4"><Label className="text-2xl">Belső portál</Label></h1>
        <p className="mt-4 text-sm italic text-muted-foreground">Lépj be a Discord fiókoddal. Első belépéskor egy rövid bemutatkozás után egy lead hagyja jóvá a hozzáférésedet.</p>
        {err && <p role="alert" className="mt-4 rounded-sm border border-red-500/40 bg-red-500/15 px-3 py-2 text-sm text-red-200">{ERR[err] || ERR.auth}</p>}
        <button onClick={login} disabled={busy} aria-busy={busy} className="brush brush-cta-purple mt-8 inline-flex h-12 w-full items-center justify-center gap-2 px-4 font-display text-base text-white disabled:opacity-70">
          {busy && <Loader2 className="size-4 animate-spin" />}{busy ? "Átirányítás a Discordra…" : "Belépés Discorddal →"}
        </button>
      </div>
    </main>
  );
}

