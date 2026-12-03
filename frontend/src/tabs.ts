// Shared tab ID constants — imported by router.tsx and RouterShell.tsx
// without creating a circular dependency.
import type { MessageKey } from './i18n'
import { translatedRecord } from './utils/translatedRecord'

export const TABS = [
  'lucius',
  'dashboard',
  'inbox',
  'investments',
  'accounts',
  'assets',
  'commitments',
  'plan',
  'intel',
  'skills',
  'automations',
  'build',
  'profile',
  'connectors',
  'settings',
  'help',
] as const

export type TabId = (typeof TABS)[number]

/**
 * What the phone's bottom bar can have selected.
 *
 * `MobileNavTarget = TabId | 'lucius'` is redundant (TabId includes 'lucius') and kept only
 * for the name: 'lucius' is the /lucius route on BOTH viewports now. On a phone that route
 * renders the full-screen LuciusMobile tab; on desktop it renders the two-pane Lucius home.
 * Same string, same route, different rendering — the `&& isMobile` guards at the read sites
 * pick the rendering, never a separate "chat open" state (retired 2026-09-05:
 * docs/adr/2026-09-05-phone-lucius-is-the-lucius-route.md).
 *
 * The point of the union is that the bar takes ONE selection value. It used to take an
 * (activeTab, luciusOpen) pair, and every consumer re-derived "…and Lucius isn't open".
 */
export type MobileNavTarget = TabId | 'lucius'

// 'inbox' is deliberately excluded from PRIMARY_TABS — it is hidden pending further
// work. Kept in TABS/TAB_* records so the route/component stay reachable by direct URL
// and typed lookups don't break; just not linked from any nav.
export const PRIMARY_TABS: TabId[] = [
  'lucius',
  'assets',
  'accounts',
  'plan',
  'investments',
  'intel',
  'commitments',
  'dashboard',
]

// 'profile' is deliberately absent: Profile is no longer a tab, it is the first SECTION of
// the Settings overlay (2026-08-05 redesign). The id stays in TABS so /profile keeps working
// as a direct URL — it opens Settings on that section.
// 'build' is likewise hidden from nav for now (2026-08-06) — same treatment as
// 'inbox' above: the route and component stay reachable at /build.
// 'help' is deliberately NOT here (owner, 2026-08-23). It briefly had a slot on the
// reasoning that a self-hosted app's users have nobody else to ask — but Help is a
// reference surface, not a place you work, and a permanent sidebar row is prime
// space that a destination has to earn. It stays fully reachable: the topbar Help
// control (RouterShell.tsx) opens it, and /help still routes directly.
//
// This array also drives the mobile "More" sheet's Manage group (MobileTabBar.tsx maps
// over CONFIG_TABS generically), so removing it here covers both surfaces at once.
export const CONFIG_TABS: TabId[] = ['automations', 'skills', 'connectors', 'settings']

export const TAB_LABELS: Record<TabId, string> = {
  lucius: 'Lucius',
  dashboard: 'Dashboard',
  inbox: 'Inbox',
  investments: 'Investments',
  accounts: 'Accounts',
  assets: 'Assets',
  commitments: 'Commitments',
  plan: 'Plan',
  intel: 'Intelligence',
  skills: 'Skills',
  automations: 'Automations',
  build: 'Build',
  profile: 'Profile',
  connectors: 'Connectors',
  settings: 'Settings',
  help: 'Help', // i18n-ignore — TAB_LABELS stays English (data-ctx-screen, ErrorBoundary labels)
}

export const TAB_DISPLAY_NAMES: Record<TabId, string> = { ...TAB_LABELS }

// List pages that read as a centred column (`.app-layout--narrow`), like a settings page —
// not the data tabs, whose tables and charts are built to use the width.
export const NARROW_TABS = new Set<TabId>(['automations', 'skills', 'inbox', 'connectors'])

export const SELF_HEADER_TABS = new Set<TabId>([
  'lucius',
  'intel',
  'profile',
  'commitments',
  'automations', // Automations v3 owns its handoff masthead; detail/list vary the subtitle.
  'inbox',
  'skills',
  'accounts', // Accounts redesign renders its own header (sidebar + overview/account)
  'assets', // Assets tab renders its own PageHeader (faithful port of the design handoff)
  'plan', // Plan redesign renders its own PageHeader (masthead + sub-tabs)
  'dashboard', // Overview v2 renders its own PageHeader (title/subtitle + Customize actions)
  'build',
  'connectors', // Connectors redesign renders its own two-tier masthead + sticky subrow
  'help', // Help Center renders its own title/masthead
])

/** Each tab's subtitle as a message key; a component renders `t(TAB_SUBTITLE_KEYS[tab])` so it
 *  follows a language change. */
export const TAB_SUBTITLE_KEYS: Record<TabId, MessageKey> = {
  lucius: 'shell.tabs.subtitle.lucius',
  dashboard: 'shell.tabs.subtitle.dashboard',
  inbox: 'shell.tabs.subtitle.inbox',
  investments: 'shell.tabs.subtitle.investments',
  accounts: 'shell.tabs.subtitle.accounts',
  assets: 'shell.tabs.subtitle.assets',
  commitments: 'shell.tabs.subtitle.commitments',
  plan: 'shell.tabs.subtitle.plan',
  intel: 'shell.tabs.subtitle.intel',
  skills: 'shell.tabs.subtitle.skills',
  automations: 'shell.tabs.subtitle.automations',
  build: 'shell.tabs.subtitle.build',
  profile: 'shell.tabs.subtitle.profile',
  connectors: 'shell.tabs.subtitle.connectors',
  settings: 'shell.tabs.subtitle.settings',
  help: 'shell.tabs.subtitle.help',
}

/** The same subtitles, translated when READ (never frozen at module load). */
export const TAB_SUBTITLES: Record<TabId, string> = translatedRecord(TAB_SUBTITLE_KEYS)
