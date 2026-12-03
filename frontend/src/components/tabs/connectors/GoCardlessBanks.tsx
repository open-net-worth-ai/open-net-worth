// The banks linked through the one GoCardless connector — each its own requisition, listed by
// name with its own Link again / Renew and Remove. Renewing a bank that still works keeps it
// fetching until the new consent is linked (server-side), so the old row stays until then.
import { useState } from 'react'
import { authFetch } from '../../../api/client'
import { emitDataChanged } from '../../../lucius/bus'
import { Button, ConfirmDialog, Text } from '../../ui'
import { fDate } from '../../../utils/format'
import { useT, type TFunction } from '../../../i18n'
import { ENDED, type GoCardlessBank } from './gocardlessBank'
import { bankReturnUrl, openBankPageTab } from './bankPage'

function bankLine(t: TFunction, b: GoCardlessBank): { text: string; warn: boolean } {
  if (b.status === 'LN') {
    const count = b.accounts
    return {
      text: b.consent_expires_at
        ? t('connectors.goCardlessBanks.linkedUntil', {
            count,
            date: fDate(b.consent_expires_at),
          })
        : t('connectors.goCardlessBanks.linked', { count }),
      warn: false,
    }
  }
  const ended = ENDED[b.status]
  if (ended)
    return { text: t('connectors.goCardlessBanks.endedLine', { reason: t(ended) }), warn: true }
  return {
    text: b.renewing
      ? t('connectors.goCardlessBanks.renewalWaiting')
      : t('connectors.goCardlessBanks.waiting'),
    warn: true,
  }
}

export function GoCardlessBanks({
  banks,
  onChanged,
  onLink,
}: {
  banks: GoCardlessBank[]
  /** A bank was renewed or left the list — re-read the status. */
  onChanged: () => void
  /** A relink started — the bank page's URL, kept on screen in case no tab opened. */
  /** The bank's consent page, whether a tab went there, and the bank's name. */
  onLink: (link: { url: string; opened: boolean; bank: string }) => void
}) {
  const t = useT()
  const [removing, setRemoving] = useState<GoCardlessBank | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function post(bank: GoCardlessBank, action: 'relink' | 'remove') {
    const tab = action === 'relink' ? openBankPageTab() : null
    let opened = false
    setBusy(`${action}:${bank.key}`)
    setError(null)
    const key = encodeURIComponent(bank.key)
    const url =
      action === 'relink'
        ? `/api/gocardless/banks/${key}/relink`
        : `/api/gocardless/banks/${key}/remove`
    try {
      const r = await authFetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: action === 'relink' ? JSON.stringify({ redirect: bankReturnUrl() }) : undefined,
      })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) {
        setError(
          d.detail ||
            (action === 'relink'
              ? t('connectors.goCardlessBanks.startFailed')
              : t('connectors.goCardlessBanks.removeFailed')),
        )
        return
      }
      if (tab && d.link) {
        opened = tab.go(d.link)
        onLink({ url: d.link, opened, bank: bank.institution_name || '' })
      }
      onChanged()
      emitDataChanged(['config'])
    } catch {
      setError(t('connectors.goCardlessBanks.unreachable'))
    } finally {
      if (tab && !opened) tab.cancel()
      setBusy(null)
      setRemoving(null)
    }
  }

  const name = (b: GoCardlessBank) => b.institution_name || t('connectors.goCardlessBanks.thisBank')

  return (
    <>
      <ul className="plaid-banks" aria-label={t('connectors.goCardlessBanks.listLabel')}>
        {banks.map((b) => {
          const line = bankLine(t, b)
          const ended = !!ENDED[b.status]
          return (
            <li key={b.key} className="plaid-bank">
              <div className="plaid-bank-main">
                <span className="plaid-bank-name">
                  {b.institution_name || t('connectors.goCardlessBanks.linkedBank')}
                </span>
                <span
                  className={line.warn ? 'plaid-bank-sub plaid-bank-sub--warn' : 'plaid-bank-sub'}
                >
                  {line.text}
                </span>
              </div>
              {!b.renewing && (
                <Button
                  size="sm"
                  variant={ended ? 'primary' : 'secondary'}
                  loading={busy === `relink:${b.key}`}
                  disabled={busy !== null}
                  aria-label={
                    b.status === 'LN'
                      ? t('connectors.goCardlessBanks.renewAria', { name: name(b) })
                      : t('connectors.goCardlessBanks.linkAgainAria', { name: name(b) })
                  }
                  onClick={() => void post(b, 'relink')}
                >
                  {b.status === 'LN'
                    ? t('connectors.goCardlessBanks.renew')
                    : t('connectors.goCardlessBanks.linkAgain')}
                </Button>
              )}
              <Button
                size="sm"
                variant="ghost"
                className="plaid-bank-remove"
                loading={busy === `remove:${b.key}`}
                disabled={busy !== null}
                aria-label={t('connectors.goCardlessBanks.removeAria', { name: name(b) })}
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
            title: t('connectors.goCardlessBanks.removeTitle', { name: name(removing) }),
            body: t('connectors.goCardlessBanks.removeBody'),
            confirmLabel: t('connectors.common.remove'),
            danger: true,
            confirmDisabled: busy !== null,
          }
        }
        onConfirm={() => removing && void post(removing, 'remove')}
        onCancel={() => setRemoving(null)}
      />
    </>
  )
}
