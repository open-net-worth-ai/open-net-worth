import { describe, expect, it } from 'vitest'
import { translate } from '../i18n'
import { matchReasonText } from './matchReasons'

const de = (key: string, vars?: Record<string, string | number | null | undefined>) =>
  translate('de', key, vars)

describe('matchReasonText', () => {
  it('translates the matcher sentences the server writes', () => {
    expect(
      matchReasonText('same account, same amount, 3-day gap — wording differs (review)', de),
    ).toBe('Gleiches Konto, gleicher Betrag, 3 Tage Abstand – Wortlaut weicht ab (prüfen)')
    expect(
      matchReasonText(
        'opposite-direction legs across two accounts, same base amount & near date (fee-bearing transfer — review)',
        de,
      ),
    ).toContain('(Umbuchung mit Gebühren – prüfen)')
    expect(matchReasonText('This credit entry matches one leg of an existing transfer.', de)).toBe(
      'Diese Gutschrift entspricht einer Seite einer bestehenden Umbuchung.',
    )
    expect(matchReasonText('shared reference ABC123', de)).toBe('Gemeinsame Referenz ABC123')
  })

  it('shows an unknown sentence as the server wrote it', () => {
    expect(matchReasonText('something new', de)).toBe('something new')
  })
})
