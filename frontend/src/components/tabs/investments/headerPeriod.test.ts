// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import {
  DEFAULT_HEADER_WINDOW,
  decodeHeaderWindow,
  isValidSince,
  rememberHeaderWindow,
  rememberedHeaderWindow,
  returnsQuery,
} from './headerPeriod'

afterEach(() => localStorage.clear())

describe('header period — remembered on this device', () => {
  it('defaults to Today', () => {
    expect(rememberedHeaderWindow()).toEqual({ period: 'TODAY' })
  })

  it('round-trips a preset and an exact "since" day', () => {
    rememberHeaderWindow({ period: '1M' })
    expect(rememberedHeaderWindow()).toEqual({ period: '1M' })
    rememberHeaderWindow({ since: '2026-11-15' })
    expect(rememberedHeaderWindow()).toEqual({ since: '2026-11-15' })
  })

  it('falls back to Today for anything it cannot read', () => {
    for (const bad of ['3Y', 'since:15/11/2026', 'since:2026-02-30', 'since:2999-01-01', ''])
      expect(decodeHeaderWindow(bad)).toEqual(DEFAULT_HEADER_WINDOW)
  })
})

describe('isValidSince', () => {
  it('takes a real day up to today, nothing after', () => {
    expect(isValidSince('2026-11-15', '2026-12-05')).toBe(true)
    expect(isValidSince('2026-12-05', '2026-12-05')).toBe(true)
    expect(isValidSince('2026-12-06', '2026-12-05')).toBe(false)
    expect(isValidSince('2026-02-29', '2026-12-05')).toBe(false)
  })
})

describe('returnsQuery', () => {
  it('asks for a period, or for an exact window from the picked day', () => {
    expect(returnsQuery({ period: '7D' }, 'SPY')).toBe('period=7D&benchmark=SPY')
    expect(returnsQuery({ since: '2026-11-15' }, 'SPY')).toBe('date_from=2026-11-15&benchmark=SPY')
  })
})
