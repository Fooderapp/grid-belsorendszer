"use client";
import * as React from "react";
import { Form } from "@/components/ui/form";
import { useStore } from "./data-provider";
import { Dialog, DialogContent } from "./ui/dialog";
import { Button } from "./ui/button";
import { Input, Label } from "./ui/input";
import { RichEditor } from "./rich-editor";
import { CAT_PICK_STYLE } from "./task-bits";
import { useToast } from "./ui/toast";
import { saveTask } from "@/app/actions";
import { CATEGORY, type TaskCategory } from "@/lib/types";
import { cn } from "@/lib/utils";

export function TaskForm() {
  const { formTask, editTask, refresh, openTask } = useStore();
  const toast = useToast();
  const open = formTask !== undefined;
  const [cat, setCat] = React.useState<TaskCategory>("design");
  const [title, setTitle] = React.useState("");
  const [brief, setBrief] = React.useState("");
  const [points, setPoints] = React.useState("");
  const [deadline, setDeadline] = React.useState("");
  const [figma, setFigma] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const key = formTask?.id || (open ? "new" : "closed");

  React.useEffect(() => {
    if (!open) return;
    setCat(formTask?.category || "design");
    setTitle(formTask?.title || "");
    setBrief(formTask?.brief_html || "");
    setPoints(formTask ? String(formTask.points) : "");
    setDeadline(formTask?.deadline || "");
    setFigma(formTask?.figma_url || "");
  }, [open, formTask]);

  async function submit(e: React.FormEvent) {
    setBusy(true);
    const r = await saveTask({ id: formTask?.id, title, brief_html: brief, category: cat, points: Number(points), deadline: deadline || null, figma_url: figma || null });
    setBusy(false);
    if (!r.ok) return toast.error(r.error);
    toast.success(formTask ? "Task mentve." : "Kikerült a poolba. Csatolmányt a task panelén adhatsz hozzá.");
    editTask(undefined);
    refresh();
    if (!formTask && r.id) openTask(r.id);
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && editTask(undefined)}>
      <DialogContent title={formTask ? "Task szerkesztése" : "Új task"} description="A task a mentés után azonnal megjelenik a poolban és a Discordon." className="sm:max-w-2xl">
        <Form onSubmit={submit} className="grid gap-4" key={key}>
          <fieldset className="grid gap-2">
            <legend className="mb-2 text-sm font-medium">Típus</legend>
            <div className="grid grid-cols-3 gap-2">
              {(Object.keys(CATEGORY) as TaskCategory[]).map((k) => {
                const S = CAT_PICK_STYLE[k];
                return (
                  <label key={k} className={cn("flex cursor-pointer flex-col items-center gap-1.5 rounded-md border px-2 py-3 text-center text-xs font-medium hover:bg-accent", cat === k && "border-blue-500 bg-blue-50 dark:bg-blue-500/15")}>
                    <input type="radio" name="cat" value={k} checked={cat === k} onChange={() => setCat(k)} className="sr-only" />
                    <span className={cn("flex size-8 items-center justify-center rounded-lg", S.cls)}><S.Icon className="size-4" /></span>
                    {CATEGORY[k].label}
                  </label>
                );
              })}
            </div>
          </fieldset>
          <Label>Cím<Input value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={160} /></Label>
          <div className="grid gap-2 text-sm font-medium">Brief{open && <RichEditor key={key} value={brief} onChange={setBrief} />}</div>
          <div className="grid grid-cols-2 gap-3">
            <Label>Pont<Input type="number" min={1} max={100000} value={points} onChange={(e) => setPoints(e.target.value)} required /></Label>
            <Label>Határidő<Input type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} required /></Label>
          </div>
          <Label>Figma link (opcionális)<Input type="url" value={figma} onChange={(e) => setFigma(e.target.value)} placeholder="https://www.figma.com/design/…" /></Label>
          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="outline" onClick={() => editTask(undefined)}>Mégse</Button>
            <Button type="submit" variant="blue" loading={busy}>{busy ? "Mentés…" : formTask ? "Mentés" : "Kiírás a poolba"}</Button>
          </div>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
