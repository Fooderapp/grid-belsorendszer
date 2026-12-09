"use server";
import { createClient } from "@/lib/supabase/server";
import { sanitizeBrief } from "@/lib/sanitize";
import { figmaPreview } from "@/lib/figma";
import { getFile, trashFile, driveIdFromUrl, driveEnabled } from "@/lib/drive";
import type { TaskCategory } from "@/lib/types";

type Result = { ok: true; id?: string } | { ok: false; error: string };
const fail = (e: unknown): Result => ({ ok: false, error: e instanceof Error ? e.message : String((e as { message?: string })?.message || e) });

export async function saveTask(input: {
  id?: string;
  title: string;
  brief_html: string;
  category: TaskCategory;
  points: number;
  deadline: string | null;
  figma_url?: string | null;
}): Promise<Result> {
  try {
    const supabase = await createClient();
    const row = {
      title: input.title.trim().slice(0, 160),
      brief_html: sanitizeBrief(input.brief_html),
      category: input.category,
      points: Math.max(1, Math.round(input.points || 1)),
      deadline: input.deadline || null,
      figma_url: input.figma_url?.startsWith("https://") ? input.figma_url : null,
      updated_at: new Date().toISOString(),
    };
    if (!row.title) return { ok: false, error: "Adj címet a tasknak." };
    if (input.id) {
      const { error } = await supabase.from("tasks").update(row).eq("id", input.id);
      if (error) throw error;
      return { ok: true, id: input.id };
    }
    const { data: auth } = await supabase.auth.getUser();
    const { data, error } = await supabase.from("tasks").insert({ ...row, created_by: auth.user?.id }).select("id").single();
    if (error) throw error;
    if (row.figma_url) await addLinkAttachment(data.id, row.figma_url, "Figma");
    return { ok: true, id: data.id };
  } catch (e) {
    return fail(e);
  }
}

export async function addLinkAttachment(taskId: string, url: string, name?: string): Promise<Result> {
  try {
    if (!/^https:\/\//i.test(url)) return { ok: false, error: "Adj meg egy https:// kezdetű linket." };
    const supabase = await createClient();
    let label = name?.trim();
    let preview: string | null = null;
    const u = new URL(url);
    if (/figma\.com$/.test(u.hostname.replace(/^www\./, ""))) {
      label ||= "Figma";
      preview = await figmaPreview(url);
    } else if (/drive\.google\.com|docs\.google\.com/.test(u.hostname)) {
      label ||= "Google Drive fájl";
      // ha a fájl a stúdió Drive-ján van, a nevét is lekérjük
      const id = driveIdFromUrl(url);
      if (id && driveEnabled()) {
        try {
          const f = await getFile(id);
          label = f.name;
        } catch { /* nem elérhető a szolgáltatásfióknak – marad a link */ }
      }
    }
    const { error } = await supabase.from("attachments").insert({ task_id: taskId, kind: "link", name: (label || u.hostname).slice(0, 200), url: url.slice(0, 2000), preview_url: preview });
    if (error) throw error;
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

/** A böngésző feltöltötte a fájlt a Drive-ra; itt ellenőrizzük, hogy a task mappájába került-e, és felvesszük. */
export async function registerDriveFile(taskId: string, fileId: string): Promise<Result> {
  try {
    const supabase = await createClient();
    const { data: task } = await supabase.from("tasks").select("drive_folder_id").eq("id", taskId).single();
    const f = await getFile(fileId);
    if (!task?.drive_folder_id || !f.parents?.includes(task.drive_folder_id)) return { ok: false, error: "A fájl nem a task mappájában van." };
    const { error } = await supabase.from("attachments").insert({
      task_id: taskId, kind: "drive", name: f.name, mime: f.mimeType, size_bytes: f.size ? Number(f.size) : null, drive_file_id: f.id, url: f.webViewLink || null,
    });
    if (error) throw error;
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function removeAttachment(id: string, trashOnDrive: boolean): Promise<Result> {
  try {
    const supabase = await createClient();
    const { data: att, error } = await supabase.from("attachments").delete().eq("id", id).select("drive_file_id").single();
    if (error) throw error;
    if (trashOnDrive && att?.drive_file_id) await trashFile(att.drive_file_id).catch(() => {});
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}
