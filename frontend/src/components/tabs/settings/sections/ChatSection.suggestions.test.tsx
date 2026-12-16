// @vitest-environment jsdom
//
// Follow-up suggestions are one control: Off, or how many a reply gets.

import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

const authFetch = vi.hoisted(() => vi.fn())
vi.mock('../../../../api/client', async (original) => ({
  ...(await original<Record<string, unknown>>()),
  authFetch,
}))

import { ChatSection } from './ChatSection'
import * as queryCache from '../../../../state/queryCache'

afterEach(() => {
  cleanup()
  queryCache.clearQueryCache()
  authFetch.mockReset()
})

function mount(profile: Record<string, unknown>) {
  authFetch.mockImplementation(async (_url: string, init?: RequestInit) => {
    const sent = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : null
    const body = sent ? { ok: true, profile: { ...profile, ...sent } } : profile
    return new Response(JSON.stringify(body), { status: 200 })
  })
  render(<ChatSection toast={vi.fn()} />)
}

const sentBodies = () =>
  authFetch.mock.calls.flatMap(([, init]) =>
    (init as RequestInit | undefined)?.body
      ? [JSON.parse(String((init as RequestInit).body)) as unknown]
      : [],
  )

describe('follow-up suggestions', () => {
  it('turns them on with a number, and off with Off', async () => {
    mount({ chat_suggestions_enabled: false, chat_suggestions_count: 1 })
    const off = await screen.findByRole('tab', { name: 'Off' })
    await waitFor(() => expect(off.getAttribute('aria-selected')).toBe('true'))

    fireEvent.click(screen.getByRole('tab', { name: '2' }))
    await waitFor(() =>
      expect(sentBodies()).toEqual([{ chat_suggestions_enabled: true, chat_suggestions_count: 2 }]),
    )
    await waitFor(() =>
      expect(screen.getByRole('tab', { name: '2' }).getAttribute('aria-selected')).toBe('true'),
    )

    fireEvent.click(off)
    await waitFor(() => expect(sentBodies().at(-1)).toEqual({ chat_suggestions_enabled: false }))
  })
})
