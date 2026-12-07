import { DashboardShell } from "@/components/app/dashboard-shell";
import { ClientAuthGate } from "@/components/app/client-auth-gate";
import { getSessionUser } from "@/lib/auth";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  let user;
  try {
    user = await getSessionUser();
  } catch {
    redirect("/login");
  }
  if (!user) {
    return <ClientAuthGate>{children}</ClientAuthGate>;
  }

  return <DashboardShell>{children}</DashboardShell>;
}
