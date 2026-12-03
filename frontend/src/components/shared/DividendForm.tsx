import { useEffect, useState } from 'react'
import type { IncomeEvent } from '../../types/portfolio'
import { authFetch } from '../../api/client'
import { notifyPortfolioChanged, useAccounts, type AccountLike } from '../../hooks/serverState'
import { fDate } from '../../utils/format'
import { readCachedFxRates } from '../../utils/fxCache'
import {
  Button,
  Cluster,
  ConfirmDialog,
  DateField,
  FormField,
  Modal,
  NumberField,
  Select,
  TextArea,
} from '../ui'
import type { ConfirmDialogData } from '../ui'
import { FormError } from './FormError'
import { amountInAccount, type LotCashRow } from './cashHints'
import { useT, type TFunction } from '../../i18n'

interface AccountLite extends AccountLike {
  id: string
  name: string
  kind: string
}

const KIND_OPTIONS = [
  { value: 'dividend', labelKey: 'shared.dividend.kind.dividend' },
  { value: 'interest', labelKey: 'shared.dividend.kind.interest' },
  { value: 'distribution', labelKey: 'shared.dividend.kind.distribution' },
]

const EMPTY: AccountLite[] = []

function errorText(t: TFunction, data: unknown, status: number): string {
  const body = data as { detail?: unknown; error?: string }
  if (typeof body.detail === 'string') return body.detail
  return body.error || t('shared.dividend.saveErrorStatus', { status })
}

/** Correct or delete a recorded dividend from a holding's Dividends table. Its cash row is
 *  edited in place on the server (services/income_corrections), the way a lot's is. */
export function DividendForm({
  event,
  symbol,
  onDone,
  onClose,
}: {
  event: IncomeEvent
  symbol: string
  onDone: () => void
  onClose: () => void
}) {
  const t = useT()
  const [paidAt, setPaidAt] = useState(event.paid_at || '')
  const [kind, setKind] = useState<string>(event.income_kind || 'dividend')
  const [gross, setGross] = useState(String(event.gross_amount ?? ''))
  const [tax, setTax] = useState(event.tax_withheld ? String(event.tax_withheld) : '')
  const [note, setNote] = useState(event.note || '')
  const [accountId, setAccountId] = useState('')
  // Sent only once the user picks it: the row's account loads in the background, and saving
  // before it lands would send "no account" and remove the cash (the lot form's lesson).
  const [accountTouched, setAccountTouched] = useState(false)
  const [cashRow, setCashRow] = useState<LotCashRow | null>(null)
  const [fx] = useState(readCachedFxRates)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [confirm, setConfirm] = useState<ConfirmDialogData | null>(null)
  const [deleting, setDeleting] = useState(false)
  const { data } = useAccounts<AccountLite>()
  const accounts = (data ?? EMPTY).filter((a) => !a.archived && a.kind === 'asset')
  const ccy = (event.currency || '').toUpperCase()

  useEffect(() => {
    if (!event.txn_id) return
    let alive = true
    authFetch(`/api/transactions/${event.txn_id}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((txn: LotCashRow) => {
        if (!alive) return
        setCashRow(txn)
        if (txn.to_account_id) setAccountId(txn.to_account_id)
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [event.txn_id])

  const grossNum = parseFloat(gross)
  const taxNum = parseFloat(tax) || 0
  const net = Number.isFinite(grossNum) ? Math.max(grossNum - taxNum, 0) : 0
  const valid =
    !!paidAt && Number.isFinite(grossNum) && grossNum >= 0 && taxNum >= 0 && taxNum <= grossNum
  const transfer = cashRow?.kind === 'transfer'

  async function save() {
    setSubmitting(true)
    setError(null)
    const body: Record<string, unknown> = {
      paid_at: paidAt,
      income_kind: kind,
      gross_amount: grossNum,
      tax_withheld: taxNum,
      note,
    }
    if (accountTouched && !event.is_drp) body.account_id = accountId || null
    try {
      const res = await authFetch(`/api/income/${event.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const out = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(errorText(t, out, res.status))
      notifyPortfolioChanged()
      onDone()
      onClose()
    } catch (e) {
      setError((e as Error).message || t('shared.dividend.saveError'))
    } finally {
      setSubmitting(false)
    }
  }

  function askDelete() {
    const cash = event.is_drp
      ? t('shared.dividend.cashNoteDrp')
      : transfer
        ? t('shared.dividend.cashNoteTransfer')
        : event.txn_id
          ? t('shared.dividend.cashNoteRemoved')
          : ''
    setConfirm({
      title: t(`shared.dividend.deleteTitle.${kindOf(event.income_kind)}`),
      body: t(`shared.dividend.deleteBody.${kindOf(event.income_kind)}`, {
        date: fDate(event.paid_at, 'short', 'always'),
        cash,
      }),
      confirmLabel: t('shared.dividend.delete'),
      danger: true,
      confirmDisabled: deleting,
    })
  }

  async function remove() {
    setDeleting(true)
    setError(null)
    try {
      const res = await authFetch(`/api/income/${event.id}?remove_cash=true`, { method: 'DELETE' })
      const out = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(errorText(t, out, res.status))
      setConfirm(null)
      notifyPortfolioChanged()
      onDone()
      onClose()
    } catch (e) {
      setConfirm(null)
      setError((e as Error).message || t('shared.dividend.deleteError'))
    } finally {
      setDeleting(false)
    }
  }

  const account = accounts.find((a) => a.id === accountId)
  return (
    <>
      <Modal
        open
        onClose={onClose}
        title={t(`shared.dividend.editTitle.${kindOf(event.income_kind)}`)}
        subtitle={`${symbol} · ${fDate(event.paid_at, 'short', 'always')}`}
        footer={
          <Cluster justify="between">
            <Button variant="danger" size="sm" onClick={askDelete} disabled={submitting}>
              {t('shared.dividend.delete')}
            </Button>
            <Cluster>
              <Button variant="secondary" onClick={onClose}>
                {t('shared.dividend.cancel')}
              </Button>
              <Button variant="primary" loading={submitting} disabled={!valid} onClick={save}>
                {t('shared.dividend.save')}
              </Button>
            </Cluster>
          </Cluster>
        }
      >
        <div className="disposal-grid acquire-lot-grid">
          <FormField label={t('shared.dividend.paid')} required htmlFor="div-paid">
            <DateField id="div-paid" value={paidAt} onChange={(e) => setPaidAt(e.target.value)} />
          </FormField>
          <FormField label={t('shared.dividend.kindLabel')} htmlFor="div-kind">
            <Select
              id="div-kind"
              options={KIND_OPTIONS.map((o) => ({ value: o.value, label: t(o.labelKey) }))}
              value={kind}
              onChange={(e) => setKind(e.target.value)}
            />
          </FormField>
          <FormField
            label={t('shared.dividend.gross', { currency: ccy })}
            required
            htmlFor="div-gross"
          >
            <NumberField
              id="div-gross"
              min={0}
              step="any"
              value={gross}
              onChange={(e) => setGross(e.target.value)}
            />
          </FormField>
          <FormField
            label={t('shared.dividend.taxWithheld', { currency: ccy })}
            htmlFor="div-tax"
            error={taxNum > grossNum ? t('shared.dividend.taxTooHigh') : undefined}
          >
            <NumberField
              id="div-tax"
              min={0}
              step="any"
              value={tax}
              onChange={(e) => setTax(e.target.value)}
            />
          </FormField>
          <FormField label={t('shared.dividend.note')} htmlFor="div-note" span="full">
            <TextArea
              id="div-note"
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </FormField>
        </div>
        {event.is_drp ? (
          <div className="muted disposal-deposit-note">{t('shared.dividend.reinvestedNote')}</div>
        ) : (
          <label className="disposal-deposit">
            {t('shared.dividend.paidInto')}
            <Select
              options={[
                { value: '', label: t('shared.dividend.dontAdd') },
                ...accounts.map((a) => ({ value: a.id, label: a.name })),
              ]}
              value={accountId}
              onChange={(e) => {
                setAccountId(e.target.value)
                setAccountTouched(true)
              }}
            />
            {transfer ? (
              <span className="disposal-deposit-hint muted">
                {t('shared.dividend.cashIsTransfer')}
              </span>
            ) : accountId ? (
              net > 0 && (
                <span className="disposal-deposit-hint muted">
                  {t('shared.dividend.goesInto', {
                    amount: amountInAccount({
                      account,
                      accountId,
                      amount: net,
                      ccy,
                      leg: cashRow
                        ? {
                            accountId: cashRow.to_account_id,
                            amount: cashRow.to_amount,
                            currency: cashRow.to_currency,
                          }
                        : null,
                      savedAmount: Math.max(event.gross_amount - (event.tax_withheld || 0), 0),
                      fx,
                    }),
                    account: account?.name ?? t('shared.dividend.theAccount'),
                  })}
                </span>
              )
            ) : event.txn_id && accountTouched ? (
              <span className="disposal-warn">{t('shared.dividend.removesCash')}</span>
            ) : (
              <span className="disposal-deposit-hint muted">{t('shared.dividend.noCash')}</span>
            )}
          </label>
        )}
        <FormError message={error} />
      </Modal>
      <ConfirmDialog
        data={confirm}
        onCancel={() => setConfirm(null)}
        onConfirm={() => void remove()}
      />
    </>
  )
}

function kindOf(kind: string): 'dividend' | 'interest' | 'distribution' {
  return kind === 'interest' ? 'interest' : kind === 'distribution' ? 'distribution' : 'dividend'
}
