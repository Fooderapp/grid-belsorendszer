"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/input";
import { CAT_PICK_STYLE } from "@/components/task-bits";
import { CATEGORY, type Profile, type TaskCategory } from "@/lib/types";
import { cn } from "@/lib/utils";

const STEPS = ["Üdv", "Adataid", "Szakterület", "Bemutatkozás", "Szabályok"];
const RULES = [
  "A taskokat az vállalja el, aki elsőként rákattint; a vállalt taskot határidőre leadom, vagy időben szólok.",
  "A pontokat a lead jóváhagyása után kapom meg, az időszak editor keretéből a pontok arányában részesedem.",
  "A projekt anyagait (brief, fájlok, build) bizalmasan kezelem, nem osztom meg a csapaton kívül.",
  "Az értesítéseket Discordon kapom, ezért a stúdió szerverén elérhető maradok.",
];

export function OnboardingForm({ me }: { me: Profile }) {
  const router = useRouter();
  const [step, setStep] = React.useState(0);
  const [f, setF] = React.useState({ display_name: me.display_name || "", full_name: me.full_name || "", skills: me.skills || [], bio: me.bio || "", portfolio: me.portfolio_url || "", accept: false });
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState<string | null>(null);

  const canNext = [true, f.display_name.trim().length >= 2 && f.full_name.trim().length >= 3, f.skills.length > 0, f.bio.trim().length >= 20 && (!f.portfolio || f.portfolio.startsWith("https://")), f.accept][step];
  const toggle = (k: string) => setF({ ...f, skills: f.skills.includes(k) ? f.skills.filter((x) => x !== k) : [...f.skills, k] });

  async function submit() {
    setBusy(true); setErr(null);
    const { error } = await supabaseBrowser().rpc("submit_onboarding", { p_display_name: f.display_name, p_full_name: f.full_name, p_skills: f.skills, p_bio: f.bio, p_portfolio: f.portfolio || null });
    setBusy(false);
    if (error) return setErr("Nem sikerült elküldeni: " + error.message);
    router.replace("/waiting");
  }

  return (
    <main className="grid min-h-screen place-items-center bg-muted/40 p-4">
      <div className="w-full max-w-xl rounded-xl border bg-card shadow-sm">
        <div className="flex items-center gap-3 border-b px-6 py-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/grid-icon.svg" alt="" className="h-9 w-auto" />
          <div className="font-semibold">Grid Project</div>
          <div className="ml-auto text-sm text-muted-foreground num">{step + 1} / {STEPS.length}</div>
        </div>
        <ol className="flex gap-1 px-6 pt-4" aria-label="Lépések">
          {STEPS.map((s, i) => <li key={s} className={cn("h-1.5 flex-1 rounded-full", i <= step ? "bg-blue-600" : "bg-muted")} aria-current={i === step ? "step" : undefined}><span className="sr-only">{s}</span></li>)}
        </ol>

        <div className="grid gap-4 px-6 py-6">
          {step === 0 && (
            <>
              <h1 className="text-2xl font-semibold">Szia, {me.display_name}! 👋</h1>
              <p className="text-muted-foreground">Mielőtt hozzáférsz a task poolhoz, mutatkozz be röviden. A végén egy lead jóváhagyja a hozzáférésedet, erről Discordon értesítünk.</p>
              <p className="text-sm text-muted-foreground">Kb. 2 perc. Az adataidat csak a stúdió leadjei és tagjai látják.</p>
            </>
          )}
          {step === 1 && (
            <>
              <h2 className="text-lg font-semibold">Hogy szólítsunk?</h2>
              <Label>Megjelenített név<Input value={f.display_name} onChange={(e) => setF({ ...f, display_name: e.target.value })} maxLength={60} placeholder="pl. Berci" autoFocus /><span className="text-xs font-normal text-muted-foreground">Ez látszik a taskoknál és a csapat listában.</span></Label>
              <Label>Teljes név<Input value={f.full_name} onChange={(e) => setF({ ...f, full_name: e.target.value })} maxLength={120} placeholder="pl. Nagy Bertalan" /><span className="text-xs font-normal text-muted-foreground">A kifizetési kimutatásokhoz kell, csak a leadek látják a listában.</span></Label>
            </>
          )}
          {step === 2 && (
            <>
              <h2 className="text-lg font-semibold">Miben dolgozol?</h2>
              <p className="text-sm text-muted-foreground">Többet is választhatsz.</p>
              <div className="grid grid-cols-3 gap-2">
                {(Object.keys(CATEGORY) as TaskCategory[]).map((k) => {
                  const S = CAT_PICK_STYLE[k], on = f.skills.includes(k);
                  return (
                    <button key={k} type="button" aria-pressed={on} onClick={() => toggle(k)} className={cn("relative flex flex-col items-center gap-2 rounded-lg border px-2 py-4 text-sm font-medium hover:bg-accent", on && "border-blue-500 bg-blue-50 dark:bg-blue-500/15")}>
                      {on && <Check className="absolute right-2 top-2 size-4 text-blue-600" />}
                      <span className={cn("flex size-10 items-center justify-center rounded-lg", S.cls)}><S.Icon className="size-5" /></span>{CATEGORY[k].label}
                    </button>
                  );
                })}
              </div>
            </>
          )}
          {step === 3 && (
            <>
              <h2 className="text-lg font-semibold">Mutatkozz be</h2>
              <Label>Pár mondat magadról<Textarea rows={5} maxLength={2000} value={f.bio} onChange={(e) => setF({ ...f, bio: e.target.value })} placeholder="Milyen projekteken dolgoztál, mit szeretsz csinálni, mennyi időd van heti szinten…" /><span className="text-xs font-normal text-muted-foreground num">{f.bio.trim().length} / min. 20 karakter</span></Label>
              <Label>Portfólió (opcionális)<Input type="url" value={f.portfolio} onChange={(e) => setF({ ...f, portfolio: e.target.value })} placeholder="https://artstation.com/…" /></Label>
            </>
          )}
          {step === 4 && (
            <>
              <h2 className="text-lg font-semibold">Csapatszabályok</h2>
              <ul className="grid gap-2 text-sm">{RULES.map((r) => <li key={r} className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-emerald-600" />{r}</li>)}</ul>
              <label className="flex items-center gap-3 rounded-md border px-3 py-3 text-sm font-medium">
                <input type="checkbox" className="size-4 accent-blue-600" checked={f.accept} onChange={(e) => setF({ ...f, accept: e.target.checked })} />Elolvastam és elfogadom
              </label>
              {err && <p role="alert" className="text-sm text-destructive">{err}</p>}
            </>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 border-t px-6 py-4">
          <Button variant="ghost" onClick={() => setStep(step - 1)} disabled={step === 0 || busy}>Vissza</Button>
          {step < STEPS.length - 1
            ? <Button variant="blue" onClick={() => setStep(step + 1)} disabled={!canNext}>Tovább</Button>
            : <Button variant="blue" onClick={submit} disabled={!canNext} loading={busy}>{busy ? "Küldés…" : "Jelentkezés elküldése"}</Button>}
        </div>
      </div>
    </main>
  );
}
