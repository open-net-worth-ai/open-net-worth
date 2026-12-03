// The banks linked through the one Enable Banking connector — each its own consent (session),
// listed by name with Renew and Remove, the same rows GoCardless shows (GoCardlessBanks).
// Renew starts a fresh consent for that bank; the server swaps it in and revokes the old one
// once the user approves, so the row stays until then.
import { useState } from 'react'
import { authFetch } from '../../../api/client'
import { emitDataChanged } from '../../../lucius/bus'
import { Button, ConfirmDialog, Text } from '../../ui'
import { fDate } from '../../../utils/format'
import { useT, type TFunction } from '../../../i18n'
import { accessEnded, type EnableBankingBank } from './enableBankingBank'

function bankLine(
  t: TFunction,
  b: EnableBankingBank,
  country: string,
): { text: string; warn: boolean } {
  if (b.access_ended === 'app_changed')
    return { text: t('connectors.enableBankingBanks.lineAppChanged', { country }), warn: true }
  if (accessEnded(b))
    return { text: t('connectors.enableBankingBanks.lineEnded', { country }), warn: true }
  const vars = { country, count: b.accounts }
  return {
    text: b.valid_until
      ? t('connectors.enableBankingBanks.lineUntil', { ...vars, date: fDate(b.valid_until) })
      : t('connectors.enableBankingBanks.line', vars),
    warn: false,
  }
}

export function EnableBankingBanks({
  banks,
  countryName,
  renewing,
  busy,
  onRenew,
  onChanged,
}: {
  banks: EnableBankingBank[]
  countryName: (code: string) => string
  /** The bank whose renewal is starting (its button spins), if any. */
  renewing: string | null
  /** A link is in flight — every button waits. */
  busy: boolean
  onRenew: (bank: EnableBankingBank) => void
  /** A bank left the list — re-read the status. */
  onChanged: () => void
}) {
  const t = useT()
  const [removing, setRemoving] = useState<EnableBankingBank | null>(null)
  const [removingBusy, setRemovingBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Two banks can share a name (one per country), so the country is part of how a bank is named.
  const name = (b: EnableBankingBank) =>
    b.aspsp
      ? t('connectors.enableBankingBanks.nameWithCountry', {
          bank: b.aspsp,
          country: countryName(b.country),
        })
      : t('connectors.enableBankingBanks.thisBank')

  async function remove(bank: EnableBankingBank) {
    setRemovingBusy(true)
    setError(null)
    try {
      const r = await authFetch(
        `/api/enable-banking/banks/${encodeURIComponent(bank.key)}/remove`,
        { method: 'POST' },
      )
      if (!r.ok) {
        const d = await r.json().catch(() => ({}))
        setError(d.detail || t('connectors.enableBankingBanks.removeFailed'))
        return
      }
      onChanged()
      emitDataChanged(['config'])
    } catch {
      setError(t('connectors.enableBankingBanks.unreachable'))
    } finally {
      setRemovingBusy(false)
      setRemoving(null)
    }
  }

  return (
    <>
      <ul className="plaid-banks" aria-label={t('connectors.enableBankingBanks.listLabel')}>
        {banks.map((b) => {
          const line = bankLine(t, b, countryName(b.country))
          return (
            <li key={b.key} className="plaid-bank">
              <div className="plaid-bank-main">
                <span className="plaid-bank-name">
                  {b.aspsp || t('connectors.enableBankingBanks.linkedBank')}
                </span>
                <span
                  className={line.warn ? 'plaid-bank-sub plaid-bank-sub--warn' : 'plaid-bank-sub'}
                >
                  {line.text}
                </span>
              </div>
              <Button
                size="sm"
                variant={accessEnded(b) ? 'primary' : 'secondary'}
                loading={renewing === b.key}
                disabled={busy || removingBusy}
                aria-label={t('connectors.enableBankingBanks.renewAria', { name: name(b) })}
                onClick={() => onRenew(b)}
              >
                {t('connectors.enableBankingBanks.renew')}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="plaid-bank-remove"
                disabled={busy || removingBusy}
                aria-label={t('connectors.enableBankingBanks.removeAria', { name: name(b) })}
                onClick={() => setRemoving(b)}
              >
                {t('connectors.common.remove')}
              </Button>
            </li>
          )
        })}
      </ul>
      {error && (
        <Text size="xs" tone="bad">
          {error}
        </Text>
      )}
      <ConfirmDialog
        data={
          removing && {
            title: t('connectors.enableBankingBanks.removeTitle', { name: name(removing) }),
            body: t('connectors.enableBankingBanks.removeBody'),
            confirmLabel: t('connectors.common.remove'),
            danger: true,
            confirmDisabled: removingBusy,
          }
        }
        onConfirm={() => removing && void remove(removing)}
        onCancel={() => setRemoving(null)}
      />
    </>
  )
}
