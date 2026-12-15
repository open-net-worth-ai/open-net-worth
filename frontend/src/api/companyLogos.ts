// Company logos beside holdings: the owner's on/off switch (Settings → Appearance), saved on the
// server for the whole instance. Off also stops the server from fetching logos.
import { setCachedQueryData, useQueryCache } from '../state/queryCache'
import { authFetch } from './client'

const COMPANY_LOGOS_KEY = '/api/config/company-logos'

interface CompanyLogos {
  enabled: boolean
}

async function getCompanyLogos(): Promise<CompanyLogos> {
  const r = await authFetch(COMPANY_LOGOS_KEY)
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  return r.json() as Promise<CompanyLogos>
}

export async function setCompanyLogos(enabled: boolean): Promise<CompanyLogos> {
  const r = await authFetch(COMPANY_LOGOS_KEY, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ enabled }),
  })
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  return setCachedQueryData(COMPANY_LOGOS_KEY, (await r.json()) as CompanyLogos)
}

/** `undefined` until the switch has loaded. */
export function useCompanyLogos(): boolean | undefined {
  return useQueryCache(COMPANY_LOGOS_KEY, getCompanyLogos).data?.enabled
}
