/**
 * MailCast Visual Form Studio schema, curated color themes,
 * standard form templates, and standalone HTML/JS embed compilers.
 */

import { getFontStack, type FontFamily } from "./email-font.ts";

export type FieldType =
  | "email"
  | "name"
  | "text"
  | "textarea"
  | "phone"
  | "telegram"
  | "select"
  | "checkbox";

export const FIELD_TYPE_LABELS: Record<FieldType, string> = {
  email: "Email",
  name: "Full Name",
  text: "Short Text",
  textarea: "Long Text",
  phone: "Phone",
  telegram: "Telegram @",
  select: "Dropdown",
  checkbox: "Checkbox",
};

export interface FormField {
  id?: string;
  name: string;
  label: string;
  type: FieldType;
  required: boolean;
  placeholder?: string;
  helpText?: string;
  options?: string[];
  width?: "full" | "half";
}

export type FormLayout = "card" | "banner" | "split" | "minimal";
export type FormShadow = "none" | "soft" | "elevated";
export type FormInputStyle = "outlined" | "filled" | "underline";
export type FormButtonAlign = "left" | "center" | "right" | "full";
export type FormHeaderAlign = "left" | "center";

export interface FormDesign {
  version: 1;
  layout: FormLayout;
  canvasBg: string;
  cardBg: string;
  borderColor: string;
  borderWidth: number;
  borderRadius: number;
  shadow: FormShadow;
  containerWidth: number;
  padding: number;
  fontFamily: FontFamily;
  headingFont: FontFamily;
  headingSize: number;
  baseFontSize: number;
  headingColor: string;
  textColor: string;
  mutedColor: string;
  inputBg: string;
  inputBorderColor: string;
  inputRadius: number;
  inputStyle: FormInputStyle;
  accentColor: string;
  buttonTextColor: string;
  buttonRadius: number;
  buttonAlign: FormButtonAlign;
  logoUrl: string;
  logoHeight: number;
  logoAlign: "left" | "center" | "right";
  heroImageUrl: string;
  heroImageAlt: string;
  heroHeight: number;
  heroTint: string;
  showHeader: boolean;
  kicker: string;
  headline: string;
  subtitle: string;
  headerAlign: FormHeaderAlign;
  showDivider: boolean;
  footerText: string;
}

export interface FormThemePreset {
  id: string;
  name: string;
  description: string;
  palette: Pick<
    FormDesign,
    | "canvasBg"
    | "cardBg"
    | "borderColor"
    | "borderWidth"
    | "borderRadius"
    | "fontFamily"
    | "headingFont"
    | "headingColor"
    | "textColor"
    | "mutedColor"
    | "inputBg"
    | "inputBorderColor"
    | "inputRadius"
    | "accentColor"
    | "buttonTextColor"
    | "buttonRadius"
    | "heroTint"
  >;
}

export const DEFAULT_FORM_DESIGN: FormDesign = {
  version: 1,
  layout: "card",
  canvasBg: "#f6f3ec",
  cardBg: "#ffffff",
  borderColor: "#e6e1d6",
  borderWidth: 1,
  borderRadius: 16,
  shadow: "soft",
  containerWidth: 460,
  padding: 28,
  fontFamily: "helvetica",
  headingFont: "georgia",
  headingSize: 24,
  baseFontSize: 14,
  headingColor: "#141413",
  textColor: "#1f1e1c",
  mutedColor: "#6e6a63",
  inputBg: "#ffffff",
  inputBorderColor: "#d6d0c4",
  inputRadius: 10,
  inputStyle: "outlined",
  accentColor: "#18181b",
  buttonTextColor: "#ffffff",
  buttonRadius: 10,
  buttonAlign: "full",
  logoUrl: "",
  logoHeight: 36,
  logoAlign: "left",
  heroImageUrl: "",
  heroImageAlt: "Form cover visual",
  heroHeight: 168,
  heroTint: "#ede7da",
  showHeader: true,
  kicker: "",
  headline: "Subscribe for updates",
  subtitle: "Short, thoughtful notes sent straight to your inbox.",
  headerAlign: "left",
  showDivider: false,
  footerText: "No spam. Unsubscribe in one click.",
};

export const FORM_THEME_PRESETS: FormThemePreset[] = [
  {
    id: "warm-editorial",
    name: "Warm Editorial",
    description: "Warm cream canvas with serif titles & crisp ink CTA",
    palette: {
      canvasBg: "#f6f3ec",
      cardBg: "#ffffff",
      borderColor: "#e6e1d6",
      borderWidth: 1,
      borderRadius: 16,
      fontFamily: "helvetica",
      headingFont: "georgia",
      headingColor: "#141413",
      textColor: "#262522",
      mutedColor: "#6e6a63",
      inputBg: "#ffffff",
      inputBorderColor: "#d6d0c4",
      inputRadius: 10,
      accentColor: "#18181b",
      buttonTextColor: "#ffffff",
      buttonRadius: 10,
      heroTint: "#ede7da",
    },
  },
  {
    id: "mocha-clay",
    name: "Mocha & Clay",
    description: "Oatmeal parchment with warm terracotta button",
    palette: {
      canvasBg: "#f7f3ee",
      cardBg: "#ffffff",
      borderColor: "#e7ddd2",
      borderWidth: 1,
      borderRadius: 16,
      fontFamily: "helvetica",
      headingFont: "georgia",
      headingColor: "#2d2522",
      textColor: "#4a3f3a",
      mutedColor: "#82736c",
      inputBg: "#fcfaf7",
      inputBorderColor: "#dfd3c6",
      inputRadius: 10,
      accentColor: "#c86d51",
      buttonTextColor: "#ffffff",
      buttonRadius: 10,
      heroTint: "#f1e4d8",
    },
  },
  {
    id: "forest-minimal",
    name: "Forest Minimal",
    description: "Calm mineral sage paired with deep pine green",
    palette: {
      canvasBg: "#eef2ee",
      cardBg: "#ffffff",
      borderColor: "#d6dfd4",
      borderWidth: 1,
      borderRadius: 16,
      fontFamily: "helvetica",
      headingFont: "georgia",
      headingColor: "#17291f",
      textColor: "#2f4237",
      mutedColor: "#65786c",
      inputBg: "#fafcfa",
      inputBorderColor: "#cdd8cc",
      inputRadius: 10,
      accentColor: "#2c5e43",
      buttonTextColor: "#ffffff",
      buttonRadius: 10,
      heroTint: "#dce6dc",
    },
  },
  {
    id: "nordic-cobalt",
    name: "Nordic Cobalt",
    description: "Clean cool ice backdrop with royal cobalt CTA",
    palette: {
      canvasBg: "#f1f5fb",
      cardBg: "#ffffff",
      borderColor: "#dce5f2",
      borderWidth: 1,
      borderRadius: 14,
      fontFamily: "helvetica",
      headingFont: "helvetica",
      headingColor: "#0f1e36",
      textColor: "#334155",
      mutedColor: "#64748b",
      inputBg: "#f8fafc",
      inputBorderColor: "#cbd5e1",
      inputRadius: 8,
      accentColor: "#1d4ed8",
      buttonTextColor: "#ffffff",
      buttonRadius: 8,
      heroTint: "#dbe7f9",
    },
  },
  {
    id: "slate-amber",
    name: "Slate & Amber",
    description: "Studio slate paired with bright marigold action",
    palette: {
      canvasBg: "#f4f5f7",
      cardBg: "#ffffff",
      borderColor: "#dfe4ea",
      borderWidth: 1,
      borderRadius: 14,
      fontFamily: "helvetica",
      headingFont: "helvetica",
      headingColor: "#111827",
      textColor: "#374151",
      mutedColor: "#6b7280",
      inputBg: "#f9fafb",
      inputBorderColor: "#d1d5db",
      inputRadius: 8,
      accentColor: "#d97706",
      buttonTextColor: "#ffffff",
      buttonRadius: 8,
      heroTint: "#fef3c7",
    },
  },
  {
    id: "obsidian-gold",
    name: "Obsidian & Gold",
    description: "Sleek dark mode card with warm amber gold button",
    palette: {
      canvasBg: "#0d0f13",
      cardBg: "#161922",
      borderColor: "#282c3a",
      borderWidth: 1,
      borderRadius: 16,
      fontFamily: "helvetica",
      headingFont: "helvetica",
      headingColor: "#f9fafb",
      textColor: "#e5e7eb",
      mutedColor: "#9ca3af",
      inputBg: "#1f2430",
      inputBorderColor: "#33394a",
      inputRadius: 10,
      accentColor: "#eab308",
      buttonTextColor: "#111827",
      buttonRadius: 10,
      heroTint: "#232635",
    },
  },
  {
    id: "burgundy-cream",
    name: "Burgundy & Cream",
    description: "Rose-tinted ivory with rich claret accents",
    palette: {
      canvasBg: "#faf5f2",
      cardBg: "#fffdfb",
      borderColor: "#eadcd5",
      borderWidth: 1,
      borderRadius: 18,
      fontFamily: "georgia",
      headingFont: "georgia",
      headingColor: "#2a1215",
      textColor: "#4a2b2e",
      mutedColor: "#7d6164",
      inputBg: "#ffffff",
      inputBorderColor: "#e2cec6",
      inputRadius: 10,
      accentColor: "#881337",
      buttonTextColor: "#ffffff",
      buttonRadius: 10,
      heroTint: "#f2dfe2",
    },
  },
  {
    id: "sky-telegram",
    name: "Sky & Linen",
    description: "Airy cyan-tinted paper crafted for community opt-ins",
    palette: {
      canvasBg: "#eff6fa",
      cardBg: "#ffffff",
      borderColor: "#d5e7f2",
      borderWidth: 1,
      borderRadius: 16,
      fontFamily: "helvetica",
      headingFont: "helvetica",
      headingColor: "#0c2d48",
      textColor: "#1e3a52",
      mutedColor: "#5c7a94",
      inputBg: "#f8fbfd",
      inputBorderColor: "#c8dfee",
      inputRadius: 10,
      accentColor: "#0284c7",
      buttonTextColor: "#ffffff",
      buttonRadius: 10,
      heroTint: "#dbeffb",
    },
  },
  {
    id: "plum-linen",
    name: "Plum & Linen",
    description: "Soft lavender canvas with deep violet typography",
    palette: {
      canvasBg: "#f8f4f9",
      cardBg: "#ffffff",
      borderColor: "#e7dce8",
      borderWidth: 1,
      borderRadius: 16,
      fontFamily: "helvetica",
      headingFont: "georgia",
      headingColor: "#26172b",
      textColor: "#433249",
      mutedColor: "#7b6b80",
      inputBg: "#fcfafd",
      inputBorderColor: "#dfd1e2",
      inputRadius: 10,
      accentColor: "#7e22ce",
      buttonTextColor: "#ffffff",
      buttonRadius: 10,
      heroTint: "#efe1f4",
    },
  },
  {
    id: "crisp-studio",
    name: "Crisp Studio",
    description: "Minimal cool gray backdrop with stark black controls",
    palette: {
      canvasBg: "#f3f4f6",
      cardBg: "#ffffff",
      borderColor: "#e5e7eb",
      borderWidth: 1,
      borderRadius: 12,
      fontFamily: "helvetica",
      headingFont: "helvetica",
      headingColor: "#0f172a",
      textColor: "#334155",
      mutedColor: "#64748b",
      inputBg: "#ffffff",
      inputBorderColor: "#d1d5db",
      inputRadius: 8,
      accentColor: "#0f172a",
      buttonTextColor: "#ffffff",
      buttonRadius: 8,
      heroTint: "#e2e8f0",
    },
  },
];

export interface FormStarterTemplate {
  id: string;
  name: string;
  category:
    | "Newsletter"
    | "Lead Magnet"
    | "Waitlist"
    | "Event"
    | "Contact"
    | "Feedback"
    | "Community"
    | "E-Commerce";
  description: string;
  buttonText: string;
  successMessage: string;
  tagsToAdd: string;
  fields: FormField[];
  design: FormDesign;
}

function makePresetDesign(
  presetId: string,
  overrides: Partial<FormDesign>
): FormDesign {
  const preset =
    FORM_THEME_PRESETS.find((p) => p.id === presetId) ?? FORM_THEME_PRESETS[0];
  return {
    ...DEFAULT_FORM_DESIGN,
    ...preset.palette,
    ...overrides,
    version: 1,
  };
}

export const FORM_STARTER_TEMPLATES: FormStarterTemplate[] = [
  {
    id: "editorial-newsletter",
    name: "Editorial Newsletter",
    category: "Newsletter",
    description: "Classic digest signup with first name, email & clear frequency note",
    buttonText: "Join the Dispatch",
    successMessage: "You are on the list — watch your inbox on Sunday.",
    tagsToAdd: "newsletter",
    fields: [
      {
        id: "f_name",
        name: "name",
        label: "First Name",
        type: "name",
        required: false,
        placeholder: "Alex",
        width: "full",
      },
      {
        id: "f_email",
        name: "email",
        label: "Email Address",
        type: "email",
        required: true,
        placeholder: "alex@company.com",
        width: "full",
      },
    ],
    design: makePresetDesign("warm-editorial", {
      layout: "card",
      containerWidth: 460,
      kicker: "WEEKLY DISPATCH",
      headline: "Read the Sunday Note",
      subtitle: "Actionable essays on independent software and product craft.",
      footerText: "Read by 4,200+ builders. Unsubscribe anytime.",
      showDivider: true,
    }),
  },
  {
    id: "lead-magnet-guide",
    name: "Lead Magnet & Guide",
    category: "Lead Magnet",
    description: "Split-card resource download with role selector for segmentation",
    buttonText: "Send Me the Playbook",
    successMessage: "Check your inbox — your PDF playbook is on the way.",
    tagsToAdd: "lead-magnet,playbook",
    fields: [
      {
        id: "f_name",
        name: "name",
        label: "Full Name",
        type: "name",
        required: true,
        placeholder: "Jordan Taylor",
        width: "half",
      },
      {
        id: "f_role",
        name: "role",
        label: "Your Role",
        type: "select",
        required: false,
        options: ["Founder", "Marketing Lead", "Product Engineer", "Creator"],
        width: "half",
      },
      {
        id: "f_email",
        name: "email",
        label: "Work Email",
        type: "email",
        required: true,
        placeholder: "jordan@studio.co",
        width: "full",
      },
    ],
    design: makePresetDesign("forest-minimal", {
      layout: "split",
      containerWidth: 640,
      padding: 28,
      kicker: "FREE RESOURCE · PDF GUIDE",
      headline: "The Self-Hosted Deliverability Playbook",
      subtitle:
        "DNS setup, warm-up cadence, and automation templates in one 28-page guide.",
      footerText: "Instant delivery via email. No credit card required.",
    }),
  },
  {
    id: "dark-product-waitlist",
    name: "Product Waitlist",
    category: "Waitlist",
    description: "High-contrast dark launch card for early access & beta invites",
    buttonText: "Request Early Access",
    successMessage: "Spot reserved! We will email you as soon as your batch opens.",
    tagsToAdd: "waitlist,beta",
    fields: [
      {
        id: "f_email",
        name: "email",
        label: "Email",
        type: "email",
        required: true,
        placeholder: "you@domain.com",
        width: "full",
      },
      {
        id: "f_source",
        name: "heard_from",
        label: "How did you hear about us?",
        type: "select",
        required: false,
        options: ["GitHub", "X / Twitter", "Friend referral", "Search"],
        width: "full",
      },
    ],
    design: makePresetDesign("obsidian-gold", {
      layout: "card",
      containerWidth: 440,
      shadow: "elevated",
      kicker: "PRIVATE BETA",
      headline: "Reserve your early-access invite",
      subtitle: "We onboard new teams every Tuesday in order of signup.",
      headerAlign: "center",
      footerText: "Zero spam — only your invite link when ready.",
    }),
  },
  {
    id: "webinar-event-rsvp",
    name: "Webinar & Event RSVP",
    category: "Event",
    description: "Top banner event registration with session format & consent check",
    buttonText: "Save My Seat",
    successMessage: "Seat confirmed! Calendar invite and join link sent to your email.",
    tagsToAdd: "webinar,event-rsvp",
    fields: [
      {
        id: "f_name",
        name: "name",
        label: "Full Name",
        type: "name",
        required: true,
        placeholder: "Sam Rivera",
        width: "half",
      },
      {
        id: "f_company",
        name: "company",
        label: "Company",
        type: "text",
        required: false,
        placeholder: "Acme Labs",
        width: "half",
      },
      {
        id: "f_email",
        name: "email",
        label: "Email",
        type: "email",
        required: true,
        placeholder: "sam@acme.io",
        width: "full",
      },
      {
        id: "f_attendance",
        name: "attendance",
        label: "Attendance Mode",
        type: "select",
        required: true,
        options: ["Live Session + Q&A", "Send Me the Recording"],
        width: "full",
      },
      {
        id: "f_reminders",
        name: "reminders",
        label: "Send me a 1-hour reminder before we go live",
        type: "checkbox",
        required: false,
        width: "full",
      },
    ],
    design: makePresetDesign("nordic-cobalt", {
      layout: "banner",
      containerWidth: 500,
      heroHeight: 132,
      kicker: "LIVE WORKSHOP · THURSDAY 11:00 EST",
      headline: "Automating Lifecycle Email & Telegram",
      subtitle: "45-minute walkthrough with live Q&A and downloadable flow templates.",
      footerText: "Recording included for all registrants.",
    }),
  },
  {
    id: "contact-sales-inquiry",
    name: "Contact & Sales Inquiry",
    category: "Contact",
    description: "Multi-field B2B inquiry with topic dropdown & message box",
    buttonText: "Send Inquiry",
    successMessage: "Thanks for reaching out! Our team will reply within 1 business day.",
    tagsToAdd: "contact-inquiry",
    fields: [
      {
        id: "f_name",
        name: "name",
        label: "Name",
        type: "name",
        required: true,
        placeholder: "Morgan Lee",
        width: "half",
      },
      {
        id: "f_phone",
        name: "phone",
        label: "Phone (optional)",
        type: "phone",
        required: false,
        placeholder: "+1 555 014 8821",
        width: "half",
      },
      {
        id: "f_email",
        name: "email",
        label: "Work Email",
        type: "email",
        required: true,
        placeholder: "morgan@enterprise.com",
        width: "full",
      },
      {
        id: "f_topic",
        name: "topic",
        label: "Topic",
        type: "select",
        required: true,
        options: ["Custom Deployment", "Migration Help", "Partnership", "General Question"],
        width: "full",
      },
      {
        id: "f_message",
        name: "message",
        label: "How can we help?",
        type: "textarea",
        required: true,
        placeholder: "Share a quick summary of your timeline and goals…",
        width: "full",
      },
    ],
    design: makePresetDesign("crisp-studio", {
      layout: "card",
      containerWidth: 520,
      kicker: "GET IN TOUCH",
      headline: "Start a conversation",
      subtitle: "Tell us about your team and what you are building.",
      showDivider: true,
      footerText: "We typically reply in under 4 business hours.",
    }),
  },
  {
    id: "telegram-community-optin",
    name: "Telegram Community Opt-In",
    category: "Community",
    description: "Collect both email & Telegram @handle for automated bot welcome flows",
    buttonText: "Connect Email & Telegram",
    successMessage: "Joined! Open our Telegram bot and tap /start to receive instant alerts.",
    tagsToAdd: "telegram,community",
    fields: [
      {
        id: "f_name",
        name: "name",
        label: "First Name",
        type: "name",
        required: false,
        placeholder: "Chris",
        width: "full",
      },
      {
        id: "f_telegram",
        name: "telegram",
        label: "Telegram Handle",
        type: "telegram",
        required: true,
        placeholder: "username",
        helpText: "Used to match you when you send /start to the bot.",
        width: "full",
      },
      {
        id: "f_email",
        name: "email",
        label: "Email Address",
        type: "email",
        required: true,
        placeholder: "chris@example.com",
        width: "full",
      },
    ],
    design: makePresetDesign("sky-telegram", {
      layout: "banner",
      containerWidth: 460,
      heroHeight: 112,
      kicker: "REAL-TIME ALERTS",
      headline: "Join our Telegram & Email club",
      subtitle: "Get weekly deep dives by email and instant drop alerts on Telegram.",
      footerText: "Opt out anytime on either channel.",
    }),
  },
  {
    id: "customer-feedback-nps",
    name: "Customer Feedback & NPS",
    category: "Feedback",
    description: "Post-purchase or onboarding survey with score selector & comment box",
    buttonText: "Submit Feedback",
    successMessage: "Thank you for helping us make the product better!",
    tagsToAdd: "feedback-submitted",
    fields: [
      {
        id: "f_rating",
        name: "rating",
        label: "How would you rate your experience?",
        type: "select",
        required: true,
        options: [
          "5 — Outstanding",
          "4 — Very Good",
          "3 — Solid",
          "2 — Needs Work",
          "1 — Poor",
        ],
        width: "full",
      },
      {
        id: "f_notes",
        name: "notes",
        label: "What could we improve?",
        type: "textarea",
        required: false,
        placeholder: "Share honest thoughts or feature requests…",
        width: "full",
      },
      {
        id: "f_email",
        name: "email",
        label: "Your Email (for follow-up)",
        type: "email",
        required: true,
        placeholder: "you@example.com",
        width: "full",
      },
    ],
    design: makePresetDesign("slate-amber", {
      layout: "card",
      containerWidth: 480,
      kicker: "2-MINUTE SURVEY",
      headline: "How are we doing so far?",
      subtitle: "Your feedback goes straight to our product team.",
      showDivider: true,
      footerText: "Thank you for sharing candid notes.",
    }),
  },
  {
    id: "vip-discount-unlock",
    name: "VIP Discount Unlock",
    category: "E-Commerce",
    description: "Promotional offer card with email, optional SMS/phone & consent",
    buttonText: "Claim 15% Off",
    successMessage: "Unlocked! Check your inbox for code WELCOME15.",
    tagsToAdd: "vip,promo-15",
    fields: [
      {
        id: "f_email",
        name: "email",
        label: "Email Address",
        type: "email",
        required: true,
        placeholder: "shopper@example.com",
        width: "full",
      },
      {
        id: "f_phone",
        name: "phone",
        label: "Phone (for VIP drop alerts)",
        type: "phone",
        required: false,
        placeholder: "+1 555 019 3000",
        width: "full",
      },
      {
        id: "f_consent",
        name: "marketing_consent",
        label: "Yes, send me seasonal offers and early access",
        type: "checkbox",
        required: true,
        width: "full",
      },
    ],
    design: makePresetDesign("mocha-clay", {
      layout: "split",
      containerWidth: 620,
      kicker: "WELCOME GIFT",
      headline: "Unlock 15% off your first order",
      subtitle: "Plus early access to limited seasonal releases and member sales.",
      footerText: "Valid on all items. Unsubscribe anytime.",
    }),
  },
  {
    id: "saas-demo-request",
    name: "Demo & Consultation",
    category: "Contact",
    description: "Executive walkthrough booking with team size & workflow goals",
    buttonText: "Book My Walkthrough",
    successMessage: "Request received! Check your email for scheduling times.",
    tagsToAdd: "demo-request",
    fields: [
      {
        id: "f_name",
        name: "name",
        label: "Full Name",
        type: "name",
        required: true,
        placeholder: "Dana Patel",
        width: "half",
      },
      {
        id: "f_team",
        name: "team_size",
        label: "Team Size",
        type: "select",
        required: true,
        options: ["1–5", "6–25", "26–100", "100+"],
        width: "half",
      },
      {
        id: "f_email",
        name: "email",
        label: "Work Email",
        type: "email",
        required: true,
        placeholder: "dana@company.io",
        width: "full",
      },
      {
        id: "f_goals",
        name: "goals",
        label: "Primary Goal",
        type: "textarea",
        required: false,
        placeholder: "Migrating newsletters, building Telegram flows…",
        width: "full",
      },
    ],
    design: makePresetDesign("burgundy-cream", {
      layout: "card",
      containerWidth: 520,
      kicker: "GUIDED SETUP",
      headline: "Schedule a live walkthrough",
      subtitle: "See how self-hosted campaigns and visual automations fit your stack.",
      footerText: "No pressure — 20 minutes tailored to your use case.",
    }),
  },
  {
    id: "minimal-sidebar-subscribe",
    name: "Minimal Inline Bar",
    category: "Newsletter",
    description: "Compact zero-clutter subscribe box for blog posts & footers",
    buttonText: "Subscribe",
    successMessage: "Subscribed — welcome!",
    tagsToAdd: "blog-subscriber",
    fields: [
      {
        id: "f_email",
        name: "email",
        label: "Email",
        type: "email",
        required: true,
        placeholder: "you@example.com",
        width: "full",
      },
    ],
    design: makePresetDesign("warm-editorial", {
      layout: "minimal",
      containerWidth: 380,
      padding: 20,
      borderRadius: 12,
      shadow: "none",
      kicker: "",
      headline: "Get new articles by email",
      subtitle: "",
      footerText: "",
    }),
  },
];

export function normalizeFormDesign(
  raw?: Partial<FormDesign> | null,
  legacy?: {
    accentColor?: string;
    backgroundColor?: string;
    textColor?: string;
    name?: string;
  }
): FormDesign {
  const base: FormDesign = {
    ...DEFAULT_FORM_DESIGN,
    ...(legacy?.accentColor ? { accentColor: legacy.accentColor } : {}),
    ...(legacy?.backgroundColor ? { cardBg: legacy.backgroundColor } : {}),
    ...(legacy?.textColor
      ? { textColor: legacy.textColor, headingColor: legacy.textColor }
      : {}),
    ...(legacy?.name && !raw?.headline ? { headline: legacy.name } : {}),
  };

  if (!raw || typeof raw !== "object") return base;

  return {
    ...base,
    ...raw,
    version: 1,
    borderWidth:
      typeof raw.borderWidth === "number"
        ? Math.min(6, Math.max(0, raw.borderWidth))
        : base.borderWidth,
    borderRadius:
      typeof raw.borderRadius === "number"
        ? Math.min(32, Math.max(0, raw.borderRadius))
        : base.borderRadius,
    containerWidth:
      typeof raw.containerWidth === "number"
        ? Math.min(760, Math.max(300, raw.containerWidth))
        : base.containerWidth,
    padding:
      typeof raw.padding === "number"
        ? Math.min(56, Math.max(12, raw.padding))
        : base.padding,
    headingSize:
      typeof raw.headingSize === "number"
        ? Math.min(38, Math.max(16, raw.headingSize))
        : base.headingSize,
    baseFontSize:
      typeof raw.baseFontSize === "number"
        ? Math.min(18, Math.max(12, raw.baseFontSize))
        : base.baseFontSize,
    inputRadius:
      typeof raw.inputRadius === "number"
        ? Math.min(28, Math.max(0, raw.inputRadius))
        : base.inputRadius,
    buttonRadius:
      typeof raw.buttonRadius === "number"
        ? Math.min(9999, Math.max(0, raw.buttonRadius))
        : base.buttonRadius,
    logoHeight:
      typeof raw.logoHeight === "number"
        ? Math.min(84, Math.max(20, raw.logoHeight))
        : base.logoHeight,
    heroHeight:
      typeof raw.heroHeight === "number"
        ? Math.min(320, Math.max(72, raw.heroHeight))
        : base.heroHeight,
  };
}

export function getFormShadowCss(shadow: FormShadow): string {
  if (shadow === "none") return "none";
  if (shadow === "elevated") {
    return "0 20px 45px -15px rgba(15, 23, 42, 0.16), 0 4px 12px rgba(15, 23, 42, 0.06)";
  }
  return "0 6px 20px -4px rgba(15, 23, 42, 0.08)";
}

/** Escape for HTML attributes. */
function escapeAttr(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/** Escape for HTML text content. */
function escapeText(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/** Escape for JS single-quoted string. */
function escapeJs(s: string): string {
  return s
    .replace(/\\/g, "\\\\")
    .replace(/'/g, "\\'")
    .replace(/\n/g, "\\n")
    .replace(/\r/g, "");
}

export interface EmbeddableForm {
  id: string;
  name: string;
  fields: FormField[];
  buttonText: string;
  successMessage: string;
  redirectUrl: string | null;
  accentColor: string;
  backgroundColor: string;
  textColor: string;
  design?: FormDesign | null;
}

/**
 * Compile a self-contained static HTML embed form honoring all Form Studio
 * layout, asset, typography, border, input, and button styles.
 */
export function buildFormHtmlSnippet(
  form: EmbeddableForm,
  submitUrl: string
): string {
  const design = normalizeFormDesign(form.design, {
    accentColor: form.accentColor,
    backgroundColor: form.backgroundColor,
    textColor: form.textColor,
    name: form.name,
  });
  const fields = form.fields.filter(
    (f) => f.name && f.name.trim() && f.label && f.label.trim()
  );

  const bodyFont = getFontStack(design.fontFamily);
  const headingFont = getFontStack(design.headingFont);
  const shadowCss = getFormShadowCss(design.shadow);

  const inputBaseCss =
    design.inputStyle === "underline"
      ? `width:100%;padding:9px 2px;font-size:${design.baseFontSize}px;border:none;border-bottom:1.5px solid ${design.inputBorderColor};border-radius:0;box-sizing:border-box;background:transparent;color:${design.textColor};outline:none;`
      : design.inputStyle === "filled"
        ? `width:100%;padding:10px 12px;font-size:${design.baseFontSize}px;border:1px solid transparent;border-radius:${design.inputRadius}px;box-sizing:border-box;background:${design.inputBg};color:${design.textColor};outline:none;`
        : `width:100%;padding:10px 12px;font-size:${design.baseFontSize}px;border:1px solid ${design.inputBorderColor};border-radius:${design.inputRadius}px;box-sizing:border-box;background:${design.inputBg};color:${design.textColor};outline:none;`;

  const renderField = (f: FormField) => {
    const span = f.width === "half" ? "flex:1 1 calc(50% - 6px);min-width:160px;" : "flex:1 1 100%;";
    const req = f.required ? " required" : "";
    const ph = f.placeholder ? ` placeholder="${escapeAttr(f.placeholder)}"` : "";
    const help = f.helpText
      ? `<div style="font-size:11px;color:${design.mutedColor};margin-top:4px;">${escapeText(f.helpText)}</div>`
      : "";

    if (f.type === "checkbox") {
      return `      <label style="${span}display:flex;align-items:flex-start;gap:8px;font-size:${design.baseFontSize - 1}px;color:${design.textColor};cursor:pointer;">
        <input type="checkbox" name="${escapeAttr(f.name)}" value="yes"${req} style="margin-top:3px;accent-color:${design.accentColor};" />
        <span>${escapeText(f.label)}${f.required ? " *" : ""}</span>
      </label>${help}`;
    }

    let controlHtml = "";
    if (f.type === "textarea") {
      controlHtml = `<textarea name="${escapeAttr(f.name)}" rows="3"${ph}${req} style="${inputBaseCss}resize:vertical;"></textarea>`;
    } else if (f.type === "select") {
      const opts = (f.options && f.options.length > 0 ? f.options : ["Option 1", "Option 2"])
        .map((o) => `<option value="${escapeAttr(o)}">${escapeText(o)}</option>`)
        .join("");
      controlHtml = `<select name="${escapeAttr(f.name)}"${req} style="${inputBaseCss}"><option value="">Select…</option>${opts}</select>`;
    } else if (f.type === "telegram") {
      controlHtml = `<div style="display:flex;align-items:center;${inputBaseCss}padding:0;"><span style="padding:0 0 0 11px;color:${design.mutedColor};font-size:${design.baseFontSize}px;">@</span><input type="text" name="${escapeAttr(f.name)}"${ph}${req} style="border:none;background:transparent;color:${design.textColor};padding:10px 12px 10px 4px;width:100%;font-size:${design.baseFontSize}px;outline:none;" /></div>`;
    } else {
      const inputType = f.type === "email" ? "email" : f.type === "phone" ? "tel" : "text";
      controlHtml = `<input type="${inputType}" name="${escapeAttr(f.name)}"${ph}${req} style="${inputBaseCss}" />`;
    }

    return `      <div style="${span}">
        <label style="display:block;font-size:${Math.max(12, design.baseFontSize - 1)}px;font-weight:600;margin-bottom:5px;color:${design.textColor};">${escapeText(f.label)}${f.required ? " *" : ""}</label>
        ${controlHtml}
        ${help}
      </div>`;
  };

  const heroHtml =
    design.layout === "banner"
      ? design.heroImageUrl
        ? `  <img src="${escapeAttr(design.heroImageUrl)}" alt="${escapeAttr(design.heroImageAlt)}" style="width:100%;height:${design.heroHeight}px;object-fit:cover;display:block;" />`
        : `  <div style="width:100%;height:${Math.min(design.heroHeight, 120)}px;background:${design.heroTint};"></div>`
      : "";

  const headerHtml = design.showHeader
    ? `    <div style="text-align:${design.headerAlign};margin-bottom:${design.showDivider ? 14 : 8}px;">
      ${
        design.logoUrl
          ? `<div style="text-align:${design.logoAlign};margin-bottom:12px;"><img src="${escapeAttr(design.logoUrl)}" alt="Logo" style="height:${design.logoHeight}px;width:auto;display:inline-block;" /></div>`
          : ""
      }
      ${
        design.kicker
          ? `<div style="font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:${design.accentColor};margin-bottom:6px;">${escapeText(design.kicker)}</div>`
          : ""
      }
      ${
        design.headline
          ? `<h3 style="margin:0;font-family:${headingFont};font-size:${design.headingSize}px;line-height:1.2;font-weight:600;color:${design.headingColor};">${escapeText(design.headline)}</h3>`
          : ""
      }
      ${
        design.subtitle
          ? `<p style="margin:6px 0 0;font-size:${design.baseFontSize}px;line-height:1.5;color:${design.mutedColor};">${escapeText(design.subtitle)}</p>`
          : ""
      }
    </div>${
      design.showDivider
        ? `\n    <hr style="border:none;border-top:1px solid ${design.borderColor};margin:6px 0 12px;" />`
        : ""
    }`
    : "";

  const btnWidth = design.buttonAlign === "full" ? "width:100%;" : "";
  const btnWrapAlign =
    design.buttonAlign === "full" ? "" : `text-align:${design.buttonAlign};`;

  const fieldsBody = `    <div style="display:flex;flex-wrap:wrap;gap:12px;">
${fields.map(renderField).join("\n")}
    </div>
    <div style="margin-top:6px;${btnWrapAlign}">
      <button type="submit" style="background:${design.accentColor};color:${design.buttonTextColor};border:none;padding:11px 20px;font-size:${design.baseFontSize}px;font-weight:600;border-radius:${design.buttonRadius}px;cursor:pointer;${btnWidth}">
        ${escapeText(form.buttonText)}
      </button>
    </div>${
      design.footerText
        ? `\n    <p style="margin:4px 0 0;font-size:12px;color:${design.mutedColor};text-align:${design.headerAlign};">${escapeText(design.footerText)}</p>`
        : ""
    }`;

  if (design.layout === "split") {
    const splitMedia = design.heroImageUrl
      ? `<div style="flex:1 1 220px;min-height:220px;background:${design.heroTint};"><img src="${escapeAttr(design.heroImageUrl)}" alt="${escapeAttr(design.heroImageAlt)}" style="width:100%;height:100%;object-fit:cover;display:block;" /></div>`
      : `<div style="flex:1 1 200px;min-height:180px;background:${design.heroTint};padding:${design.padding}px;display:flex;flex-direction:column;justify-content:flex-end;">${
          design.kicker
            ? `<div style="font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:${design.accentColor};margin-bottom:6px;">${escapeText(design.kicker)}</div>`
            : ""
        }${
          design.headline
            ? `<div style="font-family:${headingFont};font-size:${design.headingSize}px;line-height:1.2;font-weight:600;color:${design.headingColor};">${escapeText(design.headline)}</div>`
            : ""
        }</div>`;

    return `<!-- MailCast Form Studio: ${escapeText(form.name)} -->
<form action="${escapeAttr(submitUrl)}" method="POST" style="display:flex;flex-wrap:wrap;overflow:hidden;background:${design.cardBg};color:${design.textColor};border-radius:${design.borderRadius}px;max-width:${design.containerWidth}px;font-family:${bodyFont};border:${design.borderWidth}px solid ${design.borderColor};box-shadow:${shadowCss};box-sizing:border-box;">
  ${splitMedia}
  <div style="flex:1.25 1 280px;padding:${design.padding}px;display:flex;flex-direction:column;gap:12px;">
${headerHtml}
${fieldsBody}
  </div>
</form>`;
  }

  return `<!-- MailCast Form Studio: ${escapeText(form.name)} -->
<form action="${escapeAttr(submitUrl)}" method="POST" style="overflow:hidden;background:${design.cardBg};color:${design.textColor};border-radius:${design.borderRadius}px;max-width:${design.containerWidth}px;font-family:${bodyFont};border:${design.borderWidth}px solid ${design.borderColor};box-shadow:${shadowCss};box-sizing:border-box;">
${heroHtml ? heroHtml + "\n" : ""}  <div style="padding:${design.padding}px;display:flex;flex-direction:column;gap:12px;">
${headerHtml}
${fieldsBody}
  </div>
</form>`;
}

/**
 * Compile an interactive self-contained JavaScript embed snippet that renders
 * the full Form Studio layout and submits via fetch without navigating away.
 */
export function buildFormJsSnippet(
  form: EmbeddableForm,
  submitUrl: string
): string {
  const design = normalizeFormDesign(form.design, {
    accentColor: form.accentColor,
    backgroundColor: form.backgroundColor,
    textColor: form.textColor,
    name: form.name,
  });
  const fields = form.fields.filter(
    (f) => f.name && f.name.trim() && f.label && f.label.trim()
  );

  const config = {
    endpoint: submitUrl,
    fields: fields.map((f) => ({
      name: f.name,
      label: f.label,
      type: f.type,
      required: !!f.required,
      placeholder: f.placeholder || "",
      helpText: f.helpText || "",
      options: f.options || [],
      width: f.width || "full",
    })),
    buttonText: form.buttonText,
    successMessage: form.successMessage,
    redirectUrl: form.redirectUrl ? escapeJs(form.redirectUrl) : "",
    design: {
      layout: design.layout,
      cardBg: design.cardBg,
      borderColor: design.borderColor,
      borderWidth: design.borderWidth,
      borderRadius: design.borderRadius,
      shadowCss: getFormShadowCss(design.shadow),
      containerWidth: design.containerWidth,
      padding: design.padding,
      font: getFontStack(design.fontFamily),
      headingFont: getFontStack(design.headingFont),
      headingSize: design.headingSize,
      baseFontSize: design.baseFontSize,
      headingColor: design.headingColor,
      textColor: design.textColor,
      mutedColor: design.mutedColor,
      inputBg: design.inputBg,
      inputBorderColor: design.inputBorderColor,
      inputRadius: design.inputRadius,
      inputStyle: design.inputStyle,
      accentColor: design.accentColor,
      buttonTextColor: design.buttonTextColor,
      buttonRadius: design.buttonRadius,
      buttonAlign: design.buttonAlign,
      logoUrl: design.logoUrl,
      logoHeight: design.logoHeight,
      logoAlign: design.logoAlign,
      heroImageUrl: design.heroImageUrl,
      heroImageAlt: design.heroImageAlt,
      heroHeight: design.heroHeight,
      heroTint: design.heroTint,
      showHeader: design.showHeader,
      kicker: design.kicker,
      headline: design.headline,
      subtitle: design.subtitle,
      headerAlign: design.headerAlign,
      showDivider: design.showDivider,
      footerText: design.footerText,
    },
  };

  return `<!-- MailCast Form Studio Embed: ${escapeText(form.name)} -->
<div id="mc-form-${form.id}"></div>
<script>
(function () {
  var CFG = ${JSON.stringify(config)};
  var D = CFG.design;
  var host = document.getElementById("mc-form-${form.id}");
  if (!host) return;

  var form = document.createElement("form");
  form.style.cssText = "overflow:hidden;max-width:" + D.containerWidth + "px;border-radius:" + D.borderRadius + "px;border:" + D.borderWidth + "px solid " + D.borderColor + ";background:" + D.cardBg + ";color:" + D.textColor + ";font-family:" + D.font + ";box-shadow:" + D.shadowCss + ";box-sizing:border-box;" + (D.layout === "split" ? "display:flex;flex-wrap:wrap;" : "");

  if (D.layout === "banner") {
    if (D.heroImageUrl) {
      var banner = document.createElement("img");
      banner.src = D.heroImageUrl;
      banner.alt = D.heroImageAlt || "";
      banner.style.cssText = "width:100%;height:" + D.heroHeight + "px;object-fit:cover;display:block;";
      form.appendChild(banner);
    } else {
      var tintBand = document.createElement("div");
      tintBand.style.cssText = "width:100%;height:" + Math.min(D.heroHeight, 120) + "px;background:" + D.heroTint + ";";
      form.appendChild(tintBand);
    }
  } else if (D.layout === "split") {
    var mediaCol = document.createElement("div");
    mediaCol.style.cssText = "flex:1 1 200px;min-height:180px;background:" + D.heroTint + ";";
    if (D.heroImageUrl) {
      var splitImg = document.createElement("img");
      splitImg.src = D.heroImageUrl;
      splitImg.alt = D.heroImageAlt || "";
      splitImg.style.cssText = "width:100%;height:100%;object-fit:cover;display:block;";
      mediaCol.appendChild(splitImg);
    }
    form.appendChild(mediaCol);
  }

  var inner = document.createElement("div");
  inner.style.cssText = "flex:1.25 1 280px;padding:" + D.padding + "px;display:flex;flex-direction:column;gap:12px;";

  if (D.showHeader) {
    var hdr = document.createElement("div");
    hdr.style.cssText = "text-align:" + D.headerAlign + ";";
    if (D.logoUrl) {
      var logoWrap = document.createElement("div");
      logoWrap.style.cssText = "text-align:" + D.logoAlign + ";margin-bottom:10px;";
      var logo = document.createElement("img");
      logo.src = D.logoUrl;
      logo.alt = "Logo";
      logo.style.cssText = "height:" + D.logoHeight + "px;width:auto;display:inline-block;";
      logoWrap.appendChild(logo);
      hdr.appendChild(logoWrap);
    }
    if (D.kicker) {
      var kick = document.createElement("div");
      kick.textContent = D.kicker;
      kick.style.cssText = "font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:" + D.accentColor + ";margin-bottom:5px;";
      hdr.appendChild(kick);
    }
    if (D.headline) {
      var h = document.createElement("h3");
      h.textContent = D.headline;
      h.style.cssText = "margin:0;font-family:" + D.headingFont + ";font-size:" + D.headingSize + "px;line-height:1.2;font-weight:600;color:" + D.headingColor + ";";
      hdr.appendChild(h);
    }
    if (D.subtitle) {
      var sub = document.createElement("p");
      sub.textContent = D.subtitle;
      sub.style.cssText = "margin:6px 0 0;font-size:" + D.baseFontSize + "px;line-height:1.5;color:" + D.mutedColor + ";";
      hdr.appendChild(sub);
    }
    inner.appendChild(hdr);
    if (D.showDivider) {
      var hr = document.createElement("hr");
      hr.style.cssText = "border:none;border-top:1px solid " + D.borderColor + ";margin:2px 0 4px;";
      inner.appendChild(hr);
    }
  }

  var grid = document.createElement("div");
  grid.style.cssText = "display:flex;flex-wrap:wrap;gap:12px;";

  var inputCss = D.inputStyle === "underline"
    ? "width:100%;padding:9px 2px;font-size:" + D.baseFontSize + "px;border:none;border-bottom:1.5px solid " + D.inputBorderColor + ";border-radius:0;box-sizing:border-box;background:transparent;color:" + D.textColor + ";outline:none;"
    : D.inputStyle === "filled"
      ? "width:100%;padding:10px 12px;font-size:" + D.baseFontSize + "px;border:1px solid transparent;border-radius:" + D.inputRadius + "px;box-sizing:border-box;background:" + D.inputBg + ";color:" + D.textColor + ";outline:none;"
      : "width:100%;padding:10px 12px;font-size:" + D.baseFontSize + "px;border:1px solid " + D.inputBorderColor + ";border-radius:" + D.inputRadius + "px;box-sizing:border-box;background:" + D.inputBg + ";color:" + D.textColor + ";outline:none;";

  CFG.fields.forEach(function (f) {
    var wrap = document.createElement("div");
    wrap.style.cssText = f.width === "half" ? "flex:1 1 calc(50% - 6px);min-width:160px;" : "flex:1 1 100%;";

    if (f.type === "checkbox") {
      var cbLbl = document.createElement("label");
      cbLbl.style.cssText = "display:flex;align-items:flex-start;gap:8px;font-size:" + (D.baseFontSize - 1) + "px;cursor:pointer;";
      var cb = document.createElement("input");
      cb.type = "checkbox";
      cb.name = f.name;
      cb.value = "yes";
      if (f.required) cb.required = true;
      cb.style.cssText = "margin-top:3px;accent-color:" + D.accentColor + ";";
      var sp = document.createElement("span");
      sp.textContent = f.label + (f.required ? " *" : "");
      cbLbl.appendChild(cb);
      cbLbl.appendChild(sp);
      wrap.appendChild(cbLbl);
      grid.appendChild(wrap);
      return;
    }

    var label = document.createElement("label");
    label.textContent = f.label + (f.required ? " *" : "");
    label.style.cssText = "display:block;font-size:" + Math.max(12, D.baseFontSize - 1) + "px;font-weight:600;margin-bottom:5px;";
    wrap.appendChild(label);

    var ctrl;
    if (f.type === "textarea") {
      ctrl = document.createElement("textarea");
      ctrl.rows = 3;
      ctrl.placeholder = f.placeholder || "";
      ctrl.style.cssText = inputCss + "resize:vertical;";
    } else if (f.type === "select") {
      ctrl = document.createElement("select");
      var defOpt = document.createElement("option");
      defOpt.value = "";
      defOpt.textContent = "Select…";
      ctrl.appendChild(defOpt);
      (f.options || []).forEach(function (o) {
        var opt = document.createElement("option");
        opt.value = o;
        opt.textContent = o;
        ctrl.appendChild(opt);
      });
      ctrl.style.cssText = inputCss;
    } else {
      ctrl = document.createElement("input");
      ctrl.type = f.type === "email" ? "email" : f.type === "phone" ? "tel" : "text";
      ctrl.placeholder = f.placeholder || "";
      ctrl.style.cssText = inputCss;
    }
    ctrl.name = f.name;
    if (f.required) ctrl.required = true;
    wrap.appendChild(ctrl);

    if (f.helpText) {
      var help = document.createElement("div");
      help.textContent = f.helpText;
      help.style.cssText = "font-size:11px;color:" + D.mutedColor + ";margin-top:4px;";
      wrap.appendChild(help);
    }
    grid.appendChild(wrap);
  });
  inner.appendChild(grid);

  var errBox = document.createElement("div");
  errBox.style.cssText = "display:none;padding:8px 10px;border-radius:8px;background:rgba(220,38,38,0.08);color:#dc2626;font-size:12px;";
  inner.appendChild(errBox);

  var btnWrap = document.createElement("div");
  if (D.buttonAlign !== "full") btnWrap.style.textAlign = D.buttonAlign;
  var btn = document.createElement("button");
  btn.type = "submit";
  btn.textContent = CFG.buttonText;
  btn.style.cssText = "background:" + D.accentColor + ";color:" + D.buttonTextColor + ";border:none;padding:11px 20px;font-size:" + D.baseFontSize + "px;font-weight:600;border-radius:" + D.buttonRadius + "px;cursor:pointer;" + (D.buttonAlign === "full" ? "width:100%;" : "");
  btnWrap.appendChild(btn);
  inner.appendChild(btnWrap);

  if (D.footerText) {
    var ft = document.createElement("p");
    ft.textContent = D.footerText;
    ft.style.cssText = "margin:2px 0 0;font-size:12px;color:" + D.mutedColor + ";text-align:" + D.headerAlign + ";";
    inner.appendChild(ft);
  }

  form.appendChild(inner);

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    errBox.style.display = "none";
    btn.disabled = true;
    btn.textContent = "Submitting…";
    var data = {};
    CFG.fields.forEach(function (f) {
      var el = form.elements[f.name];
      if (!el) return;
      if (f.type === "checkbox") {
        data[f.name] = el.checked ? "yes" : "";
      } else {
        data[f.name] = el.value;
      }
    });
    fetch(CFG.endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data)
    })
      .then(function (r) { return r.json(); })
      .then(function (res) {
        if (res && res.ok) {
          if (CFG.redirectUrl) {
            window.location.href = CFG.redirectUrl;
            return;
          }
          host.innerHTML = "";
          var ok = document.createElement("div");
          ok.textContent = res.message || CFG.successMessage;
          ok.style.cssText = "padding:" + D.padding + "px;border-radius:" + D.borderRadius + "px;background:" + D.cardBg + ";color:#15803d;font-size:14px;font-weight:500;text-align:center;border:" + D.borderWidth + "px solid " + D.borderColor + ";max-width:" + D.containerWidth + "px;font-family:" + D.font + ";";
          host.appendChild(ok);
        } else {
          errBox.textContent = (res && res.error) || "Submission failed. Please try again.";
          errBox.style.display = "block";
          btn.disabled = false;
          btn.textContent = CFG.buttonText;
        }
      })
      .catch(function () {
        errBox.textContent = "Network error. Please try again.";
        errBox.style.display = "block";
        btn.disabled = false;
        btn.textContent = CFG.buttonText;
      });
  });

  host.appendChild(form);
})();
</script>`;
}
