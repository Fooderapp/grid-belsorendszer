import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { OnboardingForm } from "./form";
import type { Profile } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function Onboarding() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/login");
  const { data: me } = await supabase.from("profiles").select("*").eq("id", auth.user.id).single<Profile>();
  if (!me) redirect("/login");
  if (me.status === "approved") redirect("/");
  if (me.status !== "onboarding") redirect("/waiting");
  return <OnboardingForm me={me} />;
}
