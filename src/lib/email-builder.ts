/**
 * MailCast Visual Email Builder schema, theme presets, starter templates,
 * and email-client-safe HTML compiler.
 */

import { getFontStack, type FontFamily } from "./email-font.ts";

export type Align = "left" | "center" | "right";

export interface EmailTheme {
  canvasBg: string;
  cardBg: string;
  borderColor: string;
  borderWidth: number;
  borderRadius: number;
  containerWidth: number;
  fontFamily: FontFamily;
  headingFont: FontFamily;
  baseFontSize: number;
  lineHeight: number;
  headingColor: string;
  textColor: string;
  accentColor: string;
  linkColor: string;
  footerColor: string;
}

export interface EmailThemePreset {
  id: string;
  name: string;
  description: string;
  theme: EmailTheme;
}

export const DEFAULT_EMAIL_THEME: EmailTheme = {
  canvasBg: "#faf9f6",
  cardBg: "#ffffff",
  borderColor: "#e8e6e0",
  borderWidth: 1,
  borderRadius: 12,
  containerWidth: 600,
  fontFamily: "helvetica",
  headingFont: "georgia",
  baseFontSize: 16,
  lineHeight: 1.6,
  headingColor: "#141413",
  textColor: "#2c2c2a",
  accentColor: "#1a1a1a",
  linkColor: "#1a1a1a",
  footerColor: "#787774",
};

export const EMAIL_THEME_PRESETS: EmailThemePreset[] = [
  {
    id: "warm-editorial",
    name: "Warm Editorial",
    description: "Warm cream canvas with crisp serif headlines",
    theme: { ...DEFAULT_EMAIL_THEME },
  },
  {
    id: "mocha-clay",
    name: "Mocha & Clay",
    description: "Warm oatmeal paper, espresso ink & terracotta clay CTA",
    theme: {
      canvasBg: "#f7f4f0",
      cardBg: "#ffffff",
      borderColor: "#e7ddd2",
      borderWidth: 1,
      borderRadius: 12,
      containerWidth: 600,
      fontFamily: "helvetica",
      headingFont: "georgia",
      baseFontSize: 16,
      lineHeight: 1.65,
      headingColor: "#2d2522",
      textColor: "#4a3f3a",
      accentColor: "#c86d51",
      linkColor: "#b35438",
      footerColor: "#82736c",
    },
  },
  {
    id: "slate-amber",
    name: "Slate & Amber",
    description: "Cool studio slate paired with crisp marigold highlights",
    theme: {
      canvasBg: "#f4f6f8",
      cardBg: "#ffffff",
      borderColor: "#dfe4ea",
      borderWidth: 1,
      borderRadius: 10,
      containerWidth: 600,
      fontFamily: "helvetica",
      headingFont: "helvetica",
      baseFontSize: 16,
      lineHeight: 1.6,
      headingColor: "#111827",
      textColor: "#374151",
      accentColor: "#d97706",
      linkColor: "#b45309",
      footerColor: "#6b7280",
    },
  },
  {
    id: "forest-minimal",
    name: "Forest Minimal",
    description: "Calm mineral sage backdrop with deep pine accents",
    theme: {
      canvasBg: "#f2f4f1",
      cardBg: "#ffffff",
      borderColor: "#d6dfd4",
      borderWidth: 1,
      borderRadius: 12,
      containerWidth: 600,
      fontFamily: "helvetica",
      headingFont: "georgia",
      baseFontSize: 16,
      lineHeight: 1.6,
      headingColor: "#1c2e24",
      textColor: "#2f4237",
      accentColor: "#3b6d53",
      linkColor: "#2e5942",
      footerColor: "#687a6f",
    },
  },
  {
    id: "nordic-cobalt",
    name: "Nordic Cobalt",
    description: "Crisp ice-blue paper with high-contrast royal cobalt",
    theme: {
      canvasBg: "#f4f7fb",
      cardBg: "#ffffff",
      borderColor: "#dce5f2",
      borderWidth: 1,
      borderRadius: 10,
      containerWidth: 600,
      fontFamily: "helvetica",
      headingFont: "helvetica",
      baseFontSize: 15,
      lineHeight: 1.6,
      headingColor: "#0f1e36",
      textColor: "#334155",
      accentColor: "#1d4ed8",
      linkColor: "#1e40af",
      footerColor: "#64748b",
    },
  },
  {
    id: "burgundy-cream",
    name: "Burgundy & Cream",
    description: "Editorial rose-tinted parchment with rich claret accents",
    theme: {
      canvasBg: "#faf6f2",
      cardBg: "#fffdfb",
      borderColor: "#eadcd5",
      borderWidth: 1,
      borderRadius: 14,
      containerWidth: 600,
      fontFamily: "georgia",
      headingFont: "georgia",
      baseFontSize: 16,
      lineHeight: 1.65,
      headingColor: "#2a1215",
      textColor: "#4a2b2e",
      accentColor: "#881337",
      linkColor: "#9f1239",
      footerColor: "#7d6164",
    },
  },
  {
    id: "plum-linen",
    name: "Plum & Linen",
    description: "Soft lavender linen canvas with aubergine typography",
    theme: {
      canvasBg: "#f8f5f8",
      cardBg: "#ffffff",
      borderColor: "#e7dce8",
      borderWidth: 1,
      borderRadius: 12,
      containerWidth: 600,
      fontFamily: "helvetica",
      headingFont: "georgia",
      baseFontSize: 16,
      lineHeight: 1.6,
      headingColor: "#26172b",
      textColor: "#433249",
      accentColor: "#7e22ce",
      linkColor: "#6b21a8",
      footerColor: "#7b6b80",
    },
  },
  {
    id: "obsidian-gold",
    name: "Obsidian & Gold",
    description: "Deep charcoal dark mode paired with warm amber gold",
    theme: {
      canvasBg: "#0d0e12",
      cardBg: "#16181f",
      borderColor: "#272a35",
      borderWidth: 1,
      borderRadius: 12,
      containerWidth: 600,
      fontFamily: "helvetica",
      headingFont: "helvetica",
      baseFontSize: 16,
      lineHeight: 1.6,
      headingColor: "#f9fafb",
      textColor: "#d1d5db",
      accentColor: "#d97706",
      linkColor: "#fbbf24",
      footerColor: "#9ca3af",
    },
  },
  {
    id: "crisp-studio",
    name: "Crisp Studio",
    description: "Cool neutral canvas with modern sans-serif type",
    theme: {
      canvasBg: "#f3f4f6",
      cardBg: "#ffffff",
      borderColor: "#e5e7eb",
      borderWidth: 1,
      borderRadius: 10,
      containerWidth: 600,
      fontFamily: "helvetica",
      headingFont: "helvetica",
      baseFontSize: 15,
      lineHeight: 1.6,
      headingColor: "#0f172a",
      textColor: "#334155",
      accentColor: "#0f172a",
      linkColor: "#2563eb",
      footerColor: "#64748b",
    },
  },
  {
    id: "warm-sand",
    name: "Warm Sand",
    description: "Sun-baked editorial palette with terracotta accents",
    theme: {
      canvasBg: "#f4efe6",
      cardBg: "#fffdf9",
      borderColor: "#e5dccb",
      borderWidth: 1,
      borderRadius: 14,
      containerWidth: 600,
      fontFamily: "georgia",
      headingFont: "georgia",
      baseFontSize: 16,
      lineHeight: 1.65,
      headingColor: "#292018",
      textColor: "#463a2e",
      accentColor: "#9a3412",
      linkColor: "#9a3412",
      footerColor: "#857666",
    },
  },
  {
    id: "slate-night",
    name: "Slate Night",
    description: "High-contrast dark email aesthetic with sky highlights",
    theme: {
      canvasBg: "#0b1120",
      cardBg: "#111827",
      borderColor: "#1f2937",
      borderWidth: 1,
      borderRadius: 12,
      containerWidth: 600,
      fontFamily: "helvetica",
      headingFont: "helvetica",
      baseFontSize: 16,
      lineHeight: 1.6,
      headingColor: "#f8fafc",
      textColor: "#cbd5e1",
      accentColor: "#38bdf8",
      linkColor: "#38bdf8",
      footerColor: "#94a3b8",
    },
  },
  {
    id: "forest-ink",
    name: "Forest Ink",
    description: "Botanical sage canvas with deep forest accents",
    theme: {
      canvasBg: "#eff3ef",
      cardBg: "#ffffff",
      borderColor: "#d8e2d8",
      borderWidth: 1,
      borderRadius: 12,
      containerWidth: 600,
      fontFamily: "helvetica",
      headingFont: "georgia",
      baseFontSize: 16,
      lineHeight: 1.6,
      headingColor: "#14261c",
      textColor: "#2d3b32",
      accentColor: "#166534",
      linkColor: "#166534",
      footerColor: "#65786b",
    },
  },
];

export interface BlockBase {
  id: string;
  bgColor?: string;
  paddingTop?: number;
  paddingBottom?: number;
  paddingX?: number;
}

export interface HeaderBlock extends BlockBase {
  type: "header";
  brandName: string;
  tagline: string;
  logoUrl: string;
  logoWidth: number;
  navLabel: string;
  navUrl: string;
  textColor?: string;
  align: Align;
  borderBottom: boolean;
}

export interface HeadingBlock extends BlockBase {
  type: "heading";
  text: string;
  level: "h1" | "h2" | "h3";
  fontSize?: number;
  color?: string;
  align: Align;
}

export interface TextBlock extends BlockBase {
  type: "text";
  html: string;
  fontSize?: number;
  lineHeight?: number;
  color?: string;
  align: Align;
}

export interface ImageBlock extends BlockBase {
  type: "image";
  src: string;
  alt: string;
  href: string;
  widthPct: number;
  borderRadius: number;
  align: Align;
  caption: string;
}

export interface ButtonBlock extends BlockBase {
  type: "button";
  label: string;
  href: string;
  buttonColor?: string;
  textColor: string;
  borderRadius: number;
  fontSize: number;
  paddingXBtn: number;
  paddingYBtn: number;
  fullWidth: boolean;
  align: Align;
}

export interface ColumnsBlock extends BlockBase {
  type: "columns";
  leftTitle: string;
  leftBody: string;
  leftImage: string;
  leftLinkLabel: string;
  leftLinkUrl: string;
  rightTitle: string;
  rightBody: string;
  rightImage: string;
  rightLinkLabel: string;
  rightLinkUrl: string;
  cardBg?: string;
  textColor?: string;
  borderRadius: number;
}

export interface CalloutBlock extends BlockBase {
  type: "callout";
  eyebrow: string;
  title: string;
  body: string;
  ctaLabel: string;
  ctaUrl: string;
  boxBg: string;
  borderColor: string;
  borderWidth: number;
  borderRadius: number;
  textColor?: string;
  align: Align;
}

export interface DividerBlock extends BlockBase {
  type: "divider";
  color: string;
  thickness: number;
  style: "solid" | "dashed" | "dotted";
  widthPct: number;
}

export interface SpacerBlock extends BlockBase {
  type: "spacer";
  height: number;
}

export interface SocialLinkItem {
  platform: string;
  url: string;
}

export interface SocialBlock extends BlockBase {
  type: "social";
  links: SocialLinkItem[];
  pillBg: string;
  textColor: string;
  align: Align;
}

export interface FooterBlock extends BlockBase {
  type: "footer";
  companyName: string;
  address: string;
  note: string;
  textColor?: string;
  align: Align;
}

export type EmailBlock =
  | HeaderBlock
  | HeadingBlock
  | TextBlock
  | ImageBlock
  | ButtonBlock
  | ColumnsBlock
  | CalloutBlock
  | DividerBlock
  | SpacerBlock
  | SocialBlock
  | FooterBlock;

export interface EmailBuilderDocument {
  version: 1;
  theme: EmailTheme;
  blocks: EmailBlock[];
}

export interface StarterTemplate {
  id: string;
  name: string;
  category: string;
  description: string;
  document: EmailBuilderDocument;
}

let blockSeq = 1;
export function newBlockId(prefix = "blk"): string {
  blockSeq += 1;
  return `${prefix}-${Date.now().toString(36)}-${blockSeq.toString(36)}`;
}

export function createDefaultBlock(
  type: EmailBlock["type"],
  theme: EmailTheme = DEFAULT_EMAIL_THEME
): EmailBlock {
  const id = newBlockId(type);
  switch (type) {
    case "header":
      return {
        id,
        type: "header",
        brandName: "MailCast Dispatch",
        tagline: "Weekly product & engineering notes",
        logoUrl: "",
        logoWidth: 36,
        navLabel: "Read online",
        navUrl: "https://example.com",
        align: "left",
        borderBottom: true,
        paddingTop: 22,
        paddingBottom: 18,
        paddingX: 32,
      };
    case "heading":
      return {
        id,
        type: "heading",
        text: "Headline goes here",
        level: "h1",
        fontSize: 28,
        align: "left",
        paddingTop: 20,
        paddingBottom: 8,
        paddingX: 32,
      };
    case "text":
      return {
        id,
        type: "text",
        html: "<p>Hi {{first_name}},</p><p>Write your story, announcement, or update here. Keep paragraphs concise and scannable so readers can jump straight to what matters.</p>",
        align: "left",
        paddingTop: 8,
        paddingBottom: 12,
        paddingX: 32,
      };
    case "image":
      return {
        id,
        type: "image",
        src: "",
        alt: "Featured email image",
        href: "",
        widthPct: 100,
        borderRadius: 10,
        align: "center",
        caption: "",
        paddingTop: 12,
        paddingBottom: 12,
        paddingX: 32,
      };
    case "button":
      return {
        id,
        type: "button",
        label: "Read the full story",
        href: "https://example.com",
        buttonColor: theme.accentColor,
        textColor: "#ffffff",
        borderRadius: 8,
        fontSize: 15,
        paddingXBtn: 24,
        paddingYBtn: 12,
        fullWidth: false,
        align: "left",
        paddingTop: 12,
        paddingBottom: 20,
        paddingX: 32,
      };
    case "columns":
      return {
        id,
        type: "columns",
        leftTitle: "01. What shipped",
        leftBody: "Highlight a major release, milestone, or insight in a crisp two-column grid.",
        leftImage: "",
        leftLinkLabel: "Explore feature",
        leftLinkUrl: "https://example.com",
        rightTitle: "02. Coming next",
        rightBody: "Give subscribers a preview of upcoming work or invite early feedback.",
        rightImage: "",
        rightLinkLabel: "Join the beta",
        rightLinkUrl: "https://example.com",
        cardBg: "#f7f6f2",
        borderRadius: 10,
        paddingTop: 12,
        paddingBottom: 16,
        paddingX: 32,
      };
    case "callout":
      return {
        id,
        type: "callout",
        eyebrow: "Spotlight",
        title: "Key takeaway for your readers",
        body: "Use a callout box to frame an important announcement, promo code, or quote so it stands out from body copy.",
        ctaLabel: "Claim access",
        ctaUrl: "https://example.com",
        boxBg: "#f7f6f2",
        borderColor: "#e2dfd7",
        borderWidth: 1,
        borderRadius: 10,
        align: "left",
        paddingTop: 12,
        paddingBottom: 16,
        paddingX: 32,
      };
    case "divider":
      return {
        id,
        type: "divider",
        color: "#e8e6e0",
        thickness: 1,
        style: "solid",
        widthPct: 100,
        paddingTop: 12,
        paddingBottom: 12,
        paddingX: 32,
      };
    case "spacer":
      return {
        id,
        type: "spacer",
        height: 24,
      };
    case "social":
      return {
        id,
        type: "social",
        links: [
          { platform: "Website", url: "https://example.com" },
          { platform: "X / Twitter", url: "https://x.com" },
          { platform: "LinkedIn", url: "https://linkedin.com" },
        ],
        pillBg: "#f4f3ef",
        textColor: "#2c2c2a",
        align: "center",
        paddingTop: 16,
        paddingBottom: 16,
        paddingX: 32,
      };
    case "footer":
      return {
        id,
        type: "footer",
        companyName: "MailCast Studio",
        address: "Sent with MailCast · 123 Editorial Way, San Francisco",
        note: "You are receiving this email because you subscribed to our updates.",
        align: "center",
        paddingTop: 20,
        paddingBottom: 24,
        paddingX: 32,
      };
  }
}

function presetTheme(id: string): EmailTheme {
  const found = EMAIL_THEME_PRESETS.find((p) => p.id === id);
  return found ? { ...found.theme } : { ...DEFAULT_EMAIL_THEME };
}

export const EMAIL_STARTER_TEMPLATES: StarterTemplate[] = [
  {
    id: "editorial-newsletter",
    name: "Editorial Newsletter",
    category: "Newsletter",
    description: "Header, lead story, 2-column highlights, CTA & clean footer",
    document: {
      version: 1,
      theme: { ...DEFAULT_EMAIL_THEME },
      blocks: [
        {
          ...createDefaultBlock("header"),
          id: "tpl-ed-header",
          brandName: "The Weekly Dispatch",
          tagline: "Issue #42 · Ideas worth sharing",
          navLabel: "Archive",
        } as HeaderBlock,
        {
          ...createDefaultBlock("heading"),
          id: "tpl-ed-h1",
          text: "Shipping faster with calm, focused design",
          level: "h1",
          fontSize: 30,
          paddingTop: 28,
        } as HeadingBlock,
        {
          ...createDefaultBlock("text"),
          id: "tpl-ed-t1",
          html: "<p>Hey {{first_name}},</p><p>This week we rebuilt our entire publishing workflow from the ground up. Below are the biggest lessons we learned along the way, plus two new tools you can try today.</p>",
        } as TextBlock,
        {
          ...createDefaultBlock("callout"),
          id: "tpl-ed-call",
          eyebrow: "Featured Note",
          title: "Early access is open for Q4",
          body: "Subscribers on this list get first priority to test our new visual studio and custom style presets.",
          ctaLabel: "Reserve your spot",
          ctaUrl: "https://example.com",
        } as CalloutBlock,
        {
          ...createDefaultBlock("columns"),
          id: "tpl-ed-cols",
        } as ColumnsBlock,
        {
          ...createDefaultBlock("button"),
          id: "tpl-ed-btn",
          label: "Read the full issue",
          align: "left",
        } as ButtonBlock,
        {
          ...createDefaultBlock("divider"),
          id: "tpl-ed-div",
        } as DividerBlock,
        {
          ...createDefaultBlock("footer"),
          id: "tpl-ed-foot",
        } as FooterBlock,
      ],
    },
  },
  {
    id: "curated-link-roundup",
    name: "Curated Link Roundup",
    category: "Newsletter",
    description: "Mocha & Clay digest with scannable links, spotlight quote & 2-col picks",
    document: {
      version: 1,
      theme: presetTheme("mocha-clay"),
      blocks: [
        {
          ...createDefaultBlock("header", presetTheme("mocha-clay")),
          id: "tpl-cr-header",
          brandName: "SUNDAY READER",
          tagline: "5 links, 1 deep dive · 3 min read",
          navLabel: "Web edition",
          borderBottom: true,
        } as HeaderBlock,
        {
          ...createDefaultBlock("heading", presetTheme("mocha-clay")),
          id: "tpl-cr-h1",
          text: "What captured our attention this week",
          level: "h1",
          fontSize: 28,
          paddingTop: 26,
        } as HeadingBlock,
        {
          ...createDefaultBlock("text", presetTheme("mocha-clay")),
          id: "tpl-cr-t1",
          html: "<p>Good morning {{first_name}},</p><p>Here are five thoughtful reads on independent publishing, calm software, and owning your audience.</p><ul><li><strong><a href=\"https://example.com\">Owning your mailing list</a></strong> — Why independent creators are moving back to self-hosted tools.</li><li><strong><a href=\"https://example.com\">Typography in the inbox</a></strong> — Simple hierarchy rules that double click-through rates.</li><li><strong><a href=\"https://example.com\">Automating welcome sequences</a></strong> — Turning signup forms into real conversations.</li></ul>",
        } as TextBlock,
        {
          ...createDefaultBlock("callout", presetTheme("mocha-clay")),
          id: "tpl-cr-call",
          eyebrow: "Editor's Pick",
          title: "Small teams, durable tools",
          body: "You do not need bloated enterprise software to write a crisp weekly note that readers genuinely look forward to opening.",
          ctaLabel: "Read the essay",
          ctaUrl: "https://example.com",
          boxBg: "#f9f5f0",
          borderColor: "#e7ddd2",
        } as CalloutBlock,
        {
          ...createDefaultBlock("columns", presetTheme("mocha-clay")),
          id: "tpl-cr-cols",
          leftTitle: "Tool of the Week",
          leftBody: "A lightweight CLI and visual block editor for composing clean HTML emails.",
          leftLinkLabel: "Check it out",
          rightTitle: "Reader Poll",
          rightBody: "Would you like more deep dives on workflow automation next month?",
          rightLinkLabel: "Vote in 1 click",
          cardBg: "#faf7f3",
        } as ColumnsBlock,
        {
          ...createDefaultBlock("footer", presetTheme("mocha-clay")),
          id: "tpl-cr-foot",
        } as FooterBlock,
      ],
    },
  },
  {
    id: "welcome-onboarding",
    name: "Welcome & Onboarding",
    category: "Automation",
    description: "Warm onboarding email ideal for form-submit & new-contact flows",
    document: {
      version: 1,
      theme: presetTheme("forest-minimal"),
      blocks: [
        {
          ...createDefaultBlock("header", presetTheme("forest-minimal")),
          id: "tpl-wo-header",
          brandName: "Welcome Aboard",
          tagline: "Getting started guide",
          navLabel: "Help center",
          align: "center",
        } as HeaderBlock,
        {
          ...createDefaultBlock("heading", presetTheme("forest-minimal")),
          id: "tpl-wo-h1",
          text: "Glad you're here, {{first_name}}",
          level: "h1",
          fontSize: 30,
          align: "center",
          paddingTop: 26,
        } as HeadingBlock,
        {
          ...createDefaultBlock("text", presetTheme("forest-minimal")),
          id: "tpl-wo-t1",
          html: "<p>Thanks for joining! Here is a quick walkthrough of what to expect over the next few days and two ways to get the most value right away.</p>",
          align: "center",
        } as TextBlock,
        {
          ...createDefaultBlock("columns", presetTheme("forest-minimal")),
          id: "tpl-wo-cols",
          leftTitle: "Step 1 · Explore",
          leftBody: "Browse our curated starter guides and save the resources relevant to your workflow.",
          leftLinkLabel: "Open starter kit",
          rightTitle: "Step 2 · Connect",
          rightBody: "Reply to this email or connect with us on Telegram for quick tips and updates.",
          rightLinkLabel: "Join channel",
          cardBg: "#f5f7f4",
        } as ColumnsBlock,
        {
          ...createDefaultBlock("button", presetTheme("forest-minimal")),
          id: "tpl-wo-btn",
          label: "Complete your setup",
          align: "center",
          buttonColor: "#3b6d53",
          borderRadius: 8,
        } as ButtonBlock,
        {
          ...createDefaultBlock("social", presetTheme("forest-minimal")),
          id: "tpl-wo-soc",
          pillBg: "#eef2ed",
          textColor: "#1c2e24",
        } as SocialBlock,
        {
          ...createDefaultBlock("footer", presetTheme("forest-minimal")),
          id: "tpl-wo-foot",
        } as FooterBlock,
      ],
    },
  },
  {
    id: "product-launch",
    name: "Product Launch",
    category: "Announcement",
    description: "Bold centered announcement with spotlight box & primary CTA",
    document: {
      version: 1,
      theme: presetTheme("crisp-studio"),
      blocks: [
        {
          ...createDefaultBlock("header", presetTheme("crisp-studio")),
          id: "tpl-pl-header",
          brandName: "Acme Product",
          tagline: "Release Notes",
          navLabel: "Changelog",
          align: "center",
        } as HeaderBlock,
        {
          ...createDefaultBlock("heading", presetTheme("crisp-studio")),
          id: "tpl-pl-h1",
          text: "Introducing Studio 2.0",
          level: "h1",
          fontSize: 32,
          align: "center",
          paddingTop: 28,
        } as HeadingBlock,
        {
          ...createDefaultBlock("text", presetTheme("crisp-studio")),
          id: "tpl-pl-t1",
          html: "<p>Hi {{first_name}},</p><p>Today we are rolling out our biggest update of the year—complete with drag-and-drop layouts, custom color themes, and mobile previews built right into your workflow.</p>",
          align: "center",
        } as TextBlock,
        {
          ...createDefaultBlock("button", presetTheme("crisp-studio")),
          id: "tpl-pl-btn",
          label: "Try Studio 2.0 now",
          align: "center",
          buttonColor: "#0f172a",
          borderRadius: 999,
          paddingXBtn: 28,
          paddingYBtn: 14,
        } as ButtonBlock,
        {
          ...createDefaultBlock("divider", presetTheme("crisp-studio")),
          id: "tpl-pl-div",
        } as DividerBlock,
        {
          ...createDefaultBlock("columns", presetTheme("crisp-studio")),
          id: "tpl-pl-cols",
          leftTitle: "Visual Styling",
          leftBody: "Customize canvas backgrounds, borders, fonts, and button radii in real time.",
          rightTitle: "Inbox Ready",
          rightBody: "Every block compiles to clean, inline-styled HTML tested for Gmail and Apple Mail.",
        } as ColumnsBlock,
        {
          ...createDefaultBlock("social", presetTheme("crisp-studio")),
          id: "tpl-pl-soc",
        } as SocialBlock,
        {
          ...createDefaultBlock("footer", presetTheme("crisp-studio")),
          id: "tpl-pl-foot",
        } as FooterBlock,
      ],
    },
  },
  {
    id: "weekly-changelog",
    name: "Weekly Changelog",
    category: "Product",
    description: "Nordic Cobalt release notes with highlights callout & feature cards",
    document: {
      version: 1,
      theme: presetTheme("nordic-cobalt"),
      blocks: [
        {
          ...createDefaultBlock("header", presetTheme("nordic-cobalt")),
          id: "tpl-wc-header",
          brandName: "SHIP LOG",
          tagline: "v2.4 · November Updates",
          navLabel: "Full release notes",
        } as HeaderBlock,
        {
          ...createDefaultBlock("heading", presetTheme("nordic-cobalt")),
          id: "tpl-wc-h1",
          text: "What's new in your workspace this week",
          level: "h1",
          fontSize: 27,
          paddingTop: 24,
        } as HeadingBlock,
        {
          ...createDefaultBlock("callout", presetTheme("nordic-cobalt")),
          id: "tpl-wc-call",
          eyebrow: "Headline Release",
          title: "Visual Workflow Automations + Telegram",
          body: "Connect signup forms, cron schedules, campaigns, and Telegram bots on a single drag-and-connect canvas.",
          ctaLabel: "Open Automations",
          ctaUrl: "https://example.com",
          boxBg: "#eef4fc",
          borderColor: "#cbdcf5",
        } as CalloutBlock,
        {
          ...createDefaultBlock("columns", presetTheme("nordic-cobalt")),
          id: "tpl-wc-cols",
          leftTitle: "12 Curated Themes",
          leftBody: "Instant color & typography palettes tuned for crisp inbox contrast.",
          leftLinkLabel: "Preview themes",
          rightTitle: "Campaign Linking",
          rightBody: "Attach any draft or sent newsletter directly inside an automation sequence.",
          rightLinkLabel: "Try it now",
          cardBg: "#f8fafd",
        } as ColumnsBlock,
        {
          ...createDefaultBlock("text", presetTheme("nordic-cobalt")),
          id: "tpl-wc-t2",
          html: "<p><strong>Smaller fixes:</strong> Faster mobile preview switching, improved CSV contact deduplication, and inline merge-tag autocomplete.</p>",
        } as TextBlock,
        {
          ...createDefaultBlock("footer", presetTheme("nordic-cobalt")),
          id: "tpl-wc-foot",
        } as FooterBlock,
      ],
    },
  },
  {
    id: "ecommerce-promo",
    name: "Commerce & Offer",
    category: "Promotion",
    description: "Burgundy & Cream showcase with promo callout & dual product cards",
    document: {
      version: 1,
      theme: presetTheme("burgundy-cream"),
      blocks: [
        {
          ...createDefaultBlock("header", presetTheme("burgundy-cream")),
          id: "tpl-ec-header",
          brandName: "ATELIER GOODS",
          tagline: "Seasonal Collection",
          navLabel: "Shop all",
          align: "center",
        } as HeaderBlock,
        {
          ...createDefaultBlock("heading", presetTheme("burgundy-cream")),
          id: "tpl-ec-h1",
          text: "Private early access starts tonight",
          level: "h1",
          fontSize: 30,
          align: "center",
          paddingTop: 26,
        } as HeadingBlock,
        {
          ...createDefaultBlock("text", presetTheme("burgundy-cream")),
          id: "tpl-ec-t1",
          html: "<p>Hi {{first_name}},</p><p>Before we open our seasonal release to the public, newsletter subscribers get 48-hour early access to limited small-batch pieces.</p>",
          align: "center",
        } as TextBlock,
        {
          ...createDefaultBlock("callout", presetTheme("burgundy-cream")),
          id: "tpl-ec-call",
          eyebrow: "Subscriber Code",
          title: "Enjoy 20% off with code INSIDER20",
          body: "Valid through Sunday midnight on all handcrafted desk & studio essentials.",
          ctaLabel: "Shop the collection",
          ctaUrl: "https://example.com",
          boxBg: "#f7efea",
          borderColor: "#e6d2c9",
          align: "center",
        } as CalloutBlock,
        {
          ...createDefaultBlock("columns", presetTheme("burgundy-cream")),
          id: "tpl-ec-cols",
          leftTitle: "Brass Desk Lamp",
          leftBody: "Machined solid brass with warm dimmable LED diffuser.",
          leftLinkLabel: "View piece",
          rightTitle: "Linen Notebook Set",
          rightBody: "Fountain-pen friendly 120gsm archival cream paper.",
          rightLinkLabel: "View piece",
          cardBg: "#faf4f0",
        } as ColumnsBlock,
        {
          ...createDefaultBlock("footer", presetTheme("burgundy-cream")),
          id: "tpl-ec-foot",
        } as FooterBlock,
      ],
    },
  },
  {
    id: "event-invite",
    name: "Event & Webinar Invite",
    category: "Event",
    description: "Slate & Amber invitation with schedule details, speakers & RSVP",
    document: {
      version: 1,
      theme: presetTheme("slate-amber"),
      blocks: [
        {
          ...createDefaultBlock("header", presetTheme("slate-amber")),
          id: "tpl-ev-header",
          brandName: "LIVE WORKSHOP",
          tagline: "Thursday · 11:00 AM EST",
          navLabel: "Add to calendar",
        } as HeaderBlock,
        {
          ...createDefaultBlock("heading", presetTheme("slate-amber")),
          id: "tpl-ev-h1",
          text: "Building high-converting email automations from scratch",
          level: "h1",
          fontSize: 28,
          paddingTop: 24,
        } as HeadingBlock,
        {
          ...createDefaultBlock("text", presetTheme("slate-amber")),
          id: "tpl-ev-t1",
          html: "<p>Hi {{first_name}},</p><p>Join us for a practical 45-minute live session where we design a welcome flow, connect signup forms, and wire Telegram alerts step by step.</p>",
        } as TextBlock,
        {
          ...createDefaultBlock("callout", presetTheme("slate-amber")),
          id: "tpl-ev-call",
          eyebrow: "Session Details",
          title: "Thursday, Dec 12 · 11:00 AM – 11:45 AM EST",
          body: "Live Q&A included. All registrants receive the replay recording and downloadable templates.",
          ctaLabel: "Save my seat",
          ctaUrl: "https://example.com",
          boxBg: "#fffbeb",
          borderColor: "#fde68a",
        } as CalloutBlock,
        {
          ...createDefaultBlock("columns", presetTheme("slate-amber")),
          id: "tpl-ev-cols",
          leftTitle: "Maya Chen",
          leftBody: "Lifecycle Strategist · Designing welcome journeys that convert.",
          leftLinkLabel: "",
          rightTitle: "David Okafor",
          rightBody: "Systems Engineer · Self-hosted deliverability & webhooks.",
          rightLinkLabel: "",
          cardBg: "#f8fafc",
        } as ColumnsBlock,
        {
          ...createDefaultBlock("footer", presetTheme("slate-amber")),
          id: "tpl-ev-foot",
        } as FooterBlock,
      ],
    },
  },
  {
    id: "founders-letter",
    name: "Founder's Letter",
    category: "Personal",
    description: "Warm, intimate text-first layout that reads like a personal note",
    document: {
      version: 1,
      theme: presetTheme("warm-sand"),
      blocks: [
        {
          ...createDefaultBlock("heading", presetTheme("warm-sand")),
          id: "tpl-fl-h1",
          text: "A quick note from our team",
          level: "h1",
          fontSize: 28,
          paddingTop: 32,
        } as HeadingBlock,
        {
          ...createDefaultBlock("text", presetTheme("warm-sand")),
          id: "tpl-fl-t1",
          html: "<p>Hi {{first_name}},</p><p>Thank you for being part of this journey over the past few months. When we started building this, our goal was simple: make sending thoughtful emails effortless without bloated software.</p><p>Hit reply anytime—I read every single response personally.</p><p>Warmly,<br/><strong>Alex &amp; the team</strong></p>",
        } as TextBlock,
        {
          ...createDefaultBlock("divider", presetTheme("warm-sand")),
          id: "tpl-fl-div",
          color: "#e5dccb",
        } as DividerBlock,
        {
          ...createDefaultBlock("footer", presetTheme("warm-sand")),
          id: "tpl-fl-foot",
        } as FooterBlock,
      ],
    },
  },
  {
    id: "dark-digest",
    name: "Midnight Briefing",
    category: "Dark Theme",
    description: "Sleek dark-slate theme with crisp sky-blue accents",
    document: {
      version: 1,
      theme: presetTheme("slate-night"),
      blocks: [
        {
          ...createDefaultBlock("header", presetTheme("slate-night")),
          id: "tpl-dk-header",
          brandName: "NIGHTLY BRIEF",
          tagline: "Curated tech & design links",
          navLabel: "View in browser",
          textColor: "#f8fafc",
        } as HeaderBlock,
        {
          ...createDefaultBlock("heading", presetTheme("slate-night")),
          id: "tpl-dk-h1",
          text: "Three signals shaping the week ahead",
          level: "h1",
          fontSize: 28,
          paddingTop: 24,
        } as HeadingBlock,
        {
          ...createDefaultBlock("callout", presetTheme("slate-night")),
          id: "tpl-dk-call",
          eyebrow: "Top Story",
          title: "Why email craft is having a renaissance",
          body: "Readers are fatigued by noisy feeds and returning to focused, well-designed newsletters.",
          ctaLabel: "Read essay",
          ctaUrl: "https://example.com",
          boxBg: "#1e293b",
          borderColor: "#334155",
          textColor: "#e2e8f0",
        } as CalloutBlock,
        {
          ...createDefaultBlock("button", presetTheme("slate-night")),
          id: "tpl-dk-btn",
          label: "Explore all links",
          buttonColor: "#38bdf8",
          textColor: "#0f172a",
          align: "left",
        } as ButtonBlock,
        {
          ...createDefaultBlock("footer", presetTheme("slate-night")),
          id: "tpl-dk-foot",
        } as FooterBlock,
      ],
    },
  },
  {
    id: "obsidian-drop",
    name: "Obsidian Gold Drop",
    category: "Dark Theme",
    description: "Luxury dark charcoal & amber gold layout for launches or VIP notes",
    document: {
      version: 1,
      theme: presetTheme("obsidian-gold"),
      blocks: [
        {
          ...createDefaultBlock("header", presetTheme("obsidian-gold")),
          id: "tpl-og-header",
          brandName: "STUDIO BLACK",
          tagline: "Member Dispatch",
          navLabel: "Archive",
          textColor: "#f9fafb",
        } as HeaderBlock,
        {
          ...createDefaultBlock("heading", presetTheme("obsidian-gold")),
          id: "tpl-og-h1",
          text: "Reserved for founding members",
          level: "h1",
          fontSize: 30,
          align: "center",
          paddingTop: 28,
        } as HeadingBlock,
        {
          ...createDefaultBlock("text", presetTheme("obsidian-gold")),
          id: "tpl-og-t1",
          html: "<p>Hello {{first_name}},</p><p>Your private invitation to our autumn workshop series is now live. Seats are capped to keep sessions hands-on.</p>",
          align: "center",
        } as TextBlock,
        {
          ...createDefaultBlock("button", presetTheme("obsidian-gold")),
          id: "tpl-og-btn",
          label: "Claim your invite",
          buttonColor: "#d97706",
          textColor: "#111827",
          align: "center",
          borderRadius: 6,
        } as ButtonBlock,
        {
          ...createDefaultBlock("footer", presetTheme("obsidian-gold")),
          id: "tpl-og-foot",
        } as FooterBlock,
      ],
    },
  },
  {
    id: "blank-canvas",
    name: "Blank Canvas",
    category: "Minimal",
    description: "Clean slate ready for your own blocks and styling",
    document: {
      version: 1,
      theme: { ...DEFAULT_EMAIL_THEME },
      blocks: [
        {
          ...createDefaultBlock("heading"),
          id: "tpl-blank-h1",
          text: "Your newsletter title",
          level: "h1",
        } as HeadingBlock,
        {
          ...createDefaultBlock("text"),
          id: "tpl-blank-t1",
          html: "<p>Hi {{first_name}},</p><p>Start adding blocks from the left panel or customize your email theme on the right.</p>",
        } as TextBlock,
      ],
    },
  },
];

const STATE_PREFIX = "<!--MAILCAST_STATE:";
const STATE_SUFFIX = "-->";

function toBase64Utf8(str: string): string {
  if (typeof Buffer !== "undefined") {
    return Buffer.from(str, "utf8").toString("base64");
  }
  const bytes = new TextEncoder().encode(str);
  let bin = "";
  bytes.forEach((b) => {
    bin += String.fromCharCode(b);
  });
  return btoa(bin);
}

function fromBase64Utf8(b64: string): string {
  if (typeof Buffer !== "undefined") {
    return Buffer.from(b64, "base64").toString("utf8");
  }
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export function stripBuilderStateComment(html: string): string {
  if (!html) return "";
  return html.replace(/<!--MAILCAST_STATE:[A-Za-z0-9+/=]+-->/g, "").trim();
}

export function extractBuilderDocument(html: string): EmailBuilderDocument | null {
  if (!html) return null;
  const match = html.match(/<!--MAILCAST_STATE:([A-Za-z0-9+/=]+)-->/);
  if (!match) return null;
  try {
    const parsed = JSON.parse(fromBase64Utf8(match[1])) as EmailBuilderDocument;
    if (
      parsed &&
      typeof parsed === "object" &&
      Array.isArray(parsed.blocks) &&
      parsed.theme
    ) {
      return {
        version: 1,
        theme: { ...DEFAULT_EMAIL_THEME, ...parsed.theme },
        blocks: parsed.blocks,
      };
    }
  } catch {
    return null;
  }
  return null;
}

function esc(s: string): string {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function safeHref(url: string): string {
  const trimmed = (url || "").trim();
  if (!trimmed) return "#";
  if (/^(https?:|mailto:|tel:|#|\{\{)/i.test(trimmed)) return esc(trimmed);
  return esc(`https://${trimmed}`);
}

function inlineTextStyles(html: string, theme: EmailTheme, textColor: string): string {
  return html
    .replace(/<p(?![^>]*\bstyle=)/gi, '<p style="margin:0 0 12px 0"')
    .replace(
      /<a(?![^>]*\bstyle=)/gi,
      `<a style="color:${esc(theme.linkColor || textColor)};text-decoration:underline;font-weight:600"`
    )
    .replace(/<ul(?![^>]*\bstyle=)/gi, '<ul style="margin:0 0 12px 0;padding-left:20px"')
    .replace(/<ol(?![^>]*\bstyle=)/gi, '<ol style="margin:0 0 12px 0;padding-left:20px"')
    .replace(/<li(?![^>]*\bstyle=)/gi, '<li style="margin:0 0 6px 0"');
}

function renderBlockHtml(block: EmailBlock, theme: EmailTheme): string {
  const bodyFont = getFontStack(theme.fontFamily);
  const headingFont = getFontStack(theme.headingFont);
  const pt = block.paddingTop ?? 12;
  const pb = block.paddingBottom ?? 12;
  const px = block.paddingX ?? 32;
  const bgStyle = block.bgColor ? `background-color:${esc(block.bgColor)};` : "";

  switch (block.type) {
    case "header": {
      const textColor = block.textColor || theme.headingColor;
      const borderStyle = block.borderBottom
        ? `border-bottom:1px solid ${esc(theme.borderColor)};`
        : "";
      const logoImg = block.logoUrl
        ? `<img src="${esc(block.logoUrl)}" alt="${esc(block.brandName)}" width="${block.logoWidth}" style="display:inline-block;vertical-align:middle;width:${block.logoWidth}px;height:auto;border-radius:6px;margin-right:10px"/>`
        : "";
      const navLink =
        block.navLabel && block.navUrl
          ? `<a href="${safeHref(block.navUrl)}" style="font-family:${bodyFont};font-size:12px;color:${esc(theme.footerColor)};text-decoration:underline;white-space:nowrap">${esc(block.navLabel)}</a>`
          : "";

      if (block.align === "center") {
        return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="${bgStyle}${borderStyle}">
  <tr>
    <td align="center" style="padding:${pt}px ${px}px ${pb}px ${px}px">
      ${logoImg ? `<div style="margin-bottom:8px">${logoImg}</div>` : ""}
      <div style="font-family:${headingFont};font-size:18px;font-weight:700;color:${esc(textColor)};line-height:1.3">${esc(block.brandName)}</div>
      ${block.tagline ? `<div style="font-family:${bodyFont};font-size:12px;color:${esc(theme.footerColor)};margin-top:3px">${esc(block.tagline)}</div>` : ""}
      ${navLink ? `<div style="margin-top:6px">${navLink}</div>` : ""}
    </td>
  </tr>
</table>`;
      }

      return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="${bgStyle}${borderStyle}">
  <tr>
    <td style="padding:${pt}px ${px}px ${pb}px ${px}px">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
        <tr>
          <td align="${block.align}" valign="middle">
            ${logoImg}<span style="font-family:${headingFont};font-size:18px;font-weight:700;color:${esc(textColor)};vertical-align:middle">${esc(block.brandName)}</span>
            ${block.tagline ? `<div style="font-family:${bodyFont};font-size:12px;color:${esc(theme.footerColor)};margin-top:3px">${esc(block.tagline)}</div>` : ""}
          </td>
          ${navLink ? `<td align="right" valign="middle">${navLink}</td>` : ""}
        </tr>
      </table>
    </td>
  </tr>
</table>`;
    }

    case "heading": {
      const color = block.color || theme.headingColor;
      const defaultSize = block.level === "h1" ? 28 : block.level === "h2" ? 22 : 18;
      const size = block.fontSize || defaultSize;
      const tag = block.level;
      return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="${bgStyle}">
  <tr>
    <td align="${block.align}" style="padding:${pt}px ${px}px ${pb}px ${px}px">
      <${tag} style="margin:0;font-family:${headingFont};font-size:${size}px;line-height:1.25;font-weight:700;color:${esc(color)};letter-spacing:-0.01em;text-align:${block.align}">${esc(block.text)}</${tag}>
    </td>
  </tr>
</table>`;
    }

    case "text": {
      const color = block.color || theme.textColor;
      const size = block.fontSize || theme.baseFontSize;
      const lh = block.lineHeight || theme.lineHeight;
      const content = inlineTextStyles(block.html || "", theme, color);
      return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="${bgStyle}">
  <tr>
    <td align="${block.align}" style="padding:${pt}px ${px}px ${pb}px ${px}px;font-family:${bodyFont};font-size:${size}px;line-height:${lh};color:${esc(color)};text-align:${block.align}">
      ${content}
    </td>
  </tr>
</table>`;
    }

    case "image": {
      if (!block.src) {
        return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="${bgStyle}">
  <tr>
    <td align="${block.align}" style="padding:${pt}px ${px}px ${pb}px ${px}px">
      <div style="background-color:#f3f2ee;border:1px dashed #d4d1c7;border-radius:${block.borderRadius}px;padding:32px 16px;text-align:center;font-family:${bodyFont};font-size:13px;color:#787774">
        Image placeholder — upload or select an image in the style panel
      </div>
    </td>
  </tr>
</table>`;
      }
      const imgTag = `<img src="${esc(block.src)}" alt="${esc(block.alt)}" style="display:block;width:${block.widthPct}%;max-width:100%;height:auto;border-radius:${block.borderRadius}px;border:0"/>`;
      const wrapped = block.href
        ? `<a href="${safeHref(block.href)}" style="text-decoration:none">${imgTag}</a>`
        : imgTag;
      return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="${bgStyle}">
  <tr>
    <td align="${block.align}" style="padding:${pt}px ${px}px ${pb}px ${px}px">
      ${wrapped}
      ${block.caption ? `<div style="margin-top:8px;font-family:${bodyFont};font-size:12px;color:${esc(theme.footerColor)};text-align:${block.align}">${esc(block.caption)}</div>` : ""}
    </td>
  </tr>
</table>`;
    }

    case "button": {
      const btnBg = block.buttonColor || theme.accentColor;
      const widthStyle = block.fullWidth ? "display:block;width:100%;text-align:center;" : "display:inline-block;";
      return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="${bgStyle}">
  <tr>
    <td align="${block.align}" style="padding:${pt}px ${px}px ${pb}px ${px}px">
      <a href="${safeHref(block.href)}" style="${widthStyle}background-color:${esc(btnBg)};color:${esc(block.textColor)};font-family:${bodyFont};font-size:${block.fontSize}px;font-weight:600;text-decoration:none;padding:${block.paddingYBtn}px ${block.paddingXBtn}px;border-radius:${block.borderRadius}px;line-height:1.2;box-sizing:border-box">${esc(block.label)}</a>
    </td>
  </tr>
</table>`;
    }

    case "columns": {
      const cardBg = block.cardBg || "#f7f6f2";
      const textColor = block.textColor || theme.textColor;
      const renderCol = (
        title: string,
        body: string,
        img: string,
        linkLabel: string,
        linkUrl: string
      ) => `<td width="48%" valign="top" style="background-color:${esc(cardBg)};border-radius:${block.borderRadius}px;padding:18px;border:1px solid ${esc(theme.borderColor)}">
        ${img ? `<img src="${esc(img)}" alt="${esc(title)}" style="display:block;width:100%;height:auto;border-radius:6px;margin-bottom:12px"/>` : ""}
        <div style="font-family:${headingFont};font-size:16px;font-weight:700;color:${esc(theme.headingColor)};margin-bottom:6px">${esc(title)}</div>
        <div style="font-family:${bodyFont};font-size:14px;line-height:1.55;color:${esc(textColor)};margin-bottom:${linkLabel ? "10px" : "0"}">${esc(body)}</div>
        ${linkLabel ? `<a href="${safeHref(linkUrl)}" style="font-family:${bodyFont};font-size:13px;font-weight:600;color:${esc(theme.linkColor)};text-decoration:underline">${esc(linkLabel)}</a>` : ""}
      </td>`;

      return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="${bgStyle}">
  <tr>
    <td style="padding:${pt}px ${px}px ${pb}px ${px}px">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
        <tr>
          ${renderCol(block.leftTitle, block.leftBody, block.leftImage, block.leftLinkLabel, block.leftLinkUrl)}
          <td width="4%" style="font-size:0;line-height:0">&nbsp;</td>
          ${renderCol(block.rightTitle, block.rightBody, block.rightImage, block.rightLinkLabel, block.rightLinkUrl)}
        </tr>
      </table>
    </td>
  </tr>
</table>`;
    }

    case "callout": {
      const textColor = block.textColor || theme.textColor;
      return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="${bgStyle}">
  <tr>
    <td style="padding:${pt}px ${px}px ${pb}px ${px}px">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:${esc(block.boxBg)};border:${block.borderWidth}px solid ${esc(block.borderColor)};border-radius:${block.borderRadius}px">
        <tr>
          <td align="${block.align}" style="padding:20px 22px;text-align:${block.align}">
            ${block.eyebrow ? `<div style="font-family:${bodyFont};font-size:11px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:${esc(theme.accentColor)};margin-bottom:6px">${esc(block.eyebrow)}</div>` : ""}
            ${block.title ? `<div style="font-family:${headingFont};font-size:19px;font-weight:700;color:${esc(theme.headingColor)};margin-bottom:8px;line-height:1.3">${esc(block.title)}</div>` : ""}
            ${block.body ? `<div style="font-family:${bodyFont};font-size:14px;line-height:1.6;color:${esc(textColor)}">${esc(block.body)}</div>` : ""}
            ${block.ctaLabel ? `<div style="margin-top:14px"><a href="${safeHref(block.ctaUrl)}" style="display:inline-block;background-color:${esc(theme.accentColor)};color:#ffffff;font-family:${bodyFont};font-size:13px;font-weight:600;text-decoration:none;padding:9px 16px;border-radius:6px">${esc(block.ctaLabel)}</a></div>` : ""}
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>`;
    }

    case "divider":
      return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="${bgStyle}">
  <tr>
    <td align="center" style="padding:${pt}px ${px}px ${pb}px ${px}px">
      <table role="presentation" width="${block.widthPct}%" cellpadding="0" cellspacing="0">
        <tr>
          <td style="border-top:${block.thickness}px ${block.style} ${esc(block.color)};font-size:0;line-height:0">&nbsp;</td>
        </tr>
      </table>
    </td>
  </tr>
</table>`;

    case "spacer":
      return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="${bgStyle}">
  <tr>
    <td style="height:${block.height}px;font-size:0;line-height:0">&nbsp;</td>
  </tr>
</table>`;

    case "social": {
      const items = block.links
        .filter((l) => l.platform.trim())
        .map(
          (l) =>
            `<a href="${safeHref(l.url)}" style="display:inline-block;margin:3px 4px;padding:6px 12px;background-color:${esc(block.pillBg)};color:${esc(block.textColor)};font-family:${bodyFont};font-size:12px;font-weight:600;text-decoration:none;border-radius:6px">${esc(l.platform)}</a>`
        )
        .join("");
      return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="${bgStyle}">
  <tr>
    <td align="${block.align}" style="padding:${pt}px ${px}px ${pb}px ${px}px">
      ${items}
    </td>
  </tr>
</table>`;
    }

    case "footer": {
      const color = block.textColor || theme.footerColor;
      return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="${bgStyle}border-top:1px solid ${esc(theme.borderColor)};">
  <tr>
    <td align="${block.align}" style="padding:${pt}px ${px}px ${pb}px ${px}px;font-family:${bodyFont};font-size:12px;line-height:1.6;color:${esc(color)};text-align:${block.align}">
      ${block.companyName ? `<div style="font-weight:600;margin-bottom:2px">${esc(block.companyName)}</div>` : ""}
      ${block.note ? `<div style="margin-bottom:4px">${esc(block.note)}</div>` : ""}
      ${block.address ? `<div>${esc(block.address)}</div>` : ""}
    </td>
  </tr>
</table>`;
    }
  }
}

export function compileEmailBuilderHtml(
  doc: EmailBuilderDocument,
  opts: { includeStateComment?: boolean } = {}
): string {
  const { theme, blocks } = doc;
  const bodyFont = getFontStack(theme.fontFamily);
  const innerBlocks = blocks.map((b) => renderBlockHtml(b, theme)).join("\n");

  const cardBorder =
    theme.borderWidth > 0
      ? `border:${theme.borderWidth}px solid ${esc(theme.borderColor)};`
      : "";

  const html = `<div data-mailcast-builder="1" style="margin:0;padding:28px 12px;background-color:${esc(theme.canvasBg)};font-family:${bodyFont};color:${esc(theme.textColor)}">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:${esc(theme.canvasBg)}">
    <tr>
      <td align="center">
        <table role="presentation" width="${theme.containerWidth}" cellpadding="0" cellspacing="0" style="max-width:${theme.containerWidth}px;width:100%;background-color:${esc(theme.cardBg)};${cardBorder}border-radius:${theme.borderRadius}px;overflow:hidden">
          <tr>
            <td style="padding:0">
              ${innerBlocks}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</div>`;

  if (!opts.includeStateComment) return html;
  const encoded = toBase64Utf8(JSON.stringify(doc));
  return `${html}\n${STATE_PREFIX}${encoded}${STATE_SUFFIX}`;
}
