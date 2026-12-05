// usePeriodReturn — the header period tile's figures for a window other than Today.
//
// Every figure is the server's (GET /api/returns, backend/services/returns.py): the gain in base
// currency net of deposits and withdrawals, the time-weighted return, and the benchmark's excess
// over the SAME window. This file only picks fields; it computes nothing. Today is not fetched —
// the book (`today_pl` / `today_pct`) already answers it.

import { fetchReturns } from '../../../api/portfolio'
import { usePreferredBenchmark } from '../../../hooks/usePreferredBenchmark'
import { useQueryCache } from '../../../state/queryCache'
import { isToday, returnsQuery, type HeaderWindow } from './headerPeriod'

export interface PeriodFigures {
  /** Gain in base currency over the window, deposits and withdrawals left out. */
  gain: number
  /** Cumulative time-weighted return as a fraction (0.0235 = +2.35%); null = not enough history. */
  twr: number | null
  /** Points ahead of (+) or behind (−) the benchmark; null when either side has no return. */
  excessPts: number | null
  /** True when the excess is a per-year figure (windows of about a year or more). */
  excessPerYear: boolean
  benchSym: string | null
  /** The day the figures really start from when the book is younger than the window. */
  clampedFrom: string | null
}

export interface PeriodReturnState {
  figures: PeriodFigures | null
  loading: boolean
  error: boolean
}

export function usePeriodReturn(window: HeaderWindow): PeriodReturnState {
  const bench = usePreferredBenchmark()
  const today = isToday(window)
  const query = useQueryCache<PeriodFigures>(
    `/api/returns?${returnsQuery(window, bench)}`,
    async () => {
      const data =
        'since' in window
          ? await fetchReturns('1Y', bench, { dateFrom: window.since })
          : await fetchReturns(window.period === 'TODAY' ? '7D' : window.period, bench)
      const cmp = data.comparison ?? null
      const excess = cmp?.excess_return ?? null
      return {
        gain: data.period_gain_base,
        twr: data.twr?.period_return ?? null,
        excessPts: excess == null ? null : excess * 100,
        excessPerYear: data.annualized,
        benchSym: cmp?.benchmark.symbol || null,
        clampedFrom: data.effective_start > data.start ? data.effective_start : null,
      }
    },
    { staleTime: 0, enabled: !today },
  )
  if (today) return { figures: null, loading: false, error: false }
  return {
    figures: query.data ?? null,
    loading: query.initialLoading && !query.error,
    error: !!query.error && !query.data,
  }
}
