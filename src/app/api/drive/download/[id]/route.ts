import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { downloadStream } from "@/lib/drive";

export const maxDuration = 60;

/** Egy kattintásos letöltés: jogosultság-ellenőrzés után a fájlt az app továbbítja a Drive-ról. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { data: att } = await supabase.from("attachments").select("name,mime,drive_file_id,size_bytes").eq("id", id).maybeSingle(); // RLS
  if (!att?.drive_file_id) return NextResponse.json({ error: "not found" }, { status: 404 });
  const res = await downloadStream(att.drive_file_id);
  const headers = new Headers({
    "Content-Type": att.mime || "application/octet-stream",
    "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(att.name)}`,
    "Cache-Control": "private, no-store",
  });
  const len = res.headers.get("content-length");
  if (len) headers.set("Content-Length", len);
  return new Response(res.body, { headers });
}
