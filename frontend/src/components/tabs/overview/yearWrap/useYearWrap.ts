// The wrap's two reads. The status is cheap and asked with the Dashboard; the wrap itself
// rebuilds a year of the book, so it is asked only once the story is open.
import { querySource } from '../../../../hooks/serverState/dataQuery'
import { useDataVersion } from '../../../../hooks/useDataVersion'
import { useQueryCache } from '../../../../state/queryCache'
import type { YearWrap, YearWrapStatus } from './types'

export const YEAR_WRAP_FLAG = 'year_wrap'
export const YEAR_WRAP_STATUS_KEY = '/api/query#year_wrap_status'
export const yearWrapKey = (year: number) => `/api/query#year_wrap?${year}`

export function useYearWrapStatus() {
  const version = useDataVersion(['ledger'])
  return useQueryCache<YearWrapStatus>(
    YEAR_WRAP_STATUS_KEY,
    () => querySource<YearWrapStatus>('year_wrap_status', {}),
    { version },
  )
}

export function useYearWrap(year: number) {
  const version = useDataVersion(['ledger', 'portfolio', 'accounts', 'assets', 'budget'])
  return useQueryCache<YearWrap>(
    yearWrapKey(year),
    () => querySource<YearWrap>('year_wrap', { year }),
    { version },
  )
}
