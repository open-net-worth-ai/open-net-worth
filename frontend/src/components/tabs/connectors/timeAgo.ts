// Shared "N ago" formatter for connector status lines — every one of the 8 provider config
// sections used to define this identically; centralized here per the connectors-as-data-sources
// UI spec (Region 1) instead of staying duplicated eight times.
import { t as moduleT, type TFunction } from '../../../i18n'

/** `t`: the caller's `useT()`, so the line follows a language change. */
export function timeAgo(iso: string | null, t: TFunction = moduleT): string {
  if (!iso) return t('connectors.timeAgo.never')
  const ms = Date.now() - new Date(iso).getTime()
  if (Number.isNaN(ms)) return t('connectors.timeAgo.never')
  const mins = Math.floor(ms / 60000)
  if (mins < 1) return t('connectors.timeAgo.justNow')
  if (mins < 60) return t('connectors.timeAgo.minutes', { count: mins })
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return t('connectors.timeAgo.hours', { count: hrs })
  return t('connectors.timeAgo.days', { count: Math.floor(hrs / 24) })
}
