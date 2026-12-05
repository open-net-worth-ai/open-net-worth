import { Fragment, useEffect } from 'react'
import { authFetch } from '../../../api/client'
import { t as translate, useLocale, useT } from '../../../i18n'
import { useQueryCache } from '../../../state/queryCache'
import { fAmountNative } from '../../../utils/format'
import { currencyOptionsFor } from '../../firstrun/currencies'
import { Cluster, Text } from '../../ui'
import { TYPE_LABELS, type AccountType } from '../accounts/categories'
import { PMSelect } from '../accounts/ds'
import type { BudgetAppInfo } from '../automations/datasync/budgetApps'
import { Destination, LinkSummary, type LinkProps } from './ReviewLinks'
import { planNoun } from './planWord'
import { importBlockKey, type AccountTypes } from './reviewTypes'
import { detailOf, type Preview, type PreviewAccount } from './runs'

// What only an app that doesn't say what its accounts are needs in the review: a type for each new
// account, grouped by the band that limits it, and a currency when the budget states none.

/** What the server would refuse this import with right now. Its own component, mounted only for an
 *  app that says: any subscriber is revalidated on every write, whatever `enabled` says. */
export function ImportBlockReader({
  app,
  planId,
  onRead,
}: {
  app: BudgetAppInfo
  planId: string
  onRead: (blocked: string | null) => void
}) {
  const key = importBlockKey(app, planId)
  const live = useQueryCache<{ blocked_reason?: string | null }>(key, async () => {
    const r = await authFetch(key)
    if (!r.ok) throw new Error(await detailOf(r, translate('imports.settle.readImportFailed')))
    return (await r.json()) as { blocked_reason?: string | null }
  })
  const blocked = live.data ? (live.data.blocked_reason ?? null) : undefined
  useEffect(() => {
    if (blocked !== undefined) onRead(blocked)
  }, [blocked, onRead])
  return null
}

export function CurrencyRow({
  app,
  value,
  disabled,
  onChange,
}: {
  app: BudgetAppInfo
  value: string
  disabled: boolean
  onChange: (code: string) => void
}) {
  const t = useT()
  const locale = useLocale()
  return (
    <Cluster gap="--space-3" className="ynr-currency">
      <span className="form-label">{t('imports.settle.budgetCurrency')}</span>
      <PMSelect
        className="ynr-dest"
        ariaLabel={t('imports.settle.budgetCurrencyAria', { value })}
        value={value}
        options={currencyOptionsFor(locale)}
        disabled={disabled}
        searchable
        searchPlaceholder={t('imports.settle.searchCurrencies')}
        emptyText={t('imports.settle.noCurrency')}
        menuWidth={280}
        onChange={onChange}
      />
      <Text size="sm" tone="muted">
        {t('imports.settle.currencyNote', { name: app.name })}
      </Text>
    </Cluster>
  )
}

const BANDS = [
  {
    on: true,
    id: 'on',
    nameKey: 'imports.settle.onBudget',
    noteKey: 'imports.settle.onBudgetNote',
  },
  {
    on: false,
    id: 'off',
    nameKey: 'imports.settle.offBudget',
    noteKey: 'imports.settle.offBudgetNote',
  },
]

function TypeSelect({ account: a, types }: { account: PreviewAccount; types: AccountTypes }) {
  const t = useT()
  const label = (x: string) => TYPE_LABELS[x as AccountType] ?? x
  const value = types.valueOf(a)
  const suggesting = !types.isSettled(a) && value !== '' && value === types.suggestionOf(a)
  const shownType = value ? label(value) : t('imports.settle.choose')
  return (
    <PMSelect
      className="ynr-dest"
      ariaLabel={
        suggesting
          ? t('imports.settle.typeForSuggested', { name: a.name, type: shownType })
          : t('imports.settle.typeFor', { name: a.name, type: shownType })
      }
      value={value}
      placeholder={t('imports.settle.choose')}
      options={(a.type_options ?? []).map((x) => ({
        value: x,
        label:
          !types.isSettled(a) && x === types.suggestionOf(a)
            ? t('imports.settle.suggested', { type: label(x) })
            : label(x),
      }))}
      onChange={(type) => types.choose(a, type)}
    />
  )
}

function AccountRow({
  account: a,
  types,
  currency,
  link,
}: {
  account: PreviewAccount
  types: AccountTypes
  currency: string
  link: LinkProps
}) {
  const t = useT()
  const opening = a.link ? (
    <span className="ynr-dim">{t('imports.pane.itsOwn')}</span>
  ) : (
    fAmountNative(a.opening_balance, currency)
  )
  const staticNew = !a.link && (!a.id || !a.candidates?.length)
  return (
    <Fragment>
      <tr>
        <td>
          <span>
            {a.name}
            {a.closed && <span className="ynr-dim"> {t('imports.pane.closed')}</span>}
          </span>
          <span className="ynr-phone-only">{opening}</span>
        </td>
        <td data-label={t('imports.pane.type')}>
          {a.link ? (
            <span className="ynr-dim">{t('imports.settle.keepsOwn')}</span>
          ) : (
            <TypeSelect account={a} types={types} />
          )}
        </td>
        <td
          data-label={t('imports.pane.inThisBook')}
          className={staticNew ? 'ynr-wide-only' : undefined}
        >
          <Destination account={a} {...link} />
        </td>
        <td data-label={t('imports.pane.transactions')} className="imp-table__num ynr-roomy">
          {a.transactions}
        </td>
        <td data-label={t('imports.pane.openingBalance')} className="imp-table__num ynr-wide-only">
          {opening}
        </td>
      </tr>
      {a.match && a.chosen && (
        <tr className="ynr-link">
          <td colSpan={5}>
            <LinkSummary account={a} match={a.match} currency={currency} {...link} />
          </td>
        </tr>
      )}
    </Fragment>
  )
}

export function SettleAccounts({
  preview: p,
  types,
  ...link
}: { preview: Preview; types: AccountTypes } & LinkProps) {
  const t = useT()
  if (p.accounts.length === 0)
    return (
      <p className="ynr-empty">{t('imports.pane.noAccounts', { plan: planNoun(t, link.app) })}</p>
    )
  return (
    <table className="imp-table ynr-table ynr-accts">
      <thead>
        <tr>
          <th>{t('imports.pane.account')}</th>
          <th>{t('imports.pane.type')}</th>
          <th>{t('imports.pane.inThisBook')}</th>
          <th className="imp-table__num ynr-roomy">{t('imports.pane.transactions')}</th>
          <th className="imp-table__num">{t('imports.pane.openingBalance')}</th>
        </tr>
      </thead>
      {BANDS.map((band) => {
        const rows = p.accounts.filter((a) => (a.on_budget !== false) === band.on)
        if (rows.length === 0) return null
        return (
          <tbody key={band.id}>
            <tr className="ynr-group">
              <th scope="rowgroup" colSpan={5}>
                {t(band.nameKey)}
                <span className="ynr-count">{rows.length}</span>
                <span className="ynr-groupnote">{t(band.noteKey)}</span>
              </th>
            </tr>
            {rows.map((a) => (
              <AccountRow
                key={a.id ?? a.name}
                account={a}
                types={types}
                currency={p.currency}
                link={link}
              />
            ))}
          </tbody>
        )
      })}
    </table>
  )
}
