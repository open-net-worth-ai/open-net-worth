// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { setLocalePreference } from '../i18n'
import { translateErrorDetail } from './client'

const error = (body: unknown, status = 404) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'X-Probe': '1' },
  })

describe('translateErrorDetail', () => {
  afterEach(() => setLocalePreference('system'))

  it('swaps an error detail for its translation, keeping status and headers', async () => {
    setLocalePreference('de')
    const res = await translateErrorDetail(
      error({
        detail: 'Account not found',
        detail_i18n: { key: 'accounts.error.accountNotFound' },
      }),
    )
    expect(res.status).toBe(404)
    expect(res.headers.get('X-Probe')).toBe('1')
    expect((await res.json()).detail).toBe('Konto nicht gefunden.')
  })

  it('leaves the English for a key this client does not know', async () => {
    setLocalePreference('de')
    const res = await translateErrorDetail(
      error({ detail: 'Newer server text', detail_i18n: { key: 'accounts.error.fromTheFuture' } }),
    )
    expect((await res.json()).detail).toBe('Newer server text')
  })

  it('translates the message of a structured detail from its message_i18n', async () => {
    setLocalePreference('de')
    const res = await translateErrorDetail(
      error(
        {
          detail: {
            error: 'previously_deleted',
            message: 'Account not found',
            message_i18n: { key: 'accounts.error.accountNotFound' },
            transaction_count: 3,
          },
        },
        409,
      ),
    )
    const { detail } = await res.json()
    expect(detail.message).toBe('Konto nicht gefunden.')
    expect(detail.transaction_count).toBe(3)
  })

  it('passes through successes, plain errors and non-JSON bodies untouched', async () => {
    setLocalePreference('de')
    const ok = new Response('{"detail":"x"}', { status: 200 })
    expect(await translateErrorDetail(ok)).toBe(ok)
    const plain = error({ detail: 'bad' }, 422)
    expect(await translateErrorDetail(plain)).toBe(plain)
    const text = new Response('oops', { status: 500, headers: { 'Content-Type': 'text/plain' } })
    expect(await translateErrorDetail(text)).toBe(text)
  })
})
