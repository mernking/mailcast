import dynamic from "next/dynamic";
import type { EmailBuilderClientProps } from "./email-builder-client";

export type EmailBuilderProps = EmailBuilderClientProps;

const EmailBuilderClient = dynamic<EmailBuilderClientProps>(
  () => import("./email-builder-client").then((mod) => mod.EmailBuilderClient),
  {
    ssr: false,
    loading: () => (
      <div className="flex items-center justify-center h-[680px] bg-muted/30 rounded-xl border">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto mb-2" />
          <p className="text-sm text-muted-foreground">Loading email design studio...</p>
        </div>
      </div>
    ),
  }
);

export function EmailBuilder(props: EmailBuilderProps) {
  return <EmailBuilderClient {...props} />;
}