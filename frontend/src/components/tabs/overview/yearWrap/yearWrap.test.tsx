// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { overrideFlagsForTests } from '../../../../hooks/useFlag'
import { setYearWrapOpen } from '../../../../state/yearWrapOpen'
import { SharePicture } from './SharePicture'
import type { YearWrap } from './types'
import { wrapCards } from './wrapStory'
import { YearWrapEntry } from './YearWrapEntry'

const status = vi.hoisted(() => ({ in_season: true }))
const asked = vi.hoisted(() => vi.fn())
const story = vi.hoisted(() => ({ data: null as unknown }))
vi.mock('./useYearWrap', () => ({
  YEAR_WRAP_FLAG: 'year_wrap',
  useYearWrapStatus: () => {
    asked()
    return { data: { year: 2026, final: false, ...status } }
  },
  useYearWrap: () => ({ data: story.data, error: null }),
}))
vi.mock('../../../intro/useSeenIntro', () => ({
  useSeenIntro: () => ({ unseen: true, markSeen: vi.fn() }),
}))

const wrap: YearWrap = {
  year: 2026,
  base_currency: 'USD',
  final: false,
  from: '2026-01-01',
  to: '2026-12-29',
  partial: false,
  net_worth: {
    start: 100_000,
    end: 91_000,
    delta: -9_000,
    pct: -9,
    direction: 'down',
    driver: 'markets',
    parts: [
      { key: 'saving', amount: 5_000, points: 5, bar: 35.7 },
      { key: 'markets', amount: -14_000, points: -14, bar: 100 },
    ],
  },
  months: null,
  spending: null,
  investments: null,
  facts: [
    { code: 'top_payee', count: 58, name: 'ACME Coffee', private: true },
    { code: 'no_spend_days', count: 18, private: false },
  ],
  share_fact: { code: 'no_spend_days', count: 18, private: false },
  suggestions: [],
} as unknown as YearWrap

beforeEach(() => {
  status.in_season = true
  story.data = wrap
  asked.mockClear()
})
afterEach(() => {
  setYearWrapOpen(false)
  cleanup()
  overrideFlagsForTests({})
})

describe('the shared picture', () => {
  const text = (amounts: boolean, names: boolean, w = wrap) =>
    render(<SharePicture w={w} choices={{ amounts, names }} />).container.textContent ?? ''

  it('carries percentages and no amount or payee until the owner asks', () => {
    const shown = text(false, false)
    expect(shown).toContain('9%')
    expect(shown).toContain('14%')
    expect(shown).not.toMatch(/\$|ACME|\d,\d{3}/)
  })

  it('shows amounts and the payee when both are switched on', () => {
    const shown = text(true, true)
    expect(shown).toContain('9,000')
    expect(shown).toContain('ACME Coffee')
  })

  it('leaves percentages out when the year has none to give', () => {
    const nw = wrap.net_worth!
    const parts = nw.parts.map((p) => ({ ...p, points: null }))
    const shown = text(false, false, { ...wrap, net_worth: { ...nw, pct: null, parts } })
    expect(shown).not.toMatch(/%|\$|\d,\d{3}/)
  })
})

describe('the story', () => {
  it('leaves out the cards the book cannot back', () => {
    expect(wrapCards(wrap)).toEqual(['open', 'netWorth', 'why', 'facts', 'share'])
  })

  it('leaves out ideas and picture when there is nothing for them', () => {
    const empty = { ...wrap, net_worth: null, facts: [], share_fact: null }
    expect(wrapCards(empty)).not.toContain('share')
  })
})

describe('the invitation', () => {
  it('opens the story, which moves by button and by arrow key', async () => {
    overrideFlagsForTests({ year_wrap: true })
    render(<YearWrapEntry />)
    fireEvent.click(screen.getByRole('button', { name: 'See your year' }))
    expect(await screen.findByText('Your 2026')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    expect(screen.getByText('2 of 5')).toBeTruthy()
    fireEvent.keyDown(screen.getByTestId('year-wrap'), { key: 'ArrowRight' })
    expect(screen.getByText(/Your saving won some of it back/)).toBeTruthy()
    fireEvent.keyDown(screen.getByTestId('year-wrap'), { key: 'ArrowLeft' })
    expect(screen.getByText('2 of 5')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    await waitFor(() => expect(screen.queryByTestId('year-wrap')).toBeNull())
  })

  it('is not shown out of season, though the palette still opens the story', async () => {
    overrideFlagsForTests({ year_wrap: true })
    status.in_season = false
    setYearWrapOpen(true)
    render(<YearWrapEntry />)
    expect(screen.queryByRole('button', { name: 'See your year' })).toBeNull()
    expect(await screen.findByTestId('year-wrap')).toBeTruthy()
  })

  it('renders nothing and asks nothing with the flag off', () => {
    overrideFlagsForTests({ year_wrap: false })
    const { container } = render(<YearWrapEntry />)
    expect(container.innerHTML).toBe('')
    expect(asked).not.toHaveBeenCalled()
  })
})
