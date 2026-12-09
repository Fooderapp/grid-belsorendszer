import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { DataProvider } from "@/components/data-provider";
import { AppShell } from "@/components/app-shell";
import { ConfirmProvider, Toaster } from "@/components/ui/toast";
import type { Profile } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/login");
  const { data: me } = await supabase.from("profiles").select("*").eq("id", auth.user.id).single<Profile>();
  if (!me) redirect("/login");
  if (me.status === "onboarding") redirect("/onboarding");
  if (me.status !== "approved") redirect("/waiting");
  return (
    <Toaster>
      <ConfirmProvider>
        <DataProvider me={me}>
          <AppShell>{children}</AppShell>
        </DataProvider>
      </ConfirmProvider>
    </Toaster>
  );
}
