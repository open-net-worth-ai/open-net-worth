// What each main screen's first-visit intro says: per step, a small copy of the screen, its
// title and the two reasons it is worth using; per screen, what the Lucius button asks.
// Assets has its own (assetsIntro.tsx), because its "Set up myself" also runs a tour.
import type { ReactNode } from 'react'
import type { MessageKey } from '../../i18n'
import {
  AccountsPreview,
  AutomationsPreview,
  BudgetPreview,
  CashFlowPreview,
  CommitmentsPreview,
  ConnectorsPreview,
  DashboardPreview,
  IntelPreview,
  InvestmentsPreview,
  OutlookPreview,
  SkillsPreview,
} from './IntroPreviews'

export type IntroScreen =
  | 'accounts'
  | 'plan'
  | 'plan-cashflow'
  | 'plan-outlook'
  | 'investments'
  | 'intel'
  | 'commitments'
  | 'dashboard'
  | 'automations'
  | 'skills'
  | 'connectors'

/** Interface text here is catalog KEYS, translated where the intro renders (ScreenIntro). */
export interface KeyedPoint {
  titleKey: MessageKey
  bodyKey: MessageKey
}

export interface KeyedIntroStep {
  titleKey: MessageKey
  hero?: ReactNode
  points: KeyedPoint[]
}

export interface KeyedTourStep {
  target: string
  titleKey: MessageKey
  bodyKey: MessageKey
}

export interface ScreenIntroConfig {
  /** What the user calls the screen, for "Walk me through my … screen" (a message to Lucius,
   *  so it stays as written). */
  name: string
  steps: KeyedIntroStep[]
  /** The message the Lucius button opens the chat with. */
  lucius: string
  /** The Lucius button's label, when "Set up with Lucius" doesn't fit (nothing to set up). */
  luciusLabelKey?: MessageKey
  /** The other button's label, when "Set up myself" doesn't fit. */
  secondaryLabelKey?: MessageKey
  /** Where "Set up myself" points on an EMPTY screen: its own way to add the first thing. A
   *  screen with nothing to add has none, and its other button just closes ("Got it"). */
  start?: KeyedTourStep
  /** On a screen that already holds data the buttons are "Got it" and "Walk me through it";
   *  a screen with something worth pointing at then names it here instead of "Got it". */
  filled?: { labelKey: MessageKey; start: KeyedTourStep }
}

// The picture is a small copy of the screen itself, so the title sits under it.
function screen(titleKey: MessageKey, hero: ReactNode, points: KeyedPoint[]): KeyedIntroStep {
  return { titleKey, hero, points }
}

/** Intros the owner turned off because the screen already says what they say (launch review
 *  2026-10-15). The configs stay, so one can come back by leaving this set. */
export const HIDDEN_INTROS: ReadonlySet<IntroScreen> = new Set<IntroScreen>([
  'dashboard',
  'plan-cashflow',
])

export const SCREEN_INTROS: Record<IntroScreen, ScreenIntroConfig> = {
  accounts: {
    name: 'Accounts',
    start: {
      target: 'setup-accounts',
      titleKey: 'onboarding.intro.accounts.start.title',
      bodyKey: 'onboarding.intro.accounts.start.body',
    },
    steps: [
      screen('onboarding.intro.accounts.title', <AccountsPreview />, [
        {
          titleKey: 'onboarding.intro.accounts.p1.title',
          bodyKey: 'onboarding.intro.accounts.p1.body',
        },
        {
          titleKey: 'onboarding.intro.accounts.p2.title',
          bodyKey: 'onboarding.intro.accounts.p2.body',
        },
      ]),
    ],
    lucius:
      'Help me set up my accounts: ask which banks, cards, brokerages and loans I have, add ' +
      'them, then help me bring in their transactions. I can also send you screenshots or ' +
      'statements to read them from. Ask me one thing at a time.',
  },
  // Plan is three tabs; each introduces itself the first time it is opened, never all three
  // at once over a tab the user can't see yet.
  plan: {
    name: 'Budget',
    start: {
      target: 'setup-plan',
      titleKey: 'onboarding.intro.plan.start.title',
      bodyKey: 'onboarding.intro.plan.start.body',
    },
    steps: [
      screen('onboarding.intro.plan.title', <BudgetPreview />, [
        {
          titleKey: 'onboarding.intro.plan.p1.title',
          bodyKey: 'onboarding.intro.plan.p1.body',
        },
        {
          titleKey: 'onboarding.intro.plan.p2.title',
          bodyKey: 'onboarding.intro.plan.p2.body',
        },
      ]),
    ],
    lucius:
      'Help me set up my budget: ask a few questions, pick the method that fits me (a quick ' +
      '50/30/20 check or zero-based), and set it up. Ask me one thing at a time.',
  },
  'plan-cashflow': {
    name: 'Cash Flow',
    steps: [
      screen('onboarding.intro.planCashflow.title', <CashFlowPreview />, [
        {
          titleKey: 'onboarding.intro.planCashflow.p1.title',
          bodyKey: 'onboarding.intro.planCashflow.p1.body',
        },
        {
          titleKey: 'onboarding.intro.planCashflow.p2.title',
          bodyKey: 'onboarding.intro.planCashflow.p2.body',
        },
      ]),
    ],
    lucius:
      'Help me set up my cash flow: ask what I earn each month and when it lands, and my ' +
      'regular bills and when they are due, then show me the weeks ahead. Ask me one thing at a time.',
  },
  'plan-outlook': {
    name: 'Outlook',
    start: {
      target: 'setup-outlook',
      titleKey: 'onboarding.intro.planOutlook.start.title',
      bodyKey: 'onboarding.intro.planOutlook.start.body',
    },
    steps: [
      screen('onboarding.intro.planOutlook.title', <OutlookPreview />, [
        {
          titleKey: 'onboarding.intro.planOutlook.p1.title',
          bodyKey: 'onboarding.intro.planOutlook.p1.body',
        },
        {
          titleKey: 'onboarding.intro.planOutlook.p2.title',
          bodyKey: 'onboarding.intro.planOutlook.p2.body',
        },
      ]),
    ],
    luciusLabelKey: 'onboarding.intro.planOutlook.luciusLabel',
    secondaryLabelKey: 'onboarding.intro.planOutlook.secondaryLabel',
    lucius:
      'On my Outlook, walk me through where I stand, then show me what retiring five years ' +
      'earlier would do. Move the sliders so I can see it.',
  },
  investments: {
    name: 'Investments',
    start: {
      target: 'setup-investments',
      titleKey: 'onboarding.intro.investments.start.title',
      bodyKey: 'onboarding.intro.investments.start.body',
    },
    steps: [
      screen('onboarding.intro.investments.title', <InvestmentsPreview />, [
        {
          titleKey: 'onboarding.intro.investments.p1.title',
          bodyKey: 'onboarding.intro.investments.p1.body',
        },
        {
          titleKey: 'onboarding.intro.investments.p2.title',
          bodyKey: 'onboarding.intro.investments.p2.body',
        },
      ]),
    ],
    lucius:
      'Help me add my investments: ask which brokers and holdings I have, add them, then tell ' +
      'me what stands out about my mix. If it is easier, I can send you a screenshot or ' +
      'statement instead of typing. Ask me one thing at a time.',
  },
  intel: {
    name: 'Intelligence',
    start: {
      target: 'setup-intel',
      titleKey: 'onboarding.intro.intel.start.title',
      bodyKey: 'onboarding.intro.intel.start.body',
    },
    steps: [
      screen('onboarding.intro.intel.title', <IntelPreview />, [
        {
          titleKey: 'onboarding.intro.intel.p1.title',
          bodyKey: 'onboarding.intro.intel.p1.body',
        },
        { titleKey: 'onboarding.intro.intel.p2.title', bodyKey: 'onboarding.intro.intel.p2.body' },
      ]),
    ],
    lucius:
      'Help me set up Intel: ask what I hold or want to follow, suggest what to watch, and ' +
      'set alerts that tell you what to do when they fire. Ask me one thing at a time.',
  },
  commitments: {
    name: 'Commitments',
    start: {
      target: 'setup-commitments',
      titleKey: 'onboarding.intro.commitments.start.title',
      bodyKey: 'onboarding.intro.commitments.start.body',
    },
    steps: [
      screen('onboarding.intro.commitments.title', <CommitmentsPreview />, [
        {
          titleKey: 'onboarding.intro.commitments.p1.title',
          bodyKey: 'onboarding.intro.commitments.p1.body',
        },
        {
          titleKey: 'onboarding.intro.commitments.p2.title',
          bodyKey: 'onboarding.intro.commitments.p2.body',
        },
      ]),
    ],
    lucius:
      'Help me plan my commitments: ask about big expenses, loans or goals coming up, add each ' +
      'with its date and amount, and show me how I will fund them. I can also send you a ' +
      'contract or payment schedule to read. Ask me one thing at a time.',
  },
  dashboard: {
    name: 'Dashboard',
    // Empty, there is nothing to arrange yet: Lucius sets up the accounts that fill it.
    filled: {
      labelKey: 'onboarding.intro.dashboard.filled.label',
      start: {
        target: 'setup-dashboard',
        titleKey: 'onboarding.intro.dashboard.filled.start.title',
        bodyKey: 'onboarding.intro.dashboard.filled.start.body',
      },
    },
    steps: [
      screen('onboarding.intro.dashboard.title', <DashboardPreview />, [
        {
          titleKey: 'onboarding.intro.dashboard.p1.title',
          bodyKey: 'onboarding.intro.dashboard.p1.body',
        },
        {
          titleKey: 'onboarding.intro.dashboard.p2.title',
          bodyKey: 'onboarding.intro.dashboard.p2.body',
        },
      ]),
    ],
    lucius:
      'My dashboard is empty. Help me get started: walk me through adding my accounts so it ' +
      'fills in. Ask me one thing at a time.',
  },
  automations: {
    name: 'Automations',
    // Its add button leads the header; pointing at it would only state the obvious.
    secondaryLabelKey: 'onboarding.intro.setUpMyself',
    steps: [
      screen('onboarding.intro.automations.title', <AutomationsPreview />, [
        {
          titleKey: 'onboarding.intro.automations.p1.title',
          bodyKey: 'onboarding.intro.automations.p1.body',
        },
        {
          titleKey: 'onboarding.intro.automations.p2.title',
          bodyKey: 'onboarding.intro.automations.p2.body',
        },
      ]),
    ],
    lucius:
      'Help me set up my first automation: ask what I want done on a schedule or when ' +
      'something happens, then create it. Ask me one thing at a time.',
  },
  skills: {
    name: 'Skills',
    // Its add button leads the header; pointing at it would only state the obvious.
    steps: [
      screen('onboarding.intro.skills.title', <SkillsPreview />, [
        {
          titleKey: 'onboarding.intro.skills.p1.title',
          bodyKey: 'onboarding.intro.skills.p1.body',
        },
        {
          titleKey: 'onboarding.intro.skills.p2.title',
          bodyKey: 'onboarding.intro.skills.p2.body',
        },
      ]),
    ],
    luciusLabelKey: 'onboarding.intro.skills.luciusLabel',
    secondaryLabelKey: 'onboarding.intro.skills.secondaryLabel',
    lucius:
      'Help me make my first skill: ask what I do often that you should do my way, then write ' +
      'it as a skill. Ask me one thing at a time.',
  },
  connectors: {
    name: 'Connectors',
    // Its add button leads the header; pointing at it would only state the obvious.
    secondaryLabelKey: 'onboarding.intro.setUpMyself',
    steps: [
      screen('onboarding.intro.connectors.title', <ConnectorsPreview />, [
        {
          titleKey: 'onboarding.intro.connectors.p1.title',
          bodyKey: 'onboarding.intro.connectors.p1.body',
        },
        {
          titleKey: 'onboarding.intro.connectors.p2.title',
          bodyKey: 'onboarding.intro.connectors.p2.body',
        },
      ]),
    ],
    lucius:
      'Help me choose connectors: ask what I want you to be able to do, like pull my bank ' +
      'transactions, message me on Telegram or search the web, then set up the ones that fit. ' +
      'Ask me one thing at a time.',
  },
}
