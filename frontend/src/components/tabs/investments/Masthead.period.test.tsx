// @vitest-environment jsdom
//
// The Investments header's period tile (issue #244): Today by default from the book's own
// figures; any other window is the server's /api/returns, shown as gain, return and the
// points against the benchmark. The choice is remembered on this device.

import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { Masthead } from './Masthead'
import type { DerivedBook } from './useInvestmentsBook'
import type { PeriodFigures } from './usePeriodReturn'
import { fBase } from '../../../utils/format'

// Every read in the masthead goes through useQueryCache: the YTD stat and the period tile.
// Answer the period keys with canned figures, everything else with nothing.
const figures: Record<string, PeriodFigures> = {}
const keys: string[] = []
vi.mock('../../../state/queryCache', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../state/queryCache')>()
  return {
    ...actual,
    useQueryCache: (key: string, _f: unknown, opts: { enabled?: boolean } = {}) => {
      if (opts.enabled !== false) keys.push(key)
      const hit = Object.entries(figures).find(([k]) => key.includes(k))
      return {
        data: opts.enabled === false ? null : (hit?.[1] ?? null),
        initialLoading: false,
        loading: false,
        error: null,
        refetch: () => {},
      }
    },
  }
})

afterEach(() => {
  cleanup()
  localStorage.clear()
  keys.length = 0
  for (const k of Object.keys(figures)) delete figures[k]
})

function book(): DerivedBook {
  return {
    sections: [],
    all: [],
    grand: 100000,
    empty: false,
    loading: false,
    todayPL: 480,
    todayPct: 0.48,
    totalPL: 12000,
    totalPLPct: 16.1,
    pctOfPortfolio: 31,
    portfolioTotal: 300000,
    movers: [],
    risk: [],
    alloc: [],
    thresholdPp: 5,
    topName: null,
    untracked: null,
  }
}

const renderIt = () => render(<Masthead d={book()} totalDay={480} totalPL={12000} />)

describe('Masthead — period tile (desktop)', () => {
  it("shows today's move from the book and fetches nothing for it", () => {
    renderIt()
    const btn = screen.getByRole('button', { name: /Today: choose the period/ })
    expect(btn.textContent).toBe('Today')
    expect(screen.getByText(`+${fBase(480)}`)).toBeTruthy()
    // The only returns read is the YTD tile's own.
    expect(keys.filter((k) => k.startsWith('/api/returns'))).toEqual([
      expect.stringContaining('period=YTD'),
    ])
  })

  it('a picked period shows its gain, return and points against the benchmark', () => {
    figures['period=1M'] = {
      gain: 6830,
      twr: 0.0235,
      excessPts: 0.9,
      excessPerYear: false,
      benchSym: 'ACWI',
      clampedFrom: null,
    }
    renderIt()
    fireEvent.click(screen.getByRole('button', { name: /choose the period/ }))
    fireEvent.click(screen.getByRole('button', { name: '1M' }))
    expect(screen.getByRole('button', { name: /Last month: choose the period/ })).toBeTruthy()
    expect(screen.getByText(`+${fBase(6830)}`)).toBeTruthy()
    expect(screen.getByText('+2.35%')).toBeTruthy()
    expect(screen.getByText('+0.9 vs ACWI')).toBeTruthy()
    expect(localStorage.getItem('onw:investments:header-period')).toBe('1M')
  })

  it('a remembered "since" day asks for that exact window', () => {
    localStorage.setItem('onw:investments:header-period', 'since:2026-11-15')
    figures['date_from=2026-11-15'] = {
      gain: -2104,
      twr: -0.007,
      excessPts: null,
      excessPerYear: false,
      benchSym: null,
      clampedFrom: null,
    }
    renderIt()
    expect(screen.getByText(`−${fBase(2104)}`)).toBeTruthy()
    expect(screen.getByText('−0.70%')).toBeTruthy()
  })

  it('without enough history it shows the gain and says why there is no return', () => {
    localStorage.setItem('onw:investments:header-period', '7D')
    figures['period=7D'] = {
      gain: 910,
      twr: null,
      excessPts: null,
      excessPerYear: false,
      benchSym: null,
      clampedFrom: null,
    }
    renderIt()
    expect(screen.getByText(`+${fBase(910)}`)).toBeTruthy()
    expect(screen.getByText('Return needs more price history')).toBeTruthy()
    expect(screen.queryByText('0.00%')).toBeNull()
  })

  it('a young book says where the window really starts', () => {
    localStorage.setItem('onw:investments:header-period', '1Y')
    figures['period=1Y'] = {
      gain: 18950,
      twr: 0.071,
      excessPts: 1.2,
      excessPerYear: true,
      benchSym: 'ACWI',
      clampedFrom: '2026-03-03',
    }
    renderIt()
    expect(screen.getByText(/^since /)).toBeTruthy()
  })

  it('unrealized P&L reads as a figure on cost, with an explanation', () => {
    renderIt()
    expect(screen.getByText('+16.1% on cost')).toBeTruthy()
    expect(screen.getByRole('button', { name: /information/i })).toBeTruthy()
  })
})
