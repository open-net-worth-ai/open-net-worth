import { useT } from '../../../i18n'
import { fAmountNative, fDate } from '../../../utils/format'
import { Skeleton, Stack } from '../../ui'
import { TYPE_LABELS, type AccountType } from '../accounts/categories'
import type { BudgetAppInfo } from '../automations/datasync/budgetApps'
import { Destination, LinkSummary, type LinkProps } from './ReviewLinks'
import { planNoun } from './planWord'
import type { Preview, PreviewTxn } from './runs'

// What a review shows of the plan itself: the line under its title, and its tabs' tables.

export function Meta({ preview: p }: { preview: Preview }) {
  const t = useT()
  const count = (n: number) => ({ count: n, n: n.toLocaleString() })
  return (
    <span className="ynr-meta">
      {[
        p.currency,
        t('imports.meta.accounts', count(p.accounts.length)),
        t('imports.meta.transactions', count(p.transactions)),
        t('imports.meta.categories', count(p.categories)),
        t('imports.meta.budgetMonths', count(p.budget_months)),
      ].join(', ')}
    </span>
  )
}

export function Placeholder() {
  return (
    <div className="ynr-placeholder">
      <Stack gap="--space-4">
        {[92, 78, 85, 64, 88, 70].map((w) => (
          <Skeleton key={w} width={`${w}%`} height={12} />
        ))}
      </Stack>
    </div>
  )
}

function Empty({ children }: { children: string }) {
  return <p className="ynr-empty">{children}</p>
}

export function Accounts({ preview: p, ...link }: { preview: Preview } & LinkProps) {
  const t = useT()
  if (p.accounts.length === 0)
    return <Empty>{t('imports.pane.noAccounts', { plan: planNoun(t, link.app) })}</Empty>
  return (
    <table className="imp-table ynr-table">
      <thead>
        <tr>
          <th>{t('imports.pane.account')}</th>
          <th>{t('imports.pane.type')}</th>
          <th>{t('imports.pane.inThisBook')}</th>
          <th className="imp-table__num">{t('imports.pane.transactions')}</th>
          <th className="imp-table__num">{t('imports.pane.openingBalance')}</th>
        </tr>
      </thead>
      {p.accounts.map((a) => (
        <tbody key={a.id ?? a.name}>
          <tr>
            <td data-label={t('imports.pane.account')}>
              {a.name}
              {a.closed && <span className="ynr-dim"> {t('imports.pane.closed')}</span>}
            </td>
            <td data-label={t('imports.pane.type')} className="ynr-dim">
              {TYPE_LABELS[a.type as AccountType] ?? a.type}
              {a.on_budget === false ? ` ${t('imports.pane.tracking')}` : ''}
            </td>
            <td data-label={t('imports.pane.inThisBook')}>
              <Destination account={a} {...link} />
            </td>
            <td data-label={t('imports.pane.transactions')} className="imp-table__num">
              {a.transactions}
            </td>
            <td data-label={t('imports.pane.openingBalance')} className="imp-table__num">
              {a.link ? (
                <span className="ynr-dim">{t('imports.pane.itsOwn')}</span>
              ) : (
                fAmountNative(a.opening_balance, p.currency)
              )}
            </td>
          </tr>
          {a.match && a.chosen && (
            <tr className="ynr-link">
              <td colSpan={5}>
                <LinkSummary account={a} match={a.match} currency={p.currency} {...link} />
              </td>
            </tr>
          )}
        </tbody>
      ))}
    </table>
  )
}

// A blank category on an inflow is money to assign, as in YNAB; on a spend it is uncategorized.
const NO_CATEGORY: Record<PreviewTxn['kind'], string> = {
  income: 'imports.pane.readyToAssign',
  expense: 'imports.pane.uncategorized',
  transfer: '',
}

export function Transactions({ app, preview: p }: { app: BudgetAppInfo; preview: Preview }) {
  const t = useT()
  const rows = p.transaction_list
  if (!rows) return <Empty>{t('imports.pane.reviewAgainTxns')}</Empty>
  if (rows.length === 0)
    return <Empty>{t('imports.pane.noTransactions', { plan: planNoun(t, app) })}</Empty>
  return (
    <table className="imp-table ynr-table">
      <thead>
        <tr>
          <th>{t('imports.review.field.date')}</th>
          <th>{t('imports.pane.account')}</th>
          <th>{t('imports.review.field.payee')}</th>
          <th>{t('imports.review.field.memo')}</th>
          <th>{t('imports.review.field.category')}</th>
          <th className="imp-table__num">{t('imports.review.field.amount')}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((x, i) => (
          <tr key={i}>
            <td data-label={t('imports.review.field.date')} className="ynr-dim ynr-nowrap">
              {fDate(x.date)}
            </td>
            <td data-label={t('imports.pane.account')}>
              {x.kind === 'transfer' ? `${x.account ?? '?'} → ${x.to_account ?? '?'}` : x.account}
            </td>
            <td data-label={t('imports.review.field.payee')} className="imp-table__wrap">
              {x.payee ?? ''}
            </td>
            <td data-label={t('imports.review.field.memo')} className="imp-table__wrap ynr-dim">
              {x.memo ?? ''}
            </td>
            <td data-label={t('imports.review.field.category')} className="ynr-dim">
              {x.category ?? (NO_CATEGORY[x.kind] ? t(NO_CATEGORY[x.kind]) : '')}
            </td>
            <td data-label={t('imports.review.field.amount')} className="imp-table__num ynr-nowrap">
              {fAmountNative(x.amount, p.currency)}
            </td>
          </tr>
        ))}
      </tbody>
      {rows.length < p.transactions && (
        <tfoot>
          <tr>
            <td colSpan={6} className="ynr-dim">
              {t('imports.pane.newest', {
                shown: rows.length,
                total: p.transactions.toLocaleString(),
              })}
            </td>
          </tr>
        </tfoot>
      )}
    </table>
  )
}
