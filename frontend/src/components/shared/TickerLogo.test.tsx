// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render } from '@testing-library/react'
import { badgeHue, badgeLetters, TickerLogo } from './TickerLogo'

afterEach(() => cleanup())

describe('TickerLogo', () => {
  it('shows the ticker until the logo has loaded', () => {
    const { container } = render(
      <TickerLogo instrumentId="ins_1" symbol="ACME" assetClass="equity" />,
    )
    const img = container.querySelector('img')!
    expect(img.getAttribute('src')).toMatch(/^\/api\/instruments\/ins_1\/logo\?theme=(light|dark)$/)
    expect(container.textContent).toBe('ACME')
    fireEvent.load(img)
    expect(container.textContent).toBe('')
    expect(container.querySelector('.is-loaded')).not.toBeNull()
  })

  it('keeps the ticker when there is no logo, and retries for another instrument', () => {
    const { container, rerender } = render(
      <TickerLogo instrumentId="ins_1" symbol="ACME" assetClass="equity" />,
    )
    fireEvent.error(container.querySelector('img')!)
    expect(container.querySelector('img')).toBeNull()
    expect(container.textContent).toBe('ACME')
    rerender(<TickerLogo instrumentId="ins_2" symbol="BETA" assetClass="equity" />)
    expect(container.querySelector('img')!.getAttribute('src')).toContain('ins_2')
  })

  it('never asks for a logo for a fund, a bond or a holding with no instrument', () => {
    const { container } = render(
      <>
        <TickerLogo instrumentId="ins_1" symbol="WRLD" assetClass="equity" isFund />
        <TickerLogo instrumentId="ins_2" symbol="BOND" assetClass="bond" />
        <TickerLogo symbol="ACME" assetClass="equity" />
      </>,
    )
    expect(container.querySelector('img')).toBeNull()
  })

  // The same cases as the iPhone's TickerBadgeRuleTests: the two must agree.
  it.each([
    ['VOO', 'VOO', '#87603f'],
    ['EUNL.DE', 'EUNL', '#1f7a64'],
    ['ACM-B', 'ACM', '#2f6ca8'],
    ['GLOBX', 'GLO', '#2f6ca8'],
    ['Acme Robotics', 'ACME', '#66712c'],
    ['', '', '#2f6ca8'],
  ])('writes %s as "%s"', (symbol, letters, hue) => {
    expect(badgeLetters(symbol)).toBe(letters)
    expect(badgeHue(symbol)).toBe(hue)
  })
})
