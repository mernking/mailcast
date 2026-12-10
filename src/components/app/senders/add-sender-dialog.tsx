"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Loader2, Eye, EyeOff, Plus, KeyRound, ShieldCheck, Server, Lock, Mail } from "lucide-react";
import { apiFetch } from "../use-api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface AddSenderDialogProps {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onSaved: () => void;
}

interface CreatedSender {
  id: string;
  email: string;
  fromName: string;
  verified: boolean;
  createdAt: string;
  warning?: string;
  isCustomSmtp?: boolean;
}

type SenderMode = "gmail" | "custom";

export function AddSenderDialog({ open, onOpenChange, onSaved }: AddSenderDialogProps) {
  const [email, setEmail] = useState("");
  const [fromName, setFromName] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [saving, setSaving] = useState(false);
  const [mode, setMode] = useState<SenderMode>("gmail");
  const [smtpHost, setSmtpHost] = useState("");
  const [smtpPort, setSmtpPort] = useState("587");
  const [smtpUser, setSmtpUser] = useState("");
  const [smtpSecure, setSmtpSecure] = useState(false);
  const [smtpUseAuth, setSmtpUseAuth] = useState(true);

  const reset = () => {
    setEmail("");
    setFromName("");
    setPassword("");
    setShowPassword(false);
    setMode("gmail");
    setSmtpHost("");
    setSmtpPort("587");
    setSmtpUser("");
    setSmtpSecure(false);
    setSmtpUseAuth(true);
  };

  const submit = async () => {
    if (!email.trim()) return toast.error("Email is required");
    if (!fromName.trim()) return toast.error("From name is required");
    if (mode === "gmail" && !password.trim()) return toast.error("App password is required");
    if (mode === "custom") {
      if (!smtpHost.trim()) return toast.error("SMTP host is required");
      const portNum = Number(smtpPort);
      if (!Number.isInteger(portNum) || portNum < 1 || portNum > 65535) return toast.error("Invalid SMTP port");
      if (smtpSecure && portNum !== 465) return toast.error("SSL/TLS requires port 465 — use 587 with STARTTLS instead");
      if (!smtpSecure && portNum === 465) return toast.error("Port 465 requires SSL/TLS");
      if (smtpUseAuth && !password.trim()) return toast.error("SMTP password is required when authentication is enabled");
      if (!smtpUseAuth && password.trim()) return toast.error("Clear the SMTP password or turn authentication on");
    }

    setSaving(true);
    try {
      const created = await apiFetch<CreatedSender>("/api/senders", {
        method: "POST",
        body: JSON.stringify({
          email: email.trim(),
          fromName: fromName.trim(),
          password: password.trim(),
          ...(mode === "custom" ? { mode: "custom" as const, smtpHost: smtpHost.trim(), smtpPort: Number(smtpPort), smtpUser: smtpUser.trim() || undefined, smtpSecure, smtpUseAuth } : { mode: "gmail" as const }),
        }),
      });
      if (created.warning) {
        toast.warning("Sender saved", { description: created.warning });
      } else {
        toast.success("Sender added and verified", {
          description: `${created.fromName} <${created.email}>`,
        });
      }
      reset();
      onOpenChange(false);
      onSaved();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to add sender");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Add sender</DialogTitle>
          <DialogDescription>
            Use Gmail with an app password, or bring your own SMTP server. We verify the connection before saving.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="sender-email">From address</Label>
            <Input
              id="sender-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              autoFocus
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="sender-name">From name</Label>
            <Input
              id="sender-name"
              value={fromName}
              onChange={(e) => setFromName(e.target.value)}
              placeholder="The Weekly Dispatch"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="sender-mode">Sending method</Label>
            <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Sending method">
              <button type="button" role="radio" aria-checked={mode === "gmail"} onClick={() => setMode("gmail")} className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-sm ${mode === "gmail" ? "border-foreground bg-foreground text-background" : "border-border text-muted-foreground hover:text-foreground"}`}>
                <Mail className="size-4" /> Gmail
              </button>
              <button type="button" role="radio" aria-checked={mode === "custom"} onClick={() => setMode("custom")} className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-sm ${mode === "custom" ? "border-foreground bg-foreground text-background" : "border-border text-muted-foreground hover:text-foreground"}`}>
                <Server className="size-4" /> Custom SMTP
              </button>
            </div>
            <p className="text-xs text-muted-foreground">Gmail uses smtp.gmail.com with an app password. Custom SMTP works with any provider or your own mail server.</p>
          </div>

          {mode === "custom" && (
            <div className="flex flex-col gap-3 rounded-xl border bg-muted/30 p-3">
              <div className="flex items-center gap-1.5 text-sm font-medium"><Server className="size-4" /> Custom SMTP server</div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="smtp-host">SMTP host</Label>
                <Input id="smtp-host" value={smtpHost} onChange={(e) => setSmtpHost(e.target.value)} placeholder="mail.example.com" autoFocus={false} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="smtp-port">Port</Label>
                  <Input id="smtp-port" inputMode="numeric" value={smtpPort} onChange={(e) => setSmtpPort(e.target.value)} placeholder="587" />
                  <p className="text-xs text-muted-foreground">587 STARTTLS · 465 SSL/TLS</p>
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="smtp-secure">Encryption</Label>
                  <select id="smtp-secure" value={smtpSecure ? "ssl" : "starttls"} onChange={(e) => setSmtpSecure(e.target.value === "ssl")} className="h-9 rounded-md border border-input bg-background px-2 text-sm">
                    <option value="starttls">STARTTLS</option>
                    <option value="ssl">SSL/TLS (implicit)</option>
                  </select>
                  <p className="text-xs text-muted-foreground">SSL/TLS uses port 465.</p>
                </div>
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="smtp-user">SMTP username (optional)</Label>
                <Input id="smtp-user" value={smtpUser} onChange={(e) => setSmtpUser(e.target.value)} placeholder="Defaults to your From address" />
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={smtpUseAuth} onChange={(e) => setSmtpUseAuth(e.target.checked)} className="size-4 accent-foreground" />
                <Lock className="size-4 text-muted-foreground" /> Authenticate with username &amp; password
              </label>
              {!smtpUseAuth && <p className="text-xs text-muted-foreground">Only for relays that accept mail without login (for example a mail server on your own network). Most providers require authentication.</p>}
            </div>
          )}

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="sender-password">{mode === "gmail" ? "App password" : "SMTP password"}</Label>
            <div className="relative">
              <Input
                id="sender-password"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="xxxx xxxx xxxx xxxx"
                className="pr-10 font-mono"
              />
              <button
                type="button"
                onClick={() => setShowPassword((s) => !s)}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>
            {mode === "gmail" ? (
              <p className="text-xs text-muted-foreground">16 characters, no spaces required.</p>
            ) : smtpUseAuth ? (
              <p className="text-xs text-muted-foreground">The password for your SMTP account.</p>
            ) : (
              <p className="text-xs text-muted-foreground">Authentication is off — no password will be sent.</p>
            )}
          </div>

          {mode === "gmail" && (
          <div className="rounded-xl bg-muted p-3 text-xs text-muted-foreground leading-relaxed flex flex-col gap-2">
            <div className="flex items-center gap-1.5 font-medium text-foreground">
              <KeyRound className="size-3.5" /> How to get an app password
            </div>
            <ol className="list-decimal pl-4 flex flex-col gap-1">
              <li>
                Open{" "}
                <a
                  href="https://myaccount.google.com/security"
                  target="_blank"
                  rel="noreferrer"
                  className="underline font-medium"
                >
                  myaccount.google.com
                </a>{" "}
                → Security.
              </li>
              <li>Enable 2-Step Verification if not already on.</li>
              <li>Open "App passwords" and pick "Other" → name it MailCast.</li>
              <li>Copy the 16-character password and paste it above.</li>
            </ol>
            <div className="flex items-center gap-1.5 pt-1 text-foreground">
              <ShieldCheck className="size-3.5" /> Encrypted at rest with AES-256-GCM. Never logged, never returned to the client.
            </div>
          </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={saving}>
            {saving ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Plus className="size-4" />
            )}
            Add sender
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
