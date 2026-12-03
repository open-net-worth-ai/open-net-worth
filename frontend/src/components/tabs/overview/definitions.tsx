// Overview v2 — WIDGET_DEFINITIONS: the one registry every widget instance's
// `defId` resolves against, whether the def is hand-built or one of the three
// Lucius-generated rows (`lux-ask`/`lux-html`) — see types.ts.
// Ported from the design handoff's `overview_v2b/app.jsx` WIDGET_DEFS array
// (`id` → `defId`; `source: [tabKey, tabLabel]` → `source: {tab, label}`).

import type { ReactElement } from 'react'
import { t } from '../../../i18n'
import type { WidgetDefinition, WidgetGroup, WidgetSettingSchema } from './types'
import type { PresetWidget } from './grid'
import { DEFAULT_NET_WORTH_RANGE, NET_WORTH_RANGES } from './widgets/netWorthRanges'
import {
  SERIES_PERIOD_OPTIONS,
  CATEGORIES_SETTING,
  TAGS_SETTING,
  TOTAL_PERIOD_OPTIONS,
  periodSetting,
} from './widgets/reportScope'

const icon = (paths: string, viewBox = '0 0 24 24'): ReactElement => (
  <svg
    width="17"
    height="17"
    viewBox={viewBox}
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    dangerouslySetInnerHTML={{ __html: paths }}
  />
)

export const WIDGET_GROUPS: WidgetGroup[] = [
  'Net worth',
  'Overview',
  'Cash flow',
  'Investing',
  'Planning',
  'Reports',
  'Content',
]

// The starter "Subscriptions" category's stable seed id (backend/models/category_defs.py).
const STARTER_SUBSCRIPTIONS_CATEGORY = 'cat_f2ff09940000'

// Text fields hold i18n KEYS here; WIDGET_DEFINITIONS below reads them in the current language.
const RAW_DEFINITIONS: WidgetDefinition[] = [
  // ── Net worth ──────────────────────────────────────────────────────────────
  {
    defId: 'hero',
    label: 'dashboard.def.hero.label',
    group: 'Net worth',
    dsize: 12,
    dh: 224,
    maxh: 336,
    desc: 'dashboard.def.hero.desc',
    title: 'dashboard.def.hero.title',
    shape: 'nw-headline',
    source: { tab: 'accounts', label: 'dashboard.source.accounts' },
    settings: [
      {
        key: 'chart',
        type: 'segment',
        label: 'dashboard.setting.chart',
        options: ['Trend', 'Composition'],
        default: 'Trend',
      },
      {
        key: 'range',
        type: 'segment',
        label: 'dashboard.setting.range',
        options: [...NET_WORTH_RANGES],
        default: DEFAULT_NET_WORTH_RANGE,
      },
    ],
    icon: icon('<path d="M3 17l5-5 4 3 8-8" /><path d="M16 7h4v4" />'),
  },
  {
    defId: 'networth-nums',
    label: 'dashboard.def.networth-nums.label',
    group: 'Net worth',
    dsize: 6,
    dh: 148,
    desc: 'dashboard.def.networth-nums.desc',
    title: 'dashboard.def.networth-nums.title',
    source: { tab: 'accounts', label: 'dashboard.source.accounts' },
    icon: icon('<path d="M4 7h7M4 12h10M4 17h6" /><path d="M17.5 15.5l2 2 3-3.5" />'),
  },
  {
    defId: 'networth-chart',
    label: 'dashboard.def.networth-chart.label',
    group: 'Net worth',
    dsize: 8,
    dh: 224,
    desc: 'dashboard.def.networth-chart.desc',
    title: 'dashboard.def.networth-chart.title',
    shape: 'nw-chart',
    source: { tab: 'accounts', label: 'dashboard.source.accounts' },
    settings: [
      {
        key: 'range',
        type: 'segment',
        label: 'dashboard.setting.range',
        options: [...NET_WORTH_RANGES],
        default: DEFAULT_NET_WORTH_RANGE,
      },
    ],
    icon: icon('<path d="M3 17l5-5 4 3 8-8" /><path d="M4 21h16" />'),
  },
  {
    defId: 'alloc',
    rows: { options: [5, 10, 'all'], default: 'all' },
    label: 'dashboard.def.alloc.label',
    group: 'Net worth',
    dsize: 4,
    dh: 260,
    desc: 'dashboard.def.alloc.desc',
    title: 'dashboard.def.alloc.title',
    shape: 'breakdown',
    source: { tab: 'accounts', label: 'dashboard.source.accounts' },
    icon: icon('<path d="M21 12A9 9 0 1 1 12 3" /><path d="M12 3a9 9 0 0 1 9 9h-9z" />'),
  },
  {
    defId: 'reach',
    rows: { options: [5, 10, 'all'], default: 'all' },
    label: 'dashboard.def.reach.label',
    group: 'Net worth',
    dsize: 4,
    dh: 220,
    desc: 'dashboard.def.reach.desc',
    title: 'dashboard.def.reach.title',
    shape: 'breakdown',
    source: { tab: 'accounts', label: 'dashboard.source.accounts' },
    icon: icon(
      '<rect x="4" y="5" width="16" height="3.4" rx="1.7" /><rect x="4" y="10.3" width="11" height="3.4" rx="1.7" /><rect x="4" y="15.6" width="7" height="3.4" rx="1.7" />',
    ),
  },
  {
    defId: 'venues',
    rows: { options: [5, 10, 'all'], default: 'all' },
    label: 'dashboard.def.venues.label',
    group: 'Net worth',
    dsize: 4,
    dh: 260,
    desc: 'dashboard.def.venues.desc',
    title: 'dashboard.def.venues.title',
    shape: 'breakdown',
    source: { tab: 'accounts', label: 'dashboard.source.accounts' },
    icon: icon(
      '<rect x="4" y="9" width="16" height="12" rx="1.5" /><path d="M8 21V5a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v16" /><line x1="11" y1="8" x2="13" y2="8" />',
    ),
  },
  // ── Overview ───────────────────────────────────────────────────────────────
  {
    defId: 'attention',
    rows: { options: [3, 5, 'all'], default: 'all' },
    label: 'dashboard.def.attention.label',
    group: 'Overview',
    dsize: 12,
    dh: 196,
    desc: 'dashboard.def.attention.desc',
    title: 'dashboard.def.attention.title',
    source: { tab: 'dashboard', label: 'dashboard.source.dashboard' },
    icon: icon('<path d="M12 3l10 18H2z" /><line x1="12" y1="10" x2="12" y2="14.5" />'),
  },
  {
    defId: 'briefing',
    label: 'dashboard.def.briefing.label',
    group: 'Overview',
    dsize: 6,
    dh: 196,
    prose: true,
    desc: 'dashboard.def.briefing.desc',
    title: 'dashboard.def.briefing.title',
    source: { tab: 'dashboard', label: 'dashboard.source.dashboard' },
    // The real Lucius brand mark (identity.tsx's `Spark`, also used by
    // `lux-ask` below) — this widget was using a generic 4-point diamond
    // instead of the actual Lucius sparkle.
    icon: icon(
      '<path d="M9.94 14.06A2 2 0 0 0 8.5 12.6l-5.4-1.4a.4.4 0 0 1 0-.78l5.4-1.4A2 2 0 0 0 9.94 7.6l1.4-5.4a.4.4 0 0 1 .78 0l1.4 5.4A2 2 0 0 0 14.96 9l5.4 1.4a.4.4 0 0 1 0 .78l-5.4 1.4a2 2 0 0 0-1.44 1.44l-1.4 5.4a.4.4 0 0 1-.78 0z" />',
    ),
  },
  {
    defId: 'lux-ask',
    label: 'dashboard.def.lux-ask.label',
    group: 'Overview',
    dsize: 6,
    dh: 196,
    prose: true,
    desc: 'dashboard.def.lux-ask.desc',
    title: 'dashboard.def.lux-ask.title',
    icon: icon(
      '<path d="M9.94 14.06A2 2 0 0 0 8.5 12.6l-5.4-1.4a.4.4 0 0 1 0-.78l5.4-1.4A2 2 0 0 0 9.94 7.6l1.4-5.4a.4.4 0 0 1 .78 0l1.4 5.4A2 2 0 0 0 14.96 9l5.4 1.4a.4.4 0 0 1 0 .78l-5.4 1.4a2 2 0 0 0-1.44 1.44l-1.4 5.4a.4.4 0 0 1-.78 0z" />',
    ),
  },
  {
    defId: 'summary',
    label: 'dashboard.def.summary.label',
    group: 'Overview',
    dsize: 4,
    dh: 128,
    prose: true,
    desc: 'dashboard.def.summary.desc',
    title: 'dashboard.def.summary.title',
    icon: icon(
      '<rect x="3.5" y="4.5" width="17" height="15" rx="2" /><line x1="7" y1="11" x2="14" y2="11" /><line x1="7" y1="14.5" x2="11" y2="14.5" />',
    ),
  },
  // ── Cash flow ──────────────────────────────────────────────────────────────
  {
    defId: 'upcoming',
    rows: { options: [5, 10, 15, 'all'], default: 10 },
    label: 'dashboard.def.upcoming.label',
    group: 'Cash flow',
    dsize: 6,
    dh: 196,
    desc: 'dashboard.def.upcoming.desc',
    title: 'dashboard.def.upcoming.title',
    source: { tab: 'commitments', label: 'dashboard.source.commitments' },
    icon: icon(
      '<rect x="3.5" y="5" width="17" height="15.5" rx="2" /><line x1="3.5" y1="9.5" x2="20.5" y2="9.5" /><line x1="8" y1="3" x2="8" y2="6.5" /><line x1="16" y1="3" x2="16" y2="6.5" />',
    ),
  },
  {
    defId: 'spending',
    rows: { options: [5, 10, 15, 'all'], default: 'all' },
    label: 'dashboard.def.spending.label',
    group: 'Cash flow',
    dsize: 6,
    dh: 168,
    desc: 'dashboard.def.spending.desc',
    title: 'dashboard.def.spending.title',
    source: { tab: 'plan', label: 'dashboard.source.plan' },
    icon: icon(
      '<rect x="4" y="5" width="16" height="3.4" rx="1.7" /><rect x="4" y="10.3" width="11" height="3.4" rx="1.7" /><rect x="4" y="15.6" width="7" height="3.4" rx="1.7" />',
    ),
  },
  {
    defId: 'cashflow',
    label: 'dashboard.def.cashflow.label',
    group: 'Cash flow',
    dsize: 4,
    dh: 112,
    prose: true,
    desc: 'dashboard.def.cashflow.desc',
    title: 'dashboard.def.cashflow.title',
    source: { tab: 'plan', label: 'dashboard.source.plan' },
    icon: icon('<path d="M4 8h13l-3-3" /><path d="M20 16H7l3 3" />'),
  },
  {
    defId: 'calendar',
    label: 'dashboard.def.calendar.label',
    group: 'Cash flow',
    dsize: 6,
    dh: 248,
    desc: 'dashboard.def.calendar.desc',
    title: 'dashboard.def.calendar.title',
    source: { tab: 'plan', label: 'dashboard.source.plan' },
    icon: icon(
      '<rect x="3.5" y="5" width="17" height="15.5" rx="2" /><line x1="3.5" y1="9.5" x2="20.5" y2="9.5" /><line x1="8" y1="3" x2="8" y2="6.5" /><line x1="16" y1="3" x2="16" y2="6.5" />',
    ),
  },
  {
    defId: 'recent-added-txns',
    rows: { options: [5, 10, 15, 25, 'all'], default: 10 },
    label: 'dashboard.def.recent-added-txns.label',
    group: 'Cash flow',
    dsize: 4,
    dh: 240,
    desc: 'dashboard.def.recent-added-txns.desc',
    title: 'dashboard.def.recent-added-txns.title',
    source: { tab: 'accounts', label: 'dashboard.source.accounts' },
    icon: icon(
      '<line x1="4" y1="7" x2="14" y2="7" /><line x1="4" y1="12" x2="14" y2="12" /><line x1="4" y1="17" x2="10" y2="17" /><circle cx="18" cy="17" r="3.2" /><line x1="18" y1="15.6" x2="18" y2="18.4" /><line x1="16.6" y1="17" x2="19.4" y2="17" />',
    ),
  },
  {
    defId: 'recent-txns',
    rows: { options: [5, 10, 15, 25, 'all'], default: 10 },
    label: 'dashboard.def.recent-txns.label',
    group: 'Cash flow',
    dsize: 4,
    dh: 240,
    desc: 'dashboard.def.recent-txns.desc',
    title: 'dashboard.def.recent-txns.title',
    source: { tab: 'accounts', label: 'dashboard.source.accounts' },
    icon: icon(
      '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3z" /><line x1="9" y1="8" x2="15" y2="8" /><line x1="9" y1="12" x2="15" y2="12" />',
    ),
  },
  {
    defId: 'category-txns',
    rows: { options: [5, 10, 15, 25, 'all'], default: 10 },
    label: 'dashboard.def.category-txns.label',
    group: 'Cash flow',
    dsize: 4,
    dh: 240,
    desc: 'dashboard.def.category-txns.desc',
    title: 'dashboard.def.category-txns.title',
    source: { tab: 'accounts', label: 'dashboard.source.accounts' },
    settings: [
      {
        key: 'categories',
        type: 'categoryIds',
        label: 'dashboard.setting.categories',
        default: [],
      },
    ],
    icon: icon(
      '<path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z" /><circle cx="7.5" cy="7.5" r="1.5" />',
    ),
  },
  {
    // Category transactions with a home: titled and preset to the starter Subscriptions
    // category. Its Categories setting still takes any others.
    defId: 'subscriptions',
    rows: { options: [5, 10, 15, 25, 'all'], default: 10 },
    label: 'dashboard.def.subscriptions.label',
    group: 'Cash flow',
    dsize: 4,
    dh: 240,
    desc: 'dashboard.def.subscriptions.desc',
    title: 'dashboard.def.subscriptions.title',
    source: { tab: 'accounts', label: 'dashboard.source.accounts' },
    settings: [
      {
        key: 'categories',
        type: 'categoryIds',
        label: 'dashboard.setting.categories',
        default: [STARTER_SUBSCRIPTIONS_CATEGORY],
        fallbackLabel: 'Subscriptions',
      },
    ],
    icon: icon(
      '<path d="M4 4v5h5" /><path d="M20 20v-5h-5" /><path d="M5 15a8 8 0 0 1 14-5" /><path d="M19 9a8 8 0 0 1-14 5" />',
    ),
  },
  // ── Investing ──────────────────────────────────────────────────────────────
  {
    defId: 'movers',
    rows: { options: [3, 5, 10, 'all'], default: 'all' },
    label: 'dashboard.def.movers.label',
    group: 'Investing',
    dsize: 6,
    dh: 168,
    desc: 'dashboard.def.movers.desc',
    title: 'dashboard.def.movers.title',
    source: { tab: 'investments', label: 'dashboard.source.investments' },
    icon: icon(
      '<path d="M4 15l4-4 3 3 5-6" /><path d="M13 8h3v3" /><line x1="4" y1="20" x2="20" y2="20" />',
    ),
  },
  {
    defId: 'fx',
    label: 'dashboard.def.fx.label',
    group: 'Investing',
    dsize: 4,
    dh: 112,
    desc: 'dashboard.def.fx.desc',
    title: 'dashboard.def.fx.title',
    source: { tab: 'investments', label: 'dashboard.source.investments' },
    settings: [{ key: 'pairs', type: 'pairs', label: 'dashboard.setting.watchPairs', default: [] }],
    icon: icon(
      '<circle cx="12" cy="12" r="9" /><path d="M3.5 9h17M3.5 15h17" /><path d="M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" />',
    ),
  },
  {
    defId: 'dividends',
    rows: { options: [3, 5, 10, 'all'], default: 'all' },
    label: 'dashboard.def.dividends.label',
    group: 'Investing',
    dsize: 6,
    dh: 140,
    desc: 'dashboard.def.dividends.desc',
    title: 'dashboard.def.dividends.title',
    source: { tab: 'investments', label: 'dashboard.source.investments' },
    icon: icon(
      '<ellipse cx="12" cy="6.5" rx="7" ry="3" /><path d="M5 6.5v6c0 1.7 3.1 3 7 3s7-1.3 7-3v-6" /><path d="M5 12.5v6c0 1.7 3.1 3 7 3s7-1.3 7-3v-6" />',
    ),
  },
  {
    defId: 'rep-treemap',
    label: 'dashboard.def.rep-treemap.label',
    group: 'Investing',
    dsize: 6,
    dh: 260,
    desc: 'dashboard.def.rep-treemap.desc',
    title: 'dashboard.def.rep-treemap.title',
    source: { tab: 'investments', label: 'dashboard.source.investments' },
    settings: [
      {
        key: 'group',
        type: 'segment',
        label: 'dashboard.setting.groupBy',
        options: ['Sector', 'Asset type', 'Account', 'None'],
        default: 'Sector',
      },
    ],
    icon: icon(
      '<rect x="3.5" y="3.5" width="10" height="10" rx="1.5" /><rect x="15.5" y="3.5" width="5" height="5" rx="1.5" /><rect x="15.5" y="10.5" width="5" height="10" rx="1.5" /><rect x="3.5" y="15.5" width="10" height="5" rx="1.5" />',
    ),
  },
  {
    defId: 'inv-drift',
    label: 'dashboard.def.inv-drift.label',
    group: 'Investing',
    dsize: 4,
    dh: 240,
    desc: 'dashboard.def.inv-drift.desc',
    title: 'dashboard.def.inv-drift.title',
    source: { tab: 'investments', label: 'dashboard.source.investments' },
    icon: icon(
      '<line x1="12" y1="4" x2="12" y2="20" /><rect x="6" y="7" width="10" height="3.2" rx="1.6" /><rect x="8" y="14" width="8" height="3.2" rx="1.6" />',
    ),
  },
  {
    defId: 'inv-perf',
    label: 'dashboard.def.inv-perf.label',
    group: 'Investing',
    dsize: 6,
    dh: 260,
    desc: 'dashboard.def.inv-perf.desc',
    title: 'dashboard.def.inv-perf.title',
    source: { tab: 'investments', label: 'dashboard.source.investments' },
    settings: [
      {
        key: 'range',
        type: 'segment',
        label: 'dashboard.setting.range',
        options: ['3M', '1Y', 'ALL'],
        default: '1Y',
      },
    ],
    icon: icon('<path d="M3 17l5-6 4 3 8-9" /><path d="M3 21l5-3 4 1 8-5" opacity=".5" />'),
  },
  {
    defId: 'inv-gains',
    rows: { options: [5, 10, 15, 'all'], default: 'all' },
    label: 'dashboard.def.inv-gains.label',
    group: 'Investing',
    dsize: 4,
    dh: 240,
    desc: 'dashboard.def.inv-gains.desc',
    title: 'dashboard.def.inv-gains.title',
    source: { tab: 'investments', label: 'dashboard.source.investments' },
    icon: icon('<path d="M4 15l4-4 3 3 5-6" /><path d="M13 8h3v3" />'),
  },
  {
    defId: 'inv-divfc',
    label: 'dashboard.def.inv-divfc.label',
    group: 'Investing',
    dsize: 6,
    dh: 220,
    desc: 'dashboard.def.inv-divfc.desc',
    title: 'dashboard.def.inv-divfc.title',
    source: { tab: 'investments', label: 'dashboard.source.investments' },
    icon: icon(
      '<rect x="4" y="12" width="3" height="8" rx="1" /><rect x="10.5" y="8" width="3" height="12" rx="1" /><rect x="17" y="5" width="3" height="15" rx="1" />',
    ),
  },
  // ── Planning ───────────────────────────────────────────────────────────────
  {
    defId: 'spending-pace',
    label: 'dashboard.def.spending-pace.label',
    group: 'Planning',
    dsize: 6,
    dh: 320,
    desc: 'dashboard.def.spending-pace.desc',
    title: 'dashboard.def.spending-pace.title',
    source: { tab: 'plan', label: 'dashboard.source.plan' },
    settings: [
      {
        key: 'categories',
        type: 'categories',
        label: 'dashboard.setting.categoriesToDisplay',
        default: [],
      },
    ],
    icon: icon(
      '<rect x="3" y="4" width="18" height="16" rx="2" /><path d="M7 8h10" /><path d="M7 12h10" /><path d="M7 16h5" />',
    ),
  },
  {
    defId: 'goals',
    rows: { options: [3, 5, 10, 'all'], default: 'all' },
    label: 'dashboard.def.goals.label',
    group: 'Planning',
    dsize: 4,
    dh: 168,
    desc: 'dashboard.def.goals.desc',
    title: 'dashboard.def.goals.title',
    source: { tab: 'plan', label: 'dashboard.source.plan' },
    icon: icon(
      '<circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="4" /><circle cx="12" cy="12" r=".6" fill="currentColor" />',
    ),
  },
  {
    defId: 'crossover',
    label: 'dashboard.def.crossover.label',
    group: 'Planning',
    dsize: 4,
    dh: 190,
    desc: 'dashboard.def.crossover.desc',
    title: 'dashboard.def.crossover.title',
    source: { tab: 'plan', label: 'dashboard.source.plan' },
    icon: icon('<path d="M3 18l7-7" /><path d="M3 6l18 12" />'),
  },
  {
    defId: 'plan-fire',
    label: 'dashboard.def.plan-fire.label',
    group: 'Planning',
    dsize: 6,
    dh: 280,
    desc: 'dashboard.def.plan-fire.desc',
    title: 'dashboard.def.plan-fire.title',
    source: { tab: 'plan', label: 'dashboard.source.outlook' },
    icon: icon('<path d="M12 3s5 4 5 9a5 5 0 0 1-10 0c0-1.6.6-3 1.4-4.2C9 9.5 12 8 12 3z" />'),
  },
  {
    defId: 'plan-runway',
    label: 'dashboard.def.plan-runway.label',
    group: 'Planning',
    dsize: 6,
    dh: 280,
    desc: 'dashboard.def.plan-runway.desc',
    title: 'dashboard.def.plan-runway.title',
    source: { tab: 'plan', label: 'dashboard.source.outlook' },
    icon: icon('<path d="M3 12h13l-3-3M3 12l3 3" /><line x1="20" y1="4" x2="20" y2="20" />'),
  },
  // ── Reports (chart-forward, YNAB Reflect / Monarch-style) ──────────────────
  {
    defId: 'rep-spendcat',
    rows: { options: [5, 10, 15, 'all'], default: 'all' },
    label: 'dashboard.def.rep-spendcat.label',
    group: 'Reports',
    dsize: 4,
    dh: 300,
    desc: 'dashboard.def.rep-spendcat.desc',
    title: 'dashboard.def.rep-spendcat.title',
    shape: 'breakdown',
    source: { tab: 'plan', label: 'dashboard.source.plan' },
    settings: [periodSetting(TOTAL_PERIOD_OPTIONS, 'This month'), CATEGORIES_SETTING, TAGS_SETTING],
    icon: icon('<path d="M21 12A9 9 0 1 1 12 3" /><path d="M12 3a9 9 0 0 1 9 9h-9z" />'),
  },
  {
    defId: 'rep-trends',
    label: 'dashboard.def.rep-trends.label',
    group: 'Reports',
    dsize: 6,
    dh: 240,
    desc: 'dashboard.def.rep-trends.desc',
    title: 'dashboard.def.rep-trends.title',
    source: { tab: 'plan', label: 'dashboard.source.plan' },
    settings: [periodSetting(SERIES_PERIOD_OPTIONS, '6 months'), CATEGORIES_SETTING, TAGS_SETTING],
    icon: icon(
      '<rect x="4" y="11" width="3.5" height="9" rx="1" /><rect x="10.2" y="6" width="3.5" height="14" rx="1" /><rect x="16.5" y="9" width="3.5" height="11" rx="1" />',
    ),
  },
  {
    defId: 'rep-incexp',
    label: 'dashboard.def.rep-incexp.label',
    group: 'Reports',
    dsize: 6,
    dh: 240,
    desc: 'dashboard.def.rep-incexp.desc',
    title: 'dashboard.def.rep-incexp.title',
    source: { tab: 'plan', label: 'dashboard.source.plan' },
    settings: [
      periodSetting(SERIES_PERIOD_OPTIONS, '6 months'),
      CATEGORIES_SETTING,
      TAGS_SETTING,
      {
        key: 'detail',
        type: 'segment',
        label: 'dashboard.setting.detail',
        options: ['Totals', 'By category'],
        default: 'Totals',
      },
    ],
    icon: icon(
      '<path d="M6 20V9" /><path d="M11 20V4" /><path d="M16 20v-7" /><path d="M21 20V8" />',
    ),
  },
  {
    defId: 'rep-table',
    label: 'dashboard.def.rep-table.label',
    group: 'Reports',
    dsize: 8,
    dh: 340,
    desc: 'dashboard.def.rep-table.desc',
    title: 'dashboard.def.rep-table.title',
    source: { tab: 'plan', label: 'dashboard.source.plan' },
    settings: [periodSetting(SERIES_PERIOD_OPTIONS, '6 months'), CATEGORIES_SETTING, TAGS_SETTING],
    icon: icon(
      '<rect x="3.5" y="4.5" width="17" height="15" rx="2" /><line x1="3.5" y1="9" x2="20.5" y2="9" /><line x1="9" y1="9" x2="9" y2="19.5" />',
    ),
  },
  {
    defId: 'rep-savings',
    label: 'dashboard.def.rep-savings.label',
    group: 'Reports',
    dsize: 3,
    dh: 188,
    desc: 'dashboard.def.rep-savings.desc',
    title: 'dashboard.def.rep-savings.title',
    source: { tab: 'plan', label: 'dashboard.source.plan' },
    // This month by default, sent as a period: the server's own default is the last complete
    // month, which read as "Oct" in November.
    settings: [periodSetting(TOTAL_PERIOD_OPTIONS, 'This month', true)],
    icon: icon('<path d="M4 14a8 8 0 0 1 16 0" /><path d="M12 14l4-3" />'),
  },
  {
    defId: 'rep-merchants',
    rows: { options: [5, 10, 15, 25, 'all'], default: 10 },
    label: 'dashboard.def.rep-merchants.label',
    group: 'Reports',
    dsize: 4,
    dh: 240,
    desc: 'dashboard.def.rep-merchants.desc',
    title: 'dashboard.def.rep-merchants.title',
    shape: 'breakdown',
    source: { tab: 'accounts', label: 'dashboard.source.accounts' },
    settings: [periodSetting(TOTAL_PERIOD_OPTIONS, 'This month'), CATEGORIES_SETTING, TAGS_SETTING],
    icon: icon(
      '<path d="M4 7h13l-1.5 8.5a2 2 0 0 1-2 1.5H7.5a2 2 0 0 1-2-1.5L4 7z" /><path d="M4 7L3 3" /><circle cx="8" cy="20" r="1" /><circle cx="15" cy="20" r="1" />',
    ),
  },
  {
    defId: 'rep-sankey',
    label: 'dashboard.def.rep-sankey.label',
    group: 'Reports',
    dsize: 6,
    dh: 400,
    desc: 'dashboard.def.rep-sankey.desc',
    title: 'dashboard.def.rep-sankey.title',
    source: { tab: 'plan', label: 'dashboard.source.plan' },
    settings: [periodSetting(TOTAL_PERIOD_OPTIONS, 'Last month'), CATEGORIES_SETTING, TAGS_SETTING],
    icon: icon(
      '<path d="M3 6c6 0 6 5 12 5s6-5 6-5" /><path d="M3 12c6 0 6 6 12 6" /><path d="M3 18h6" />',
    ),
  },
  // ── Content ────────────────────────────────────────────────────────────────
  {
    defId: 'text',
    label: 'dashboard.def.text.label',
    group: 'Content',
    dsize: 4,
    dh: 128,
    prose: true,
    desc: 'dashboard.def.text.desc',
    title: 'dashboard.def.text.title',
    icon: icon(
      '<line x1="5" y1="7" x2="19" y2="7" /><line x1="5" y1="12" x2="19" y2="12" /><line x1="5" y1="17" x2="13" y2="17" />',
    ),
  },
  {
    defId: 'image',
    label: 'dashboard.def.image.label',
    group: 'Content',
    dsize: 4,
    dh: 196,
    desc: 'dashboard.def.image.desc',
    title: 'dashboard.def.image.title',
    icon: icon(
      '<rect x="3.5" y="4.5" width="17" height="15" rx="2" /><circle cx="9" cy="10" r="1.6" /><path d="M3.5 17l5-5 3.5 3.5L16 11l4.5 4.5" />',
    ),
  },
  {
    defId: 'embed',
    label: 'dashboard.def.embed.label',
    group: 'Content',
    dsize: 6,
    dh: 252,
    desc: 'dashboard.def.embed.desc',
    title: 'dashboard.def.embed.title',
    settings: [{ key: 'url', type: 'url', label: 'dashboard.setting.sourceUrl', default: '' }],
    icon: icon(
      '<rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 8.5h18" /><path d="M9.5 12.5l-2.5 2.5 2.5 2.5M14.5 12.5l2.5 2.5-2.5 2.5" />',
    ),
  },
  // ── Lucius-generated (added via "Build with Lucius", not the normal picker) ─
  {
    defId: 'lux-coffee',
    label: 'dashboard.def.lux-coffee.label',
    group: 'Content',
    dsize: 6,
    dh: 168,
    prose: true,
    lucius: true,
    desc: 'dashboard.def.lux-coffee.desc',
    title: 'dashboard.def.lux-coffee.title',
  },
  {
    defId: 'lux-html',
    label: 'dashboard.def.lux-html.label',
    group: 'Content',
    dsize: 6,
    dh: 240,
    lucius: true,
    desc: 'dashboard.def.lux-html.desc',
    title: 'dashboard.def.lux-html.title',
  },
  // ── Tracking / Budgeting (hidden from the picker — the public demo layout places them) ──
  {
    defId: 'ins-debt',
    rows: { options: [5, 10, 'all'], default: 'all' },
    label: 'dashboard.def.ins-debt.label',
    group: 'Tracking',
    dsize: 6,
    dh: 240,
    hidden: true,
    desc: 'dashboard.def.ins-debt.desc',
    title: 'dashboard.def.ins-debt.title',
    source: { tab: 'accounts', label: 'dashboard.source.accounts' },
  },
  {
    defId: 'bud-vsactual',
    rows: { options: [5, 10, 15, 'all'], default: 10 },
    label: 'dashboard.def.bud-vsactual.label',
    group: 'Budgeting',
    dsize: 4,
    dh: 300,
    hidden: true,
    desc: 'dashboard.def.bud-vsactual.desc',
    title: 'dashboard.def.bud-vsactual.title',
    source: { tab: 'plan', label: 'dashboard.source.plan' },
  },
]

/** `obj` with each named field read through `t()` on every access (never at module load), so a
 *  def keeps one identity yet always reads in the current interface language. */
function translated<T extends object>(obj: T, fields: Array<keyof T>): T {
  const out = { ...obj }
  for (const f of fields) {
    const key = obj[f]
    if (typeof key === 'string') {
      Object.defineProperty(out, f, { get: () => t(key), enumerable: true, configurable: true })
    }
  }
  return out
}

function localizedDefinition(def: WidgetDefinition): WidgetDefinition {
  const out = translated(def, ['label', 'desc', 'title'])
  if (def.source) out.source = translated(def.source, ['label'])
  if (def.settings) {
    out.settings = def.settings.map((s) => translated<WidgetSettingSchema>(s, ['label']))
  }
  return out
}

export const WIDGET_DEFINITIONS: WidgetDefinition[] = RAW_DEFINITIONS.map(localizedDefinition)

/** How a widget group's name reads (the group value itself stays English: it is compared). */
export const WIDGET_GROUP_KEYS: Record<WidgetGroup, string> = {
  'Net worth': 'dashboard.group.netWorth',
  Overview: 'dashboard.group.overview',
  'Cash flow': 'dashboard.group.cashFlow',
  Investing: 'dashboard.group.investing',
  Planning: 'dashboard.group.planning',
  Reports: 'dashboard.group.reports',
  Content: 'dashboard.group.content',
  Tracking: 'dashboard.group.tracking',
  Budgeting: 'dashboard.group.budgeting',
}

export function findDefinition(defId: string): WidgetDefinition | undefined {
  return WIDGET_DEFINITIONS.find((d) => d.defId === defId)
}

/** Defs offered by the normal Add-widget picker — Lucius-generated and hidden
 * (Tracking/Budgeting demo) rows are excluded. */
export const PICKER_DEFINITIONS: WidgetDefinition[] = WIDGET_DEFINITIONS.filter(
  (d) => !d.lucius && !d.hidden,
)

// ── Preset views (seeded on first run) ──────────────────────────────────────
// Each line below is one row of 12 columns. Lucius's daily briefing is not seeded: a new
// book has little to brief on, and each note is a model call. It stays in Add widget.
export const PRESET_VIEWS: Array<{ name: string; widgets: PresetWidget[] }> = [
  {
    name: 'Overview',
    widgets: [
      'hero',
      'attention',
      { defId: 'upcoming', w: 6 },
      { defId: 'calendar', w: 6 },
      { defId: 'cashflow', w: 4 },
      { defId: 'recent-added-txns', w: 4 },
      { defId: 'subscriptions', w: 4 },
      { defId: 'alloc', w: 6 },
      { defId: 'venues', w: 6 },
    ],
  },
  {
    name: 'Reports',
    widgets: [
      { defId: 'rep-spendcat', w: 4 },
      { defId: 'rep-merchants', w: 4 },
      { defId: 'rep-savings', w: 4 },
      { defId: 'rep-trends', w: 6 },
      { defId: 'rep-incexp', w: 6 },
      { defId: 'rep-sankey', w: 12 },
    ],
  },
]
