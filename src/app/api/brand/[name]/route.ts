import { supabaseAdmin } from "@/lib/supabase/admin";

/** Brand elemek (ecsetsávok, logó) a Figma "TheGrid" fájlból, az adatbázisból kiszolgálva, hosszú gyorsítótárral. */
export async function GET(_req: Request, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  const { data } = await supabaseAdmin().from("brand_assets").select("mime,data").eq("name", name.replace(/\.\w+$/, "")).maybeSingle();
  if (!data) return new Response("not found", { status: 404 });
  return new Response(Buffer.from(data.data, "base64"), {
    headers: { "Content-Type": data.mime, "Cache-Control": "public, max-age=31536000, immutable" },
  });
}
