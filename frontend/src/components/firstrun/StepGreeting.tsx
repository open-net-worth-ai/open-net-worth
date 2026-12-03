// First run, screen 00 — the greeting. Shown before anything is asked: what this is, what it
// costs (nothing — no account, no upload, no telemetry), and the two ways in. It is NOT a
// numbered step (design spec: three setup screens stay 1–3) — its only job is to route to
// "Set up" (the existing step 0), so it owns no state itself.
//
// Restoring a backup lives on the folder step (StepWelcome), after you have chosen where the
// book lives — owner decision 2026-10-03; a restore needs that folder first.

import { Button } from '../ui'
import { FirstRunMark } from './Mark'
import { useT, type MessageKey } from '../../i18n'

export interface StepGreetingProps {
  onSetup: () => void
  /** Behind an authenticating proxy: no local password, and the host owns where files live. */
  gatewayMode?: boolean
  /** Private Cloud already connected Open Net Worth AI: there is no model to choose. */
  managedAi?: boolean
}

const NEXT_STEPS: { titleKey: MessageKey; bodyKey: MessageKey }[] = [
  {
    // Leads with the DECISION. The folder is no longer a choice made here (it is the default
    // or ONW_ROOT), so promising "where your data lives" set up an expectation the screen
    // could not meet — it states the folder, it does not ask about it.
    titleKey: 'onboarding.greeting.next.currency.title',
    bodyKey: 'onboarding.greeting.next.currency.body',
  },
  {
    titleKey: 'onboarding.greeting.next.model.title',
    bodyKey: 'onboarding.greeting.next.model.body',
  },
  {
    titleKey: 'onboarding.greeting.next.password.title',
    bodyKey: 'onboarding.greeting.next.password.body',
  },
]

export function StepGreeting({
  onSetup,
  gatewayMode = false,
  managedAi = false,
}: StepGreetingProps) {
  const t = useT()
  const nextSteps: { titleKey: MessageKey; bodyKey: MessageKey }[] = managedAi
    ? [{ ...NEXT_STEPS[0]!, bodyKey: 'onboarding.greeting.next.currency.bodyShort' }]
    : gatewayMode
      ? [
          { ...NEXT_STEPS[0]!, bodyKey: 'onboarding.greeting.next.currency.bodyShort' },
          { ...NEXT_STEPS[1]!, bodyKey: 'onboarding.greeting.next.model.bodyGateway' },
        ]
      : NEXT_STEPS
  return (
    <div className="firstrun-greeting">
      <div className="firstrun-greeting__col firstrun-greeting__col--left">
        <FirstRunMark size="lg" />
        {/* No "Welcome" eyebrow here: it sets up "...to what?" and the headline answers a
            different question, so it reads as a fragment — and the mark above already
            names the app. Warmth belongs in the sentence below, not in a label. */}
        <h1 className="firstrun-headline" style={{ marginTop: 'var(--space-8)' }}>
          {t('onboarding.greeting.headline')}
        </h1>
        <p className="firstrun-lead" style={{ maxWidth: 428 }}>
          {t('onboarding.greeting.lead')}
        </p>

        <div className="firstrun-greeting__actions">
          <Button variant="primary" onClick={onSetup}>
            {t('onboarding.greeting.start')}
          </Button>
        </div>
      </div>

      <div className="firstrun-greeting__col firstrun-greeting__col--right">
        <div className="firstrun-eyebrow firstrun-eyebrow--muted">
          {t('onboarding.greeting.nextEyebrow')}
        </div>
        <div className="firstrun-next">
          {nextSteps.map((s, i) => (
            <div className="firstrun-next__item" key={s.titleKey}>
              <span className="firstrun-next__num">{String(i + 1).padStart(2, '0')}</span>
              <div>
                <div className="firstrun-next__title">{t(s.titleKey)}</div>
                <div className="firstrun-next__body">{t(s.bodyKey)}</div>
              </div>
            </div>
          ))}
        </div>
        <div className="firstrun-foot">
          <svg
            width="13"
            height="13"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <rect x="3" y="11" width="18" height="10" rx="2" />
            <path d="M7 11V7a5 5 0 0 1 10 0v4" />
          </svg>
          <span>
            {gatewayMode
              ? t('onboarding.greeting.privacyGateway')
              : t('onboarding.greeting.privacy')}
          </span>
        </div>
      </div>
    </div>
  )
}
