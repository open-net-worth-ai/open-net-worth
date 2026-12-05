// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as client from '../../../../api/client'
import { clearQueryCache } from '../../../../state/queryCache'
import { LuciusLanguageRows } from './LuciusLanguageRows'

function respond(profile: Record<string, unknown>) {
  return vi.spyOn(client, 'authFetch').mockImplementation(async (_url, init) => {
    const body = init?.method === 'PUT' ? { ...profile, ...JSON.parse(String(init.body)) } : profile
    return { ok: true, json: async () => ({ profile: body, ...body }) } as Response
  })
}

function putBodies(spy: ReturnType<typeof respond>) {
  return spy.mock.calls
    .filter(([, init]) => init?.method === 'PUT')
    .map(([, init]) => JSON.parse(String(init!.body)))
}

beforeEach(() => clearQueryCache())
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe("Settings → Lucius's language", () => {
  it('shows the saved language and saves a new one', async () => {
    const spy = respond({ assistant_language: 'ru', assistant_language_follow_writing: true })
    const toast = vi.fn()
    render(<LuciusLanguageRows toast={toast} />)
    const select = (await screen.findByDisplayValue('Русский')) as HTMLSelectElement
    fireEvent.change(select, { target: { value: 'de' } })
    await waitFor(() => expect(toast).toHaveBeenCalledWith('Lucius will write in Deutsch'))
    expect(putBodies(spy)).toEqual([{ assistant_language: 'de' }])
  })

  it('clears it by sending a blank, which the server reads as not set', async () => {
    const spy = respond({ assistant_language: 'vi' })
    render(<LuciusLanguageRows toast={vi.fn()} />)
    fireEvent.change(await screen.findByDisplayValue('Tiếng Việt'), { target: { value: '' } })
    await waitFor(() => expect(putBodies(spy)).toEqual([{ assistant_language: '' }]))
  })

  it('turns off following your writing', async () => {
    const spy = respond({ assistant_language: 'ru', assistant_language_follow_writing: true })
    render(<LuciusLanguageRows toast={vi.fn()} />)
    await screen.findByDisplayValue('Русский')
    fireEvent.click(screen.getByRole('switch', { name: 'Answer in the language I write in' }))
    await waitFor(() =>
      expect(putBodies(spy)).toEqual([{ assistant_language_follow_writing: false }]),
    )
  })

  it('cannot hold to a language that is not saved', async () => {
    respond({ assistant_language: null })
    render(<LuciusLanguageRows toast={vi.fn()} />)
    await screen.findByDisplayValue("Not set (this screen's language)")
    const toggle = screen.getByRole('switch', { name: 'Answer in the language I write in' })
    expect((toggle as HTMLButtonElement).disabled).toBe(true)
  })
})
