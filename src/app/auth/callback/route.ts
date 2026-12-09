import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { syncDiscordRole } from "@/lib/discord";

/**
 * Discord belépés visszatérési pontja.
 * Ha DISCORD_REQUIRE_GUILD=true, csak a stúdió Discord szerverének tagjai léphetnek be
 * (a Discordtól kapott tokennel ellenőrizzük a szervertagságot).
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  if (!code) return NextResponse.redirect(new URL("/login", url.origin));
  const supabase = await createClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error || !data.user) return NextResponse.redirect(new URL("/login?error=auth", url.origin));
  const user = data.user;

  if (process.env.DISCORD_REQUIRE_GUILD === "true" && process.env.DISCORD_GUILD_ID) {
    const token = data.session?.provider_token;
    let member = false;
    if (token) {
      const r = await fetch("https://discord.com/api/v10/users/@me/guilds", { headers: { Authorization: `Bearer ${token}` } });
      if (r.ok) member = ((await r.json()) as { id: string }[]).some((g) => g.id === process.env.DISCORD_GUILD_ID);
    }
    if (!member) {
      await supabase.auth.signOut();
      return NextResponse.redirect(new URL("/login?error=guild", url.origin));
    }
  }

  // Discord ID, avatar, e-mail frissítése minden belépéskor + szerep szinkron
  const meta = user.user_metadata || {};
  const admin = supabaseAdmin();
  await admin.from("profiles").update({ discord_id: meta.provider_id || meta.sub || null, avatar_url: meta.avatar_url || null, email: user.email }).eq("id", user.id);
  const { data: p } = await admin.from("profiles").select("role,status,discord_id").eq("id", user.id).single();
  if (p?.status === "approved" && p.discord_id) await syncDiscordRole(p.discord_id, p.role).catch(() => {});
  const dest = p?.status === "onboarding" ? "/onboarding" : p?.status === "approved" ? "/" : "/waiting";
  return NextResponse.redirect(new URL(dest, url.origin));
}
