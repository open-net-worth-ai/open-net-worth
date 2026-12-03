// Connector presets (P3-CONN-S3 catalog expansion). Thin, declarative adapters —
// NO bespoke per-provider feature code: a preset is just a set of field values the
// generic Email / Webhook config forms prefill. The user still enters their own
// credentials; the preset only spares them the host/port/URL-shape lookup.

export interface EmailPreset {
  key: string
  label: string
  imap_host: string
  imap_port: number
  smtp_host: string
  smtp_port: number
  /** How to get the app password this provider requires — numbered steps under the chips. */
  steps: EmailPresetStep[]
}

/** One setup step; `link` opens the provider's own page for that step in a new tab. */
export interface EmailPresetStep {
  /** Catalog key of the step text. */
  textKey: string
  link?: { labelKey: string; href: string }
}

// IMAP is uniformly port 993 (implicit TLS) across all four. SMTP submission is either
// 587 (STARTTLS) or 465 (implicit TLS) depending on the provider — both are genuinely
// secure (backend/connectors/email_out/channel.py handles either correctly), so this
// picks whichever each provider's own docs list as its primary/first-listed option;
// Gmail supports both equally but 587 keeps this list's story consistent (3 of 4 on
// 587) with the port field's own help text ("587 is the standard... almost every
// server"). All four refuse the account's normal password over IMAP/SMTP, so each preset
// carries the app-password steps with a direct link to the provider's own page.
export const EMAIL_PRESETS: EmailPreset[] = [
  {
    key: 'gmail',
    label: 'Gmail', // i18n-ignore — a provider name
    imap_host: 'imap.gmail.com',
    imap_port: 993,
    smtp_host: 'smtp.gmail.com',
    smtp_port: 587,
    steps: [
      {
        textKey: 'connectors.presets.gmailStep1',
        link: {
          labelKey: 'connectors.presets.openAppPasswords',
          href: 'https://myaccount.google.com/apppasswords',
        },
      },
      {
        textKey: 'connectors.presets.gmailStep2',
        link: {
          labelKey: 'connectors.presets.openGoogle2sv',
          href: 'https://myaccount.google.com/signinoptions/twosv',
        },
      },
    ],
  },
  {
    key: 'outlook',
    label: 'Outlook', // i18n-ignore — a provider name
    imap_host: 'outlook.office365.com',
    imap_port: 993,
    smtp_host: 'smtp-mail.outlook.com',
    smtp_port: 587,
    steps: [
      {
        textKey: 'connectors.presets.outlookStep1',
        link: {
          labelKey: 'connectors.presets.openAppPasswords',
          href: 'https://account.live.com/proofs/AppPassword',
        },
      },
      {
        textKey: 'connectors.presets.outlookStep2',
        link: {
          labelKey: 'connectors.presets.openMicrosoftSecurity',
          href: 'https://account.microsoft.com/security',
        },
      },
    ],
  },
  {
    key: 'icloud',
    label: 'iCloud', // i18n-ignore — a provider name
    imap_host: 'imap.mail.me.com',
    imap_port: 993,
    smtp_host: 'smtp.mail.me.com',
    smtp_port: 587,
    steps: [
      {
        textKey: 'connectors.presets.icloudStep1',
        link: {
          labelKey: 'connectors.presets.openAppleAccount',
          href: 'https://account.apple.com/account/manage',
        },
      },
    ],
  },
  {
    key: 'fastmail',
    label: 'Fastmail', // i18n-ignore — a provider name
    imap_host: 'imap.fastmail.com',
    imap_port: 993,
    smtp_host: 'smtp.fastmail.com',
    smtp_port: 465,
    steps: [
      {
        textKey: 'connectors.presets.fastmailStep1',
        link: {
          labelKey: 'connectors.presets.openFastmailSettings',
          href: 'https://app.fastmail.com/settings/security',
        },
      },
    ],
  },
]

export function emailPreset(key: string | undefined): EmailPreset | undefined {
  return EMAIL_PRESETS.find((p) => p.key === key)
}

export interface WebhookPreset {
  key: string
  label: string
  /** Placeholder URL shape shown in the URL field. */
  url_placeholder: string
  /** Catalog key of a short hint on where to get the URL. */
  noteKey: string
}

// Slack + Discord both accept a plain incoming-webhook POST with a JSON body, which
// is exactly what the webhook channel emits — so they are pure presets (URL shape +
// where-to-find-it), no custom transport.
export const WEBHOOK_PRESETS: WebhookPreset[] = [
  {
    key: 'slack',
    label: 'Slack', // i18n-ignore — a provider name
    url_placeholder: 'https://hooks.slack.com/services/T…/B…/…',
    noteKey: 'connectors.presets.slackNote',
  },
  {
    key: 'discord',
    label: 'Discord', // i18n-ignore — a provider name
    url_placeholder: 'https://discord.com/api/webhooks/…/…',
    noteKey: 'connectors.presets.discordNote',
  },
]

export function webhookPreset(key: string | undefined): WebhookPreset | undefined {
  return WEBHOOK_PRESETS.find((p) => p.key === key)
}
