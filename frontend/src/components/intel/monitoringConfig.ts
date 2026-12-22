// The Intel monitoring config (`global_config` on the watchlist store) — ONE type and ONE hook,
// shared by Settings › Intelligence (where every control lives) and the Intel tab (which reads
// the brief verbosity and the monitoring state). The hook writes through the same query-cache key
// the Intel tab polls, so a change in Settings shows on the tab without a refetch.
import { useCallback } from 'react'
import { authFetch } from '../../api/client'
import { invalidateQueryCache, setCachedQueryData, useQueryCache } from '../../state/queryCache'
import { fDuration } from '../../utils/format'
import { t } from '../../i18n'

export interface CrashThresholds {
  equity: number
  commodity: number
  crypto: number
}

export type OpinionLevel = 'information' | 'lean' | 'suggest'
export type BriefVerbosity = 1 | 2 | 3 | 4 | 5

export interface MonitoringConfig {
  price_check_interval_seconds: number
  news_scan_interval_seconds: number
  auto_scan_holdings?: boolean
  enabled: boolean
  notify_routes?: StoredRoutes
  search_budget?: number
  last_scan_at?: string | null
  last_price_check_at?: string | null
  web_search_enabled?: boolean
  news_freshness?: 'off' | 'balanced' | 'fast'
  outlet_feeds_enabled?: boolean
  crash_thresholds?: CrashThresholds
  spike_min_abs?: number
  spike_factor?: number
  // AI analysis on watched tickers (ADR 2026-09-27-watch-story-reads-and-opinion-level)
  explained_alerts_enabled?: boolean
  watch_reads_enabled?: boolean
  watch_reads_per_day?: number
  ai_opinion_level?: OpinionLevel
  holdings_brief_verbosity?: BriefVerbosity
  watchlist_brief_verbosity?: BriefVerbosity
  // The user's own words on what Intel should tell them (experiment: intel_delivery_decider)
  delivery_instructions?: string
}

export interface AlertChannel {
  id: string
  label: string
  available: boolean
}

// Channels the backend can send to but the Connectors screen offers no way to add
// (connectors/catalog.ts: webhook is "intentionally not an addable card"). Offering one that is
// not already set up would point the user at a setup screen that does not exist. An iPhone is
// paired from the phone itself (Settings → Notifications in the iOS app), never from here.
const NOT_ADDABLE = new Set(['webhook', 'phone_push'])

/** The channels worth showing: every one that works, plus an addable one to set up, plus any
 * `inUse` id (so a saved choice is never hidden) — never a dead end. */
export function visibleChannels(channels: AlertChannel[], inUse: string[] = []): AlertChannel[] {
  return channels.filter((c) => c.available || !NOT_ADDABLE.has(c.id) || inUse.includes(c.id))
}

// Where each kind of Intel update is ALSO sent (in-app is always on). `price_alerts` is only the
// default a NEW alert starts from — each alert saves its own channels. `lucius` (flag
// `notify_user`) is where Lucius and the app's own notices reach you; it is stored only once
// chosen, and until then follows the server's default. Mirrors backend/services/notify_routes.py.
export type NotifyKind = 'price_alerts' | 'watch_alerts' | 'news' | 'lucius'
export type NotifyRoutes = Record<NotifyKind, string[]>
// As stored, plus `chosen`: the alert kinds set while `lucius` is the main choice. A kind with no
// channels and not listed there follows `lucius`. Patching a kind to null makes it follow again.
export type StoredRoutes = Partial<Record<NotifyKind, string[] | null>> & { chosen?: string[] }

// The option lists below keep `label` / `sub` / `help` as GETTERS over i18n keys: read at
// render, so they follow the interface language without changing what their readers see.
const labelled = <T extends object>(base: T, keys: Record<string, string>) => {
  const out = { ...base }
  for (const [prop, key] of Object.entries(keys)) {
    Object.defineProperty(out, prop, { enumerable: true, get: () => t(key) })
  }
  return out
}

export const NOTIFY_KINDS = [
  labelled(
    { id: 'price_alerts' as NotifyKind },
    { label: 'intel.config.notify.priceAlerts', sub: 'intel.config.notify.priceAlertsSub' },
  ),
  labelled(
    { id: 'watch_alerts' as NotifyKind },
    { label: 'intel.config.notify.watchAlerts', sub: 'intel.config.notify.watchAlertsSub' },
  ),
  labelled(
    { id: 'news' as NotifyKind },
    { label: 'intel.config.notify.news', sub: 'intel.config.notify.newsSub' },
  ),
] as { id: NotifyKind; label: string; sub: string }[]

/** Whether an alert kind has no channels of its own, so it goes where `lucius` goes. */
export function followsMain(
  cfg: Pick<MonitoringConfig, 'notify_routes'> | null,
  kind: NotifyKind,
): boolean {
  const r = cfg?.notify_routes ?? {}
  return kind !== 'lucius' && !r[kind]?.length && !r.chosen?.includes(kind)
}

/** The routes to show. `main` is where the server says `lucius` reaches now, or undefined while
 *  flag `notify_user` is off: then each kind is just its stored list and nothing follows. */
export function notifyRoutes(
  cfg: Pick<MonitoringConfig, 'notify_routes'> | null,
  main?: string[],
): NotifyRoutes {
  const r = cfg?.notify_routes ?? {}
  const lucius = r.lucius ?? main ?? []
  const of = (kind: NotifyKind) => (main && followsMain(cfg, kind) ? lucius : (r[kind] ?? []))
  return {
    price_alerts: of('price_alerts'),
    watch_alerts: of('watch_alerts'),
    news: of('news'),
    lucius,
  }
}

// How far the AI's opinion goes (Settings › Intelligence) — the same three levels the backend
// checks (monitoring/ai_opinion.py).
export const OPINION_OPTIONS = [
  labelled(
    { value: 'information' as OpinionLevel },
    { label: 'intel.config.opinion.information', help: 'intel.config.opinion.informationHelp' },
  ),
  labelled(
    { value: 'lean' as OpinionLevel },
    { label: 'intel.config.opinion.lean', help: 'intel.config.opinion.leanHelp' },
  ),
  labelled(
    { value: 'suggest' as OpinionLevel },
    { label: 'intel.config.opinion.suggest', help: 'intel.config.opinion.suggestHelp' },
  ),
] as { value: OpinionLevel; label: string; help: string }[]

export const DEFAULT_CRASH: CrashThresholds = { equity: 12, commodity: 15, crypto: 25 }
export const PRICE_OPTS = [60, 300, 900, 1800]
export const NEWS_OPTS = [14400, 28800, 43200, 86400]

export const FRESHNESS_OPTS = [
  labelled({ value: 'off' as const }, { label: 'intel.config.freshness.off' }),
  labelled({ value: 'balanced' as const }, { label: 'intel.config.freshness.balanced' }),
  labelled({ value: 'fast' as const }, { label: 'intel.config.freshness.fast' }),
] as { value: 'off' | 'balanced' | 'fast'; label: string }[]

// A native <select> silently shows its first <option> when its value matches
// none — which would misrepresent a cadence set off-menu (e.g. 1h via Lucius).
// Surface the real value as an extra, sorted option so the control never lies.
export function intervalOptions(opts: number[], current: number) {
  const values = opts.includes(current) ? opts : [...opts, current].sort((a, b) => a - b)
  return values.map((v) => ({ value: String(v), label: fDuration(v) }))
}

/** The brief verbosity a config asks for, defaulting to 3 (the standard one-to-two lines). */
export function verbosityOf(
  cfg: Pick<MonitoringConfig, 'holdings_brief_verbosity' | 'watchlist_brief_verbosity'> | null,
  which: 'holdings' | 'watchlist',
): BriefVerbosity {
  const raw = which === 'holdings' ? cfg?.holdings_brief_verbosity : cfg?.watchlist_brief_verbosity
  return raw && raw >= 1 && raw <= 5 ? raw : 3
}

const WATCHLIST_KEY = '/api/watchlist'

interface WatchlistPayload {
  config: MonitoringConfig
  [key: string]: unknown
}

async function getJson<T>(url: string): Promise<T> {
  const response = await authFetch(url)
  if (!response.ok) throw new Error(String(response.status))
  return response.json()
}

// `notify_routes` is patched one kind at a time (the server merges), so it merges here too —
// replacing it would drop the other kinds, and would make an unchosen `lucius` look chosen.
function withConfig(changes: Partial<MonitoringConfig>) {
  return (prev: WatchlistPayload | undefined): WatchlistPayload => {
    const config = { ...(prev?.config ?? {}), ...changes } as MonitoringConfig
    if (changes.notify_routes) {
      const before = prev?.config?.notify_routes ?? {}
      const kinds = Object.keys(changes.notify_routes) as NotifyKind[]
      config.notify_routes = {
        ...before,
        ...changes.notify_routes,
        chosen: [
          ...(before.chosen ?? []).filter((k) => !kinds.includes(k as NotifyKind)),
          ...kinds.filter((k) => k !== 'lucius' && changes.notify_routes?.[k]),
        ],
      }
    }
    return { ...(prev ?? {}), config } as WatchlistPayload
  }
}

// What the server answers, or on a failed save exactly the config it started from. Merging it back would keep any
// `notify_routes` kind the snapshot lacked (an unchosen `lucius`), so the grid would show a
// choice the server never stored.
function replaceConfig(config: MonitoringConfig) {
  return (prev: WatchlistPayload | undefined): WatchlistPayload =>
    ({ ...(prev ?? {}), config }) as WatchlistPayload
}

interface AlertChannelsPayload {
  channels?: AlertChannel[]
  // Sent only while flag `notify_user` is on.
  lucius?: { chosen: boolean; channels: string[] }
}

const CHANNELS_KEY = '/api/alert-channels'

/** The config plus the alert channels, and a `patch` that updates optimistically, saves, and
 *  rolls back (returning false) when the save fails. */
export function useMonitoringConfig() {
  const watchlist = useQueryCache<WatchlistPayload>(
    WATCHLIST_KEY,
    () => getJson<WatchlistPayload>(WATCHLIST_KEY),
    { staleTime: 0 },
  )
  const channels = useQueryCache<AlertChannelsPayload>(
    CHANNELS_KEY,
    () => getJson<AlertChannelsPayload>(CHANNELS_KEY),
    { staleTime: 60_000 },
  )
  const cfg = watchlist.data?.config ?? null

  const patch = useCallback(
    async (changes: Partial<MonitoringConfig>): Promise<boolean> => {
      const before = watchlist.data?.config
      setCachedQueryData<WatchlistPayload>(WATCHLIST_KEY, withConfig(changes))
      try {
        const res = await authFetch('/api/watchlist/config', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(changes),
        })
        if (!res.ok) throw new Error(String(res.status))
        const saved = (await res.json()) as MonitoringConfig
        setCachedQueryData<WatchlistPayload>(WATCHLIST_KEY, replaceConfig(saved))
        if (changes.notify_routes && 'lucius' in changes.notify_routes)
          invalidateQueryCache(CHANNELS_KEY)
        return true
      } catch {
        if (before) setCachedQueryData<WatchlistPayload>(WATCHLIST_KEY, replaceConfig(before))
        return false
      }
    },
    [watchlist.data?.config],
  )

  const lucius = channels.data?.lucius
  return {
    cfg,
    channels: channels.data?.channels ?? [],
    // Whether the server offers the `lucius` row (flag `notify_user`), and where it reaches
    // before any choice is stored.
    luciusOn: lucius !== undefined,
    luciusDefault: lucius?.channels ?? [],
    loading: watchlist.initialLoading && !cfg,
    patch,
  }
}
