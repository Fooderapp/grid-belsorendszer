import { NextResponse } from "next/server";
import { verifyKey } from "discord-interactions";
import { supabaseAdmin } from "@/lib/supabase/admin";
import type { Profile, Task } from "@/lib/types";

const APP = process.env.NEXT_PUBLIC_APP_URL || "";
const reply = (content: string, embeds?: object[]) => NextResponse.json({ type: 4, data: { content, embeds, flags: 64 } });
const huf = (n: number) => new Intl.NumberFormat("hu-HU", { style: "currency", currency: "HUF", maximumFractionDigits: 0 }).format(n);

export async function POST(req: Request) {
  const raw = await req.text();
  const ok = await verifyKey(raw, req.headers.get("x-signature-ed25519") || "", req.headers.get("x-signature-timestamp") || "", process.env.DISCORD_PUBLIC_KEY || "");
  if (!ok) return new NextResponse("bad signature", { status: 401 });
  const body = JSON.parse(raw);
  if (body.type === 1) return NextResponse.json({ type: 1 }); // PING

  const db = supabaseAdmin();
  const discordId: string | undefined = body.member?.user?.id || body.user?.id;
  const { data: me } = await db.from("profiles").select("*").eq("discord_id", discordId || "-").maybeSingle<Profile>();
  if (!me) return reply(`Még nem léptél be az appba Discorddal: ${APP}`);
  if (me.status !== "approved") return reply("A hozzáférésed még jóváhagyásra vár.");

  // Gombok
  if (body.type === 3) {
    const [action, taskId] = String(body.data.custom_id).split(":");
    if (action === "claim") {
      if (me.role === "lead") return reply("Leadként nem vállalhatsz taskot.");
      const { data, error } = await db.from("tasks").update({ status: "assigned", assignee: me.id, claimed_at: new Date().toISOString() })
        .eq("id", taskId).eq("status", "open").is("assignee", null).select("number,title").maybeSingle();
      const lim = error?.message.match(/claim_limit:(\d+)/);
      if (lim) return reply(`Egyszerre legfeljebb ${lim[1]} taskod lehet folyamatban. Adj be egyet, mielőtt újat vállalsz.`);
      return reply(data ? `✅ A tiéd: **#${data.number} ${data.title}**` : "Valaki megelőzött, ez a task már foglalt.");
    }
    if (action === "submit") {
      const { data } = await db.from("tasks").update({ status: "review", submitted_at: new Date().toISOString() })
        .eq("id", taskId).eq("status", "assigned").eq("assignee", me.id).select("number,title").maybeSingle();
      return reply(data ? `🔍 Beadva ellenőrzésre: **#${data.number} ${data.title}**` : "Ezt csak a task gazdája adhatja be, amíg folyamatban van.");
    }
    if (action === "approve" || action === "rework") {
      if (me.role !== "lead") return reply("Ezt csak lead teheti meg.");
      if (action === "approve") {
        const { data: s } = await db.from("app_settings").select("current_period_id").eq("id", 1).single();
        if (!s?.current_period_id) return reply("Előbb indíts egy időszakot az appban.");
        const { data } = await db.from("tasks").update({ status: "done", done_at: new Date().toISOString(), period_id: s.current_period_id })
          .eq("id", taskId).eq("status", "review").select("number,title,points").maybeSingle();
        return reply(data ? `✅ Jóváhagyva: **#${data.number} ${data.title}** (+${data.points} pont)` : "Ez a task már nem vár ellenőrzésre.");
      }
      const { data } = await db.from("tasks").update({ status: "assigned" }).eq("id", taskId).eq("status", "review").select("id,number,title").maybeSingle();
      if (data) await db.from("outbox").insert({ type: "task.rework", payload: { task_id: data.id, note: "", actor: me.id } });
      return reply(data ? `↩️ Visszaküldve javításra: **#${data.number} ${data.title}**` : "Ez a task már nem vár ellenőrzésre.");
    }
    if (action === "approve_member" || action === "reject_member") {
      if (me.role !== "lead") return reply("Ezt csak lead teheti meg.");
      const approve = action === "approve_member";
      const { data } = await db.from("profiles")
        .update(approve ? { status: "approved", role: "editor", approved_by: me.id, approved_at: new Date().toISOString(), reject_reason: null } : { status: "rejected", approved_by: me.id, approved_at: new Date().toISOString() })
        .eq("id", taskId).in("status", ["pending", "rejected"]).select("id,display_name").maybeSingle();
      if (!data) return reply("Ez a jelentkezés már el lett bírálva.");
      await db.from("outbox").insert({ type: approve ? "member.approved" : "member.rejected", payload: { user_id: data.id, actor: me.id } });
      return reply(approve ? `✅ ${data.display_name} jóváhagyva editorként.` : `⛔ ${data.display_name} elutasítva.`);
    }
    return reply("Ismeretlen művelet.");
  }

  // Perjeles parancsok
  if (body.type === 2) {
    const name = body.data.name as string;
    if (name === "pool") {
      const { data } = await db.from("tasks").select("id,number,title,points,deadline").eq("status", "open").order("deadline", { nullsFirst: false }).limit(15);
      const list = (data || []).map((t) => `**#${t.number}** ${t.title} · ${t.points} p · ${t.deadline || "—"}`).join("\n");
      return reply(list ? `**Szabad taskok**\n${list}\n${APP}/pool` : "Most nincs szabad task a poolban.");
    }
    if (name === "sajat") {
      const { data } = await db.from("tasks").select("number,title,status,deadline").eq("assignee", me.id).neq("status", "done").order("deadline");
      const lbl: Record<string, string> = { assigned: "folyamatban", review: "ellenőrzésre vár" };
      const list = (data || []).map((t) => `**#${t.number}** ${t.title} · ${lbl[t.status] || t.status} · ${t.deadline || "—"}`).join("\n");
      return reply(list || "Nincs nálad task.");
    }
    if (name === "pontjaim") {
      const { data: s } = await db.from("app_settings").select("current_period_id").eq("id", 1).single();
      if (!s?.current_period_id) return reply("Nincs aktív időszak.");
      const [{ data: pts }, { data: pool }, { data: period }] = await Promise.all([
        db.rpc("period_points", { p_period: s.current_period_id }),
        db.rpc("editor_pool", { p_period: s.current_period_id }),
        db.from("periods").select("name").eq("id", s.current_period_id).single(),
      ]);
      const rows = (pts || []) as { user_id: string; points: number }[];
      const total = rows.reduce((a, r) => a + Number(r.points), 0);
      const mine = Number(rows.find((r) => r.user_id === me.id)?.points || 0);
      const amount = total ? (Number(pool || 0) * mine) / total : 0;
      return reply(`**${period?.name}** · Saját pontjaid: **${mine}** (${total ? ((mine / total) * 100).toFixed(1) : 0}%) · Várható kifizetés: **${huf(amount)}**`);
    }
  }
  return reply("Ismeretlen parancs.");
}

export type { Task };
