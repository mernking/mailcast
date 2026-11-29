import { AutomationsSection } from "@/components/app/automations/automations-section";

export default async function AutomationsPage({
  searchParams,
}: {
  searchParams: Promise<{ newFormId?: string }>;
}) {
  const sp = await searchParams;
  return <AutomationsSection initialFormId={sp.newFormId ?? null} />;
}
