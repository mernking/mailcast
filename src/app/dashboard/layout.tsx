import { DashboardShell } from "@/components/app/dashboard-shell";
import { ClientAuthGate } from "@/components/app/client-auth-gate";
import { getSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getSessionUser();
  if (!user) {
    return <ClientAuthGate>{children}</ClientAuthGate>;
  }

  return <DashboardShell>{children}</DashboardShell>;
}
