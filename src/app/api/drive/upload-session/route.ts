import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { createFolder, createUploadSession, driveEnabled } from "@/lib/drive";

/** Lead kér egy feltöltési munkamenetet; a fájl a böngészőből közvetlenül a Drive-ra megy. */
export async function POST(req: Request) {
  if (!driveEnabled()) return NextResponse.json({ error: "A Drive nincs beállítva." }, { status: 400 });
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { data: lead } = await supabase.rpc("is_lead");
  if (!lead) return NextResponse.json({ error: "Csak lead tölthet fel." }, { status: 403 });

  const { taskId, name, mime, size } = (await req.json()) as { taskId: string; name: string; mime: string; size: number };
  const admin = supabaseAdmin();
  const { data: task } = await admin.from("tasks").select("id,number,title,drive_folder_id").eq("id", taskId).single();
  if (!task) return NextResponse.json({ error: "Nincs ilyen task." }, { status: 404 });
  let folder = task.drive_folder_id as string | null;
  if (!folder) {
    folder = await createFolder(`#${task.number} ${task.title}`.slice(0, 120));
    await admin.from("tasks").update({ drive_folder_id: folder }).eq("id", task.id);
  }
  const origin = req.headers.get("origin") || process.env.NEXT_PUBLIC_APP_URL || "";
  const uploadUrl = await createUploadSession(folder, String(name).slice(0, 250), mime, Number(size) || 0, origin);
  return NextResponse.json({ uploadUrl, folderId: folder });
}
