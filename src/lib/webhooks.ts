import "server-only";
import { createHmac } from "node:crypto";
import { supabaseAdmin } from "./supabase/admin";

/** Kimenő webhookok (pl. n8n): JSON + X-Grid-Signature (HMAC-SHA256 a nyers törzsre). */
export async function deliverWebhooks(event: string, payload: object) {
  const { data: hooks } = await supabaseAdmin().from("webhooks").select("*").eq("active", true);
  await Promise.all(
    (hooks || [])
      .filter((h) => !h.events?.length || h.events.includes(event))
      .map(async (h) => {
        const body = JSON.stringify({ event, at: new Date().toISOString(), data: payload });
        const sig = createHmac("sha256", h.secret).update(body).digest("hex");
        await fetch(h.url, { method: "POST", headers: { "Content-Type": "application/json", "X-Grid-Event": event, "X-Grid-Signature": sig }, body }).catch(() => {});
      }),
  );
}
