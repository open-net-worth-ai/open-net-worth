// Merchant logos beside transactions, and keeping the whole logo set on the server (Settings →
// Appearance). The server matches payee names to brands itself; the browser only asks it.
import { setCachedQueryData, useQueryCache } from '../state/queryCache'
import { authFetch } from './client'

const MAP_KEY = '/api/merchant-logos'
const SET_KEY = '/api/config/logo-set'

interface MerchantLogoMap {
  payees: Record<string, string>
}

export interface LogoSet {
  keep_all: boolean
  state: 'idle' | 'downloading' | 'ready' | 'failed'
  error: string | null
  files: number | null
  bytes: number | null
  built: string | null
  checked: string | null
}

async function getJson<T>(url: string, init?: RequestInit): Promise<T> {
  const r = await authFetch(url, init)
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  return r.json() as Promise<T>
}

/** Payee id → the brand slug whose logo the set has; empty until loaded. Revalidates after any
 *  write, so a renamed payee picks up (or drops) its logo. */
export function useMerchantLogoMap(): Record<string, string> {
  return useQueryCache(MAP_KEY, () => getJson<MerchantLogoMap>(MAP_KEY)).data?.payees ?? EMPTY
}
const EMPTY: Record<string, string> = {}

export function useLogoSet(downloading: boolean) {
  return useQueryCache(SET_KEY, () => getJson<LogoSet>(SET_KEY), {
    staleTime: 0,
    refetchInterval: downloading ? 2000 : undefined,
  }).data
}

export async function setKeepAllLogos(keepAll: boolean): Promise<LogoSet> {
  const next = await getJson<LogoSet>(SET_KEY, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ keep_all: keepAll }),
  })
  return setCachedQueryData(SET_KEY, next)
}

export async function refreshLogoSet(): Promise<LogoSet> {
  return setCachedQueryData(
    SET_KEY,
    await getJson<LogoSet>(`${SET_KEY}/refresh`, { method: 'POST' }),
  )
}
