"use client";
import { supabaseBrowser } from "@/lib/supabase/client";
import type { Task } from "@/lib/types";
import { useStore } from "./data-provider";
import { useConfirm, useToast } from "./ui/toast";

const MSG: Record<string, string> = {
  already_taken: "Valaki megelőzött, ez a task már foglalt.",
  no_period: "Előbb indíts egy időszakot az Időszakok oldalon.",
  not_allowed: "Ehhez nincs jogosultságod, vagy a task állapota közben megváltozott.",
  bad_assignee: "Csak jóváhagyott editornak lehet taskot kiosztani.",
};

export function useTaskActions() {
  const sb = supabaseBrowser();
  const toast = useToast();
  const confirm = useConfirm();
  const { previewAs, refresh, openTask } = useStore();

  async function run(fn: () => PromiseLike<{ error: { message: string } | null }>, ok: string) {
    if (previewAs) { toast.info("Editor előnézet: itt a gombok nem módosítanak semmit."); return; }
    const { error } = await fn();
    if (error) {
      const lim = error.message.match(/claim_limit:(\d+)/);
      const key = Object.keys(MSG).find((k) => error.message.includes(k));
      toast.error(lim ? `Egyszerre legfeljebb ${lim[1]} taskod lehet folyamatban. Adj be egyet, mielőtt újat vállalsz.` : key ? MSG[key] : "Nem sikerült: " + error.message);
    } else toast.success(ok);
    refresh();
  }

  return {
    assign: (t: Task, userId: string, name: string) => run(() => sb.rpc("assign_task", { p_task: t.id, p_user: userId }), t.assignee ? `Átadva: ${name}. A Discord posztja átkerül hozzá.` : `Kiosztva: ${name}. A Discord posztja átkerül hozzá.`),
    claim: (t: Task) => run(() => sb.rpc("claim_task", { p_task: t.id }), "A tiéd! Megtalálod a Saját menüben."),
    submit: (t: Task) => run(() => sb.rpc("submit_task", { p_task: t.id }), "Elküldve ellenőrzésre."),
    approve: (t: Task) => run(() => sb.rpc("approve_task", { p_task: t.id }), "Jóváhagyva, a pontok jóváíródtak."),
    rework: async (t: Task) => {
      if (previewAs) return toast.info("Editor előnézet: itt a gombok nem módosítanak semmit.");
      const note = window.prompt?.("Mit kell javítani? (megkapja Discordon)");
      if (note === null) { toast.info("Mégse: a task nem került vissza."); return; }
      return run(() => sb.rpc("rework_task", { p_task: t.id, p_note: note || "" }), "Visszaküldve javításra.");
    },
    release: async (t: Task) => {
      if (!previewAs && !(await confirm("A task visszakerül a poolba, a jelenlegi gazdája elveszíti.", "Vissza a poolba"))) return;
      return run(() => sb.rpc("release_task", { p_task: t.id }), "Újra szabad a poolban.");
    },
    remove: async (t: Task) => {
      if (!previewAs && !(await confirm(`A(z) #${t.number} task véglegesen törlődik. Ez nem vonható vissza.`, "Törlés"))) return;
      openTask(null);
      return run(() => sb.from("tasks").delete().eq("id", t.id), "Törölve.");
    },
  };
}
