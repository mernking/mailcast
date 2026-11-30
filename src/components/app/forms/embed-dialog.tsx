"use client";

import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Copy, Check, Code2, FileCode2, Braces, Loader2 } from "lucide-react";
import { useFetch } from "../use-api";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { buildFormHtmlSnippet, buildFormJsSnippet } from "@/lib/form-builder";
import { FormPreview } from "./form-preview";
import type { FormFull } from "./types";

interface EmbedDialogProps {
  formId: string | null;
  open: boolean;
  onOpenChange: (o: boolean) => void;
}

export function EmbedDialog({ formId, open, onOpenChange }: EmbedDialogProps) {
  const url = formId ? `/api/forms/${formId}` : null;
  const { data: form, loading } = useFetch<FormFull>(url);
  const [copied, setCopied] = useState<string | null>(null);

  const origin =
    typeof window !== "undefined" ? window.location.origin : "";
  const submitUrl =
    form && origin ? `${origin}/api/forms/${form.id}/submit` : "";
  const schemaUrl =
    form && origin ? `${origin}/api/public/forms/${form.id}` : "";

  const htmlSnippet = useMemo(() => {
    if (!form || !submitUrl) return "";
    return buildFormHtmlSnippet(form, submitUrl);
  }, [form, submitUrl]);

  const jsSnippet = useMemo(() => {
    if (!form || !submitUrl) return "";
    return buildFormJsSnippet(form, submitUrl);
  }, [form, submitUrl]);

  const headlessSnippet = useMemo(() => {
    if (!form || !submitUrl || !schemaUrl) return "";
    const samplePayload: Record<string, unknown> = {};
    for (const field of form.fields) {
      if (field.type === "email") {
        samplePayload[field.name] = "alex@example.com";
      } else if (field.type === "name") {
        samplePayload[field.name] = "Alex Rivera";
      } else if (field.type === "telegram") {
        samplePayload[field.name] = "alexrivera";
      } else if (field.type === "checkbox") {
        samplePayload[field.name] = true;
      } else if (field.type === "select" && field.options?.length) {
        samplePayload[field.name] = field.options[0];
      } else {
        samplePayload[field.name] = field.placeholder || "Sample value";
      }
    }

    return `// 1. Optional: fetch dynamic field schema by Form ID
const schemaRes = await fetch("${schemaUrl}");
const { form, submitUrl } = await schemaRes.json();
// form.fields contains [{ name, label, type, required, options }]

// 2. Submit field values using your own UI / platform styling
const res = await fetch("${submitUrl}", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "Accept": "application/json",
  },
  body: JSON.stringify(${JSON.stringify(samplePayload, null, 2)}),
});

const result = await res.json();
// { ok: true, id: "...", contactId: "...", message: "${form.successMessage}" }`;
  }, [form, submitUrl, schemaUrl]);

  const copy = async (which: string, text: string) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(which);
      toast.success("Copied to clipboard");
      setTimeout(() => setCopied(null), 1500);
    } catch {
      toast.error("Could not copy — select and copy manually.");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-3xl max-h-[90vh] overflow-hidden flex flex-col gap-0 p-0">
        <DialogHeader className="px-6 pt-6 pb-4 border-b">
          <DialogTitle className="font-serif text-xl flex items-center gap-2">
            <Code2 className="size-5" /> Embed &amp; Headless API
          </DialogTitle>
          <DialogDescription>
            Paste an embed snippet onto any page, or use the Headless API to
            fetch dynamic fields and submit with your own platform styling.
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto scroll-thin">
          {loading || !form ? (
            <div className="flex items-center justify-center py-20 text-muted-foreground">
              <Loader2 className="size-5 animate-spin" />
              <span className="ml-2 text-sm">Loading form…</span>
            </div>
          ) : (
            <div className="p-6 flex flex-col gap-5">
              {/* Preview */}
              <div className="flex flex-col gap-2">
                <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Preview
                </span>
                <div
                  className="rounded-xl border p-6 flex justify-center"
                  style={{
                    backgroundColor:
                      form.design?.canvasBg || "var(--muted)",
                  }}
                >
                  <FormPreview
                    fields={form.fields}
                    buttonText={form.buttonText}
                    accentColor={form.accentColor}
                    backgroundColor={form.backgroundColor}
                    textColor={form.textColor}
                    design={form.design}
                    successMessage={form.successMessage}
                  />
                </div>
              </div>

              {/* Endpoint references */}
              <div className="grid gap-1.5 rounded-lg bg-muted px-3 py-2.5 text-xs text-muted-foreground font-mono break-all">
                <div>GET  {schemaUrl || "(loading…)"}</div>
                <div>POST {submitUrl || "(loading…)"}</div>
              </div>

              <Tabs defaultValue="js" className="gap-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <TabsList>
                    <TabsTrigger value="js">
                      <Code2 className="size-3.5" /> JavaScript embed
                    </TabsTrigger>
                    <TabsTrigger value="html">
                      <FileCode2 className="size-3.5" /> HTML form
                    </TabsTrigger>
                    <TabsTrigger value="headless">
                      <Braces className="size-3.5" /> Headless API
                    </TabsTrigger>
                  </TabsList>
                </div>

                <TabsContent value="js" className="flex flex-col gap-2">
                  <p className="text-xs text-muted-foreground">
                    A self-contained script that builds your styled form,
                    submits via fetch, and shows your success message inline (or
                    redirects if configured).
                  </p>
                  <CodeBlock
                    code={jsSnippet}
                    onCopy={() => copy("js", jsSnippet)}
                    copied={copied === "js"}
                  />
                </TabsContent>

                <TabsContent value="html" className="flex flex-col gap-2">
                  <p className="text-xs text-muted-foreground">
                    A plain HTML form. Works without JavaScript — renders a
                    styled confirmation page (or redirects) on submit.
                  </p>
                  <CodeBlock
                    code={htmlSnippet}
                    onCopy={() => copy("html", htmlSnippet)}
                    copied={copied === "html"}
                  />
                </TabsContent>

                <TabsContent value="headless" className="flex flex-col gap-2">
                  <p className="text-xs text-muted-foreground">
                    Build forms using your own site&apos;s design system. Fetch
                    this form&apos;s dynamic fields by ID (<code className="font-mono text-foreground">{form.id}</code>)
                    and POST values as flat JSON or inside <code className="font-mono text-foreground">{`{ fields: ... }`}</code>.
                  </p>
                  <CodeBlock
                    code={headlessSnippet}
                    onCopy={() => copy("headless", headlessSnippet)}
                    copied={copied === "headless"}
                  />
                </TabsContent>
              </Tabs>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function CodeBlock({
  code,
  onCopy,
  copied,
}: {
  code: string;
  onCopy: () => void;
  copied: boolean;
}) {
  return (
    <div className="relative">
      <pre className="bg-muted rounded-lg p-4 overflow-x-auto scroll-thin text-xs leading-relaxed font-mono text-foreground max-h-80 overflow-y-auto">
        <code>{code}</code>
      </pre>
      <Button
        variant="secondary"
        size="sm"
        className="absolute top-2 right-2 rounded-full"
        onClick={onCopy}
        type="button"
      >
        {copied ? (
          <>
            <Check className="size-3.5" /> Copied
          </>
        ) : (
          <>
            <Copy className="size-3.5" /> Copy
          </>
        )}
      </Button>
    </div>
  );
}
