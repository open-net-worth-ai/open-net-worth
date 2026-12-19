// Where one price alert goes when it fires. The alert SAVES its own channel ids (ADR
// 2026-09-30-notification-channels-per-kind-and-per-alert) — nothing here follows another
// setting, except an alert that FOLLOWS Settings' price-alert row (flag `notify_user`); with the
// flag off that row is only the default a new alert starts from. The in-app
// Intel story is written for every alert, so it is never a choice here.
import { authFetch } from '../../../api/client'
import { t } from '../../../i18n'
import { useQueryCache } from '../../../state/queryCache'
import { notifyRoutes, visibleChannels } from '../monitoringConfig'
import type { AlertChannel, MonitoringConfig } from '../monitoringConfig'

export interface AlertRouting {
  channels: AlertChannel[]
  /** Settings' price-alert default: the channels a NEW alert starts with. */
  defaults: string[]
  /** An alert can follow Settings instead of owning its channels (flag `notify_user`). */
  canFollow?: boolean
}

/** The `<select>` value for "follow Settings": never a channel key. */
export const FOLLOW = '__follow'

export interface Route {
  /** Channels this alert will reach. */
  live: string[]
  /** Channels it is set to reach that are off or removed — skipped. */
  off: string[]
}

export interface NotifyOption {
  value: string
  label: string
  disabled?: boolean
}

const titleCase = (id: string) => id.charAt(0).toUpperCase() + id.slice(1)

export const joinNames = (names: string[]) => names.join(' + ')

/** A channel set's `<select>` value: ids in the connector list's order, so one set has one key. */
export function channelKey(ids: string[], r?: AlertRouting): string {
  const order = r?.channels.map((c) => c.id) ?? []
  const rank = (id: string) => (order.includes(id) ? order.indexOf(id) : order.length)
  return [...new Set(ids)].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b)).join(',')
}

export const keyToChannels = (key: string): string[] => (key ? key.split(',') : [])

export function resolveRoute(ids: string[], r: AlertRouting | undefined): Route {
  const byId = new Map((r?.channels ?? []).map((c) => [c.id, c]))
  const route: Route = { live: [], off: [] }
  for (const id of ids) {
    const ch = byId.get(id)
    if (!r) route.live.push(titleCase(id))
    else (ch?.available ? route.live : route.off).push(ch?.label ?? titleCase(id))
  }
  return route
}

function comboLabel(ids: string[], r: AlertRouting | undefined): string {
  if (!ids.length) return t('intel.priceAlerts.route.inAppOnly')
  const { live, off } = resolveRoute(ids, r)
  const names = [...live, ...off.map((name) => t('intel.priceAlerts.route.offName', { name }))]
  return t('intel.priceAlerts.route.inAppPlus', { names: joinNames(names) })
}

/** Every combination of the channels that are set up (In-app only, + Telegram, + Email,
 * + Telegram + Email, …), plus the alert's saved set when it names a channel that is off —
 * so the form always shows exactly what is saved. */
export function notifyOptions(r: AlertRouting | undefined, saved: string[]): NotifyOption[] {
  const ready = (r?.channels ?? []).filter((c) => c.available).map((c) => c.id)
  const combos: string[][] = [[]]
  for (const id of ready) combos.push(...combos.map((c) => [...c, id]))
  combos.sort((a, b) => a.length - b.length)
  const keys = combos.map((c) => channelKey(c, r))
  const savedKey = channelKey(saved, r)
  if (!keys.includes(savedKey)) keys.push(savedKey)
  const opts: NotifyOption[] = keys.map((k) => ({
    value: k,
    label: comboLabel(keyToChannels(k), r),
  }))
  if (r?.canFollow)
    opts.unshift({
      value: FOLLOW,
      label: t('intel.priceAlerts.route.follow', { route: comboLabel(r.defaults, r) }),
    })
  const missing = visibleChannels(r?.channels ?? [], saved).filter((c) => !c.available)
  if (missing.length) {
    opts.push({
      value: '__setup',
      label: t('intel.priceAlerts.route.setUp', { names: joinNames(missing.map((c) => c.label)) }),
      disabled: true,
    })
  }
  return opts
}

/** One line for the field's help: what this choice does right now. */
export function routeHelp(ids: string[], r: AlertRouting | undefined): string {
  if (!ids.length) return t('intel.priceAlerts.route.helpNone')
  const { live, off } = resolveRoute(ids, r)
  const skipped = off.length
    ? ' ' +
      t(
        off.length > 1
          ? 'intel.priceAlerts.route.helpSkippedMany'
          : 'intel.priceAlerts.route.helpSkippedOne',
        { names: joinNames(off) },
      )
    : ''
  if (!live.length) return t('intel.priceAlerts.route.helpOnlyIntel') + skipped
  return t('intel.priceAlerts.route.helpLive', { names: joinNames(live) }) + skipped
}

/** The alert row's summary of where it goes. */
export function routeSummary(ids: string[], r: AlertRouting | undefined): string {
  if (!ids.length) return t('intel.priceAlerts.route.inAppOnly')
  const { live } = resolveRoute(ids, r)
  if (!live.length) return t('intel.priceAlerts.route.inAppOnlyOff')
  return t('intel.priceAlerts.route.inAppPlus', { names: joinNames(live) })
}

async function fetchRouting(): Promise<AlertRouting> {
  const [ch, wl] = await Promise.all([
    authFetch('/api/alert-channels'),
    authFetch('/api/watchlist'),
  ])
  if (!ch.ok || !wl.ok) throw new Error('alert routing unavailable')
  const sent = (await ch.json()) as {
    channels?: AlertChannel[]
    lucius?: { channels: string[] }
  }
  const cfg = ((await wl.json()) as { config?: MonitoringConfig }).config ?? null
  return {
    channels: sent.channels ?? [],
    defaults: notifyRoutes(cfg, sent.lucius?.channels).price_alerts,
    canFollow: sent.lucius !== undefined,
  }
}

export function useAlertRouting(): AlertRouting | undefined {
  return useQueryCache<AlertRouting>('intel:alert-routing', fetchRouting, { staleTime: 0 }).data
}
