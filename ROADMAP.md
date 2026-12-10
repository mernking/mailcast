# MailCast Roadmap

MailCast is a self-hosted, single-operator workspace for newsletters and
automations. Email and Telegram ship today. The next phase expands delivery
to other inboxes — WhatsApp, Instagram, SMS, Snapchat, and TikTok — without
turning MailCast into a hosted service. Every channel stays optional,
Bring-Your-Own-Credentials, and disabled until the operator configures it.

## Principles

- **Self-hosted first.** MailCast runs on the operator's machine. No
  MailCast-operated cloud, relay, or account is required for any channel.
- **Official APIs only.** Each new channel uses the platform's official
  messaging/marketing API, the operator's own credentials, and the platform's
  consent rules. No scraping, no unofficial clients, no session hijacking.
- **Opt-in is mandatory.** A recipient is messaged on a channel only when
  they have explicitly opted in to that channel.
- **Fail soft.** A missing or misconfigured channel never crashes MailCast,
  matching how optional Supabase media storage behaves today: the channel
  reports itself unavailable and the rest of MailCast keeps working.
- **One audience model.** Contacts gain per-channel identifiers and
  per-channel consent state instead of separate lists per platform.

## Foundation (needed by every channel below)

- [ ] Channel registry: a shared sending interface (queue, retry, rate
      limit, delivery status, opt-out) that Email and Telegram migrate to,
      and each new channel implements.
- [ ] Per-channel contact identifiers: WhatsApp ID / phone number, Instagram
      scoped ID, SMS phone number, Snapchat user ID, TikTok user ID.
- [ ] Per-channel consent and opt-out records, independent of the email
      unsubscribe state.
- [ ] Channel credentials in the CLI config (`mailcast config`), stored
      server-side only, never exposed to the browser.
- [ ] Delivery receipts and failure reasons per channel, surfaced in
      campaign stats the same way email sends are today.

## Planned channels

### WhatsApp

- Meta WhatsApp Cloud API from the operator's own WhatsApp Business account.
- Template messages for outbound-initiated conversations (required by Meta
  outside the 24-hour customer-service window), plus free-form replies
  inside that window.
- **Requirements:** Meta developer app, WhatsApp Business account, a
  registered sender number, approved message templates, and per-channel
  opt-in. Conversation pricing is set by Meta, not by MailCast.
- Status: planned.

### Instagram

- Instagram Messaging API for Business/Creator accounts via the Meta Graph
  API.
- Sending is limited to people who have messaged the account first and
  within Meta's messaging windows; broadcast-style cold outreach is not
  offered.
- **Requirements:** connected Instagram professional account, Meta app
  review, and per-channel opt-in.
- Status: planned, after WhatsApp (shared Meta app/review work).

### SMS

- Operator-configured SMS provider (for example Twilio, Vonage/Nexmo, or a
  provider of the operator's choice) using the operator's own account and
  sender number/ID.
- **Requirements:** provider account, a sender number or alphanumeric ID
  registered for the destination country, and explicit SMS opt-in. Per-message
  carrier costs are paid by the operator to their provider.
- Status: planned. This is expected to be the first non-Meta channel because
  the provider APIs are stable and account setup is self-contained.

### Snapchat

- No general-purpose public API exists for sending marketing messages into
  Snapchat inboxes. Delivery is therefore limited to whatever Snapchat
  officially offers account holders (for example Snap Ads / Marketing API
  surfaces) where available, rather than direct inbox messaging.
- **Requirements:** Snap advertiser/marketing account approval, and
  adherence to Snap's advertising policies.
- Status: investigating — scoped to officially supported surfaces only.
  MailCast will not automate the Snapchat app or use unofficial clients.

### TikTok

- TikTok's official APIs cover posting, ads, and business messaging for
  approved business accounts; there is no general public API for sending
  promotional DMs to arbitrary users.
- Delivery is therefore limited to officially supported surfaces (for
  example approved Business Messaging / ads products) where the operator's
  account is eligible.
- **Requirements:** TikTok developer/business app approval and the
  platform's own eligibility rules.
- Status: investigating — scoped to officially supported surfaces only.
  MailCast will not automate the TikTok app or scrape users.

## Sequencing

1. Channel foundation (shared sending interface, consent model, CLI config).
2. SMS — first new channel, self-contained provider setup.
3. WhatsApp — Meta Cloud API, templates, and opt-in.
4. Instagram — reuses the Meta app and review from WhatsApp.
5. Snapchat and TikTok — only the officially supported surfaces remain in
   these items; anything without an official API stays out of scope.

## Out of scope

- Unofficial, scraped, or session-based automation of any platform.
- Cold outreach to people who have not opted in to the specific channel.
- A MailCast-operated sending service, relay, or subscriber database.
