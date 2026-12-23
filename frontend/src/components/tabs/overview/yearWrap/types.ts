// The year wrap as the server answers it (backend/services/year_wrap.py). Every figure, share
// and verdict is worked out there; these screens format and draw.

export interface YearWrapStatus {
  year: number
  in_season: boolean
  final: boolean
}

export type PartKey = 'saving' | 'markets' | 'assets' | 'vested' | 'added' | 'other'

export interface WrapPart {
  key: PartKey
  amount: number
  /** Percentage points of the opening net worth; null when that would say nothing. */
  points: number | null
  /** Width against the widest part, 0–100. */
  bar: number
}

export interface MonthChange {
  ym: string
  delta: number
}

export type WrapFact =
  | { code: 'top_payee'; private: true; name: string; count: number }
  | { code: 'no_spend_days' | 'new_highs' | 'currencies'; private: false; count: number }
  | { code: 'no_spend_streak'; private: false; count: number; from: string; to: string }
  | { code: 'busiest_weekday'; private: false; weekday: number; count: number }

export type WrapSuggestion =
  | { code: 'overspent' | 'one_more_point'; amount: number }
  | { code: 'thin_buffer'; months: number }
  | { code: 'category_grew'; label: string; before: number; after: number }
  | { code: 'uncategorized'; count: number }

export interface YearWrap {
  year: number
  base_currency: string
  final: boolean
  from: string
  to: string
  partial: boolean
  net_worth: {
    start: number
    end: number
    delta: number
    pct: number | null
    direction: 'up' | 'down' | 'flat'
    parts: WrapPart[]
    driver: PartKey | null
  } | null
  months: {
    bars: (MonthChange & { bar: number })[]
    best: MonthChange
    hardest: MonthChange
    savings_rate_pct: number | null
  } | null
  spending: {
    total: number
    categories: { label: string; amount: number; pct: number }[]
  } | null
  investments: {
    return_pct: number | null
    benchmark: string | null
    benchmark_pct: number | null
    ahead_points: number | null
    dividends: number | null
  } | null
  facts: WrapFact[]
  share_fact: WrapFact | null
  suggestions: WrapSuggestion[]
}
