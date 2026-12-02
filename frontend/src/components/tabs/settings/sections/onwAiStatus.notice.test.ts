import { describe, expect, it } from 'vitest'
import { creditLevel, creditNotice } from './onwAiStatus'
import type { OnwAiStatus } from './onwAiStatus'

const status = (remaining: number, over: Partial<OnwAiStatus> = {}): OnwAiStatus => ({
  managed: true,
  in_use: true,
  credit: { remaining_usd: remaining, limit_usd: 10, resets_at: '2026-12-05T00:00:00Z' },
  ...over,
})

describe('the chat credit notice', () => {
  it('shows nothing with enough credit, low under $2, empty under a cent', () => {
    expect(creditLevel(status(5))).toBe('')
    expect(creditLevel(status(2))).toBe('')
    expect(creditLevel(status(1.5))).toBe('low')
    expect(creditLevel(status(0))).toBe('empty')
  })

  it('never warns when Lucius runs on another provider or the figure is unknown', () => {
    expect(creditLevel(status(0, { in_use: false }))).toBe('')
    expect(creditLevel(status(0, { credit: null }))).toBe('')
    expect(creditLevel(null)).toBe('')
  })

  it('says what is left and when it comes back', () => {
    expect(creditNotice(status(1.5), 'low')).toBe(
      'Your AI credit is low: $1.50 left. It comes back on Dec 5, or add credit now.',
    )
    expect(creditNotice(status(0), 'empty')).toMatch(
      /^Your AI credit has run out, so Lucius can't answer\./,
    )
  })

  it('without a reset date it only says to add credit', () => {
    const s = status(1, { credit: { remaining_usd: 1, limit_usd: 10, resets_at: null } })
    expect(creditNotice(s, 'low')).toBe(
      'Your AI credit is low: $1.00 left. Add credit to keep going.',
    )
  })
})
