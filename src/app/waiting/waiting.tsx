"use client";
import * as React from "react";
import { Clock, XCircle } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import type { Profile } from "@/lib/types";

export function Waiting({ me }: { me: Profile }) {
  const [p, setP] = React.useState(me);
  React.useEffect(() => {
    const sb = supabaseBrowser();
    const ch = sb.channel("me").on("postgres_changes", { event: "UPDATE", schema: "public", table: "profiles", filter: `id=eq.${me.id}` }, (e: { new: unknown }) => {
      const n = e.new as Profile;
      setP(n);
      if (n.status === "approved") location.href = "/";
    }).subscribe();
    return () => { sb.removeChannel(ch); };
  }, [me.id]);
  const rejected = p.status === "rejected";
  return (
    <main className="grid min-h-screen place-items-center bg-muted/40 p-4">
      <div className="w-full max-w-md rounded-xl border bg-card p-8 text-center shadow-sm">
        {rejected ? <XCircle className="mx-auto size-12 text-red-500" /> : <Clock className="mx-auto size-12 text-blue-600" />}
        <h1 className="mt-4 text-xl font-semibold">{rejected ? "A jelentkezésed nem lett jóváhagyva" : "Köszönjük, a jelentkezésed megérkezett!"}</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {rejected
            ? p.reject_reason || "Ha szerinted ez tévedés, írj egy leadnek Discordon."
            : "Egy lead hamarosan átnézi, és jóváhagyja a hozzáférésedet. Discordon értesítünk, és ez az oldal magától továbblép."}
        </p>
        <Button variant="outline" className="mt-6" onClick={async () => { await supabaseBrowser().auth.signOut(); location.href = "/login"; }}>Kijelentkezés</Button>
      </div>
    </main>
  );
}
