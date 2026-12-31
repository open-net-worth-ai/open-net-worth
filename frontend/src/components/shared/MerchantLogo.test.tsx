// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react'
import { MerchantLogo } from './MerchantLogo'

vi.mock('../../api/client', () => ({
  authFetch: async () => new Response(JSON.stringify({ payees: { pay_1: 'acme' } })),
}))

afterEach(() => cleanup())

describe('MerchantLogo', () => {
  it("shows the brand's logo for a payee the server matched", async () => {
    const { container } = render(<MerchantLogo payeeId="pay_1" />)
    await waitFor(() => expect(container.querySelector('img')).not.toBeNull())
    const src = container.querySelector('img')!.getAttribute('src')
    expect(src).toMatch(/^\/api\/merchant-logos\/acme\?theme=(light|dark)$/)
  })

  it('shows nothing for any other payee, or once the logo fails', async () => {
    const { container } = render(<MerchantLogo payeeId="pay_1" />)
    await waitFor(() => expect(container.querySelector('img')).not.toBeNull())
    expect(render(<MerchantLogo payeeId="pay_2" />).container.innerHTML).toBe('')
    expect(render(<MerchantLogo payeeId={null} />).container.innerHTML).toBe('')
    fireEvent.error(container.querySelector('img')!)
    expect(container.innerHTML).toBe('')
  })
})
