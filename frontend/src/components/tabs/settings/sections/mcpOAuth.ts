// The OAuth path's data (flag mcp_oauth): the server status and what the page says about it.
// Components live in McpOAuthPanel.tsx and McpOAuthPane.tsx.
import { authFetch } from '../../../../api/client'
import { useCachedFetchState } from '../../../../state/queryCache'
import { t, type MessageKey, type TFunction } from '../../../../i18n'

export interface OAuthApp {
  grant_id: string
  name: string
  host: string
  scopes: string[]
  connected_at: string
  last_used_at: string | null
}

export interface OAuthClient {
  client_id: string
  name: string
  redirect_uris: string[]
  created_at: string
}

export interface OAuthStatus {
  available: boolean
  reasons: string[]
  public_url: string
  public_url_source: 'env' | 'stored'
  mcp_url: string
  apps: OAuthApp[]
  clients: OAuthClient[]
}

export const KEY = '/api/mcp/oauth'

/** Why OAuth isn't ready, by the server's reason code: message keys, translated where shown. */
export const REASONS: Record<string, MessageKey> = {
  flag_off: 'settings.mcp.reason.flagOff',
  no_public_url: 'settings.mcp.reason.noPublicUrl',
  invalid_public_url: 'settings.mcp.reason.invalidPublicUrl',
  no_password: 'settings.mcp.reason.noPassword',
  auth_disabled: 'settings.mcp.reason.authDisabled',
  loopback_trusted: 'settings.mcp.reason.loopbackTrusted',
  demo: 'settings.mcp.reason.demo',
  gateway: 'settings.mcp.reason.gateway',
  desktop: 'settings.mcp.reason.desktop',
}

async function loadStatus(): Promise<OAuthStatus | null> {
  const r = await authFetch(KEY)
  if (r.status === 404) return null
  if (!r.ok) throw new Error(String(r.status))
  return (await r.json()) as OAuthStatus
}

/** The OAuth server's status; ``null`` while the flag is off (the call answers 404). */
export function useOAuthStatus(): { status: OAuthStatus | null; refresh: () => void } {
  const { data, refresh } = useCachedFetchState<OAuthStatus | null>(KEY, loadStatus, {
    staleTime: 0,
  })
  return { status: data ?? null, refresh: () => void refresh() }
}

/** Reasons nothing on this instance's settings can fix: the path just isn't offered here. */
export const BLOCKERS = new Set(['demo', 'gateway', 'desktop'])

/** What the OAuth card says about its path. */
export function oauthState(
  status: OAuthStatus | null,
  tr: TFunction = t,
): { label: string; tone: 'good' | 'warn' } {
  if (!status) return { label: tr('settings.mcp.state.notSetUp'), tone: 'warn' }
  if (status.available) return { label: tr('settings.mcp.state.ready'), tone: 'good' }
  if (status.reasons.some((r) => BLOCKERS.has(r)))
    return { label: tr('settings.mcp.state.notAvailable'), tone: 'warn' }
  const steps = new Set(
    status.reasons.map((r) => (r === 'invalid_public_url' ? 'no_public_url' : r)),
  )
  const n = steps.size
  return { label: tr('settings.mcp.state.stepsLeft', { count: n }), tone: 'warn' }
}

const LOOPBACK = /^(127\.0\.0\.1|localhost|\[::1\])$/

/** The page's own address, when it is one the internet could reach: the owner is looking at it
 * in their address bar, so it is a safe suggestion. It is only ever saved by the owner's Save;
 * the server never takes its address from a request. */
export function suggestedPublicUrl(
  loc: Pick<Location, 'protocol' | 'hostname' | 'origin'> = window.location,
): string {
  return loc.protocol === 'https:' && !LOOPBACK.test(loc.hostname) ? loc.origin : ''
}
