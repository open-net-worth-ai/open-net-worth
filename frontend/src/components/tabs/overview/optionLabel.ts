// A widget setting's options are stored VALUES ('Trend', '3M', 'This month'): the saved
// config and the server mapping compare them, so they stay English. This is only how one
// reads on screen; a value with no entry (a number, a custom value) shows as written.

import type { TFunction } from '../../../i18n'

const OPTION_KEYS: Record<string, string> = {
  Trend: 'dashboard.option.trend',
  Composition: 'dashboard.option.composition',
  Sector: 'dashboard.option.sector',
  'Asset type': 'dashboard.option.assetType',
  Account: 'dashboard.option.account',
  None: 'dashboard.option.none',
  Totals: 'dashboard.option.totals',
  'By category': 'dashboard.option.byCategory',
  '1M': 'dashboard.option.1m',
  '3M': 'dashboard.option.3m',
  '6M': 'dashboard.option.6m',
  YTD: 'dashboard.option.ytd',
  '1Y': 'dashboard.option.1y',
  '3Y': 'dashboard.option.3y',
  '5Y': 'dashboard.option.5y',
  All: 'dashboard.option.all',
  ALL: 'dashboard.option.allCaps',
  'This month': 'dashboard.option.thisMonth',
  'Last month': 'dashboard.option.lastMonth',
  '3 months': 'dashboard.option.3months',
  '6 months': 'dashboard.option.6months',
  '12 months': 'dashboard.option.12months',
  'This year': 'dashboard.option.thisYear',
  Custom: 'dashboard.option.custom',
}

/** How a stored setting option reads in the interface language. */
export function settingOptionLabel(t: TFunction, value: string | number): string {
  const key = typeof value === 'string' ? OPTION_KEYS[value] : undefined
  return key ? t(key) : String(value)
}
