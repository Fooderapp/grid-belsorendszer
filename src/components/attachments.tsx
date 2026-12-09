"use client";
import * as React from "react";
import { Download, ExternalLink, File as FileIcon, Link2, Plus, Upload, X } from "lucide-react";
import { useStore } from "./data-provider";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { useConfirm, useToast } from "./ui/toast";
import { addLinkAttachment, registerDriveFile, removeAttachment } from "@/app/actions";
import { cn, fmtSize } from "@/lib/utils";
import type { Attachment } from "@/lib/types";

/** Feltöltés: munkamenet kérése a szervertől, majd a fájl közvetlenül a böngészőből megy a Drive-ra (bármekkora fájl). */
async function uploadToDrive(taskId: string, file: File, onProgress: (p: number) => void) {
  const r = await fetch("/api/drive/upload-session", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ taskId, name: file.name, mime: file.type || "application/octet-stream", size: file.size }),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error || "Nem sikerült a feltöltést elindítani.");
  const fileId: string = await new Promise((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open("PUT", j.uploadUrl);
    x.setRequestHeader("Content-Type", file.type || "application/octet-stream");
    x.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    x.onload = () => (x.status >= 200 && x.status < 300 ? resolve(JSON.parse(x.responseText).id) : reject(new Error(`Drive ${x.status}`)));
    x.onerror = () => reject(new Error("Hálózati hiba a feltöltés közben."));
    x.send(file);
  });
  const res = await registerDriveFile(taskId, fileId);
  if (!res.ok) throw new Error(res.error);
}

export function AttachmentList({ taskId }: { taskId: string }) {
  const { attachments, leadUI, refresh } = useStore();
  const toast = useToast();
  const confirm = useConfirm();
  const list = attachments.filter((a) => a.task_id === taskId);
  const [uploads, setUploads] = React.useState<{ name: string; p: number }[]>([]);
  const [drag, setDrag] = React.useState(false);
  const [link, setLink] = React.useState("");

  async function handleFiles(files: File[]) {
    for (const f of files) {
      setUploads((u) => [...u, { name: f.name, p: 0 }]);
      try {
        await uploadToDrive(taskId, f, (p) => setUploads((u) => u.map((x) => (x.name === f.name ? { ...x, p } : x))));
        toast.success(`Feltöltve: ${f.name}`);
      } catch (e) {
        toast.error(`${f.name}: ${(e as Error).message}`);
      } finally {
        setUploads((u) => u.filter((x) => x.name !== f.name));
        refresh();
      }
    }
  }
  async function addLink() {
    const r = await addLinkAttachment(taskId, link.trim());
    if (r.ok) { setLink(""); toast.success("Link csatolva."); refresh(); } else toast.error(r.error);
  }
  async function remove(a: Attachment) {
    if (!(await confirm(`„${a.name}” lekerül a taskról${a.kind === "drive" ? " és a Drive kukájába kerül" : ""}.`, "Eltávolítás"))) return;
    const r = await removeAttachment(a.id, a.kind === "drive");
    if (!r.ok) toast.error(r.error); else toast.success(`„${a.name}” eltávolítva.`);
    refresh();
  }

  return (
    <div className="grid gap-2">
      {list.length === 0 && uploads.length === 0 && <p className="text-sm text-muted-foreground">Nincs csatolmány.</p>}
      {list.map((a) => (
        <div key={a.id} className="flex items-center gap-3 rounded-lg border px-3 py-2">
          {a.preview_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={a.preview_url} alt="" className="size-10 rounded-md border object-cover" />
          ) : (
            <span className={cn("flex size-10 items-center justify-center rounded-md", a.kind === "link" ? "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300" : "bg-muted text-muted-foreground")}>
              {a.kind === "link" ? <Link2 className="size-4" /> : <FileIcon className="size-4" />}
            </span>
          )}
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-medium">{a.name}</div>
            <div className="text-xs text-muted-foreground">{a.kind === "drive" ? `Drive · ${fmtSize(a.size_bytes)}` : a.url?.includes("figma.com") ? "Figma" : "Link"}</div>
          </div>
          {a.kind === "drive" ? (
            <Button asChild variant="blue" size="sm"><a href={`/api/drive/download/${a.id}`}><Download />Letöltés</a></Button>
          ) : a.url ? (
            <Button asChild variant="outline" size="sm"><a href={a.url} target="_blank" rel="noopener noreferrer"><ExternalLink />Megnyitás</a></Button>
          ) : null}
          {leadUI && <Button variant="ghost" size="icon" aria-label="Eltávolítás" onClick={() => remove(a)}><X /></Button>}
        </div>
      ))}
      {uploads.map((u) => (
        <div key={u.name} className="rounded-lg border px-3 py-2 text-sm">
          <div className="flex justify-between"><span className="truncate">{u.name}</span><span className="num text-muted-foreground">{Math.round(u.p * 100)}%</span></div>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full bg-blue-600 transition-[width]" style={{ width: `${u.p * 100}%` }} /></div>
        </div>
      ))}
      {leadUI && (
        <div className="mt-2 grid gap-2">
          <label
            onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => { e.preventDefault(); setDrag(false); handleFiles([...e.dataTransfer.files]); }}
            className={cn("flex cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed px-4 py-5 text-center text-sm text-muted-foreground hover:bg-muted/50", drag && "border-blue-400 bg-blue-50 dark:bg-blue-500/10")}
          >
            <Upload className="size-5" />
            <span><b className="text-foreground">Húzd ide a fájlokat</b> vagy kattints a tallózáshoz</span>
            <span className="text-xs">Bármilyen típus és méret · a task Drive mappájába kerül</span>
            <input type="file" multiple className="sr-only" onChange={(e) => { const f = [...(e.target.files || [])]; e.target.value = ""; handleFiles(f); }} />
          </label>
          <div className="flex gap-2">
            <Input value={link} onChange={(e) => setLink(e.target.value)} placeholder="Drive, Figma vagy egyéb link (https://…)" />
            <Button type="button" variant="outline" onClick={addLink} disabled={!link.trim()}><Plus />Link</Button>
          </div>
        </div>
      )}
    </div>
  );
}
