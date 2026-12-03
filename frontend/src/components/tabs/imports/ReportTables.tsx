import { useT } from '../../../i18n'
import { Badge, CollapsibleSection, Stack, Text } from '../../ui'
import { YNAB_APP, type BudgetAppInfo } from '../automations/datasync/budgetApps'
import type { Check, Counts, Problem, Verification } from './runs'

// The tables of a run report. Rows are `<tr>`s, but on a phone each one stacks into labelled
// lines (`.imp-table` in index.css, from the `data-label` of each cell).

const ITEMS: { key: string; labelKey: string }[] = [
  { key: 'accounts', labelKey: 'imports.results.accounts' },
  { key: 'categories', labelKey: 'imports.results.categories' },
  { key: 'envelopes', labelKey: 'imports.results.envelopes' },
  { key: 'transactions', labelKey: 'imports.results.transactions' },
  { key: 'assigned', labelKey: 'imports.results.assignedMonths' },
]

const fmt = (v: number | string) =>
  typeof v === 'number'
    ? v.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    : v

const COUNT = new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 })

// A transaction count is a whole number; only money carries two decimals.
const show = (v: number | string, unit: Check['unit']) =>
  unit === 'count' && typeof v === 'number' ? COUNT.format(v) : fmt(v)

const signed = (v: number, unit: Check['unit']) => `${v > 0 ? '+' : ''}${show(v, unit)}`

export function ResultsTable({ counts }: { counts: Record<string, Counts> }) {
  const t = useT()
  const rows = ITEMS.flatMap((i) => {
    const c = counts[i.key]
    return c ? [{ ...i, c }] : []
  })
  if (rows.length === 0) {
    return (
      <Text size="sm" tone="faint">
        {t('imports.results.nothingBooked')}
      </Text>
    )
  }
  return (
    <table className="imp-table">
      <thead>
        <tr>
          <th>{t('imports.results.item')}</th>
          <th className="imp-table__num">{t('imports.results.created')}</th>
          <th className="imp-table__num">{t('imports.results.existing')}</th>
          <th className="imp-table__num">{t('imports.results.refused')}</th>
          <th className="imp-table__num">{t('imports.results.failed')}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(({ key, labelKey, c }) => (
          <tr key={key}>
            <td data-label={t('imports.results.item')}>{t(labelKey)}</td>
            <td data-label={t('imports.results.created')} className="imp-table__num">
              {c.created}
            </td>
            <td data-label={t('imports.results.existing')} className="imp-table__num">
              {c.existing}
            </td>
            <td data-label={t('imports.results.refused')} className="imp-table__num">
              {c.refused}
            </td>
            <td data-label={t('imports.results.failed')} className="imp-table__num">
              {c.failed}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export function ProblemList({ problems }: { problems: Problem[] }) {
  return (
    <Stack gap="--space-3">
      {problems.map((p, i) => (
        <div key={`${p.item}-${i}`}>
          <Text size="sm" weight={600}>
            {p.item}
          </Text>
          {p.reason && (
            <Text as="div" size="sm">
              {p.reason}
            </Text>
          )}
          {p.hint && (
            <Text as="div" size="xs" tone="faint">
              {p.hint}
            </Text>
          )}
        </div>
      ))}
    </Stack>
  )
}

function ChecksTable({ app, checks }: { app: BudgetAppInfo; checks: Check[] }) {
  const t = useT()
  return (
    <table className="imp-table">
      <thead>
        <tr>
          <th>{t('imports.checks.check')}</th>
          <th className="imp-table__num">{app.name}</th>
          {/* i18n-ignore */}
          <th className="imp-table__num">Open Net Worth</th>
          <th className="imp-table__num">{t('imports.checks.difference')}</th>
        </tr>
      </thead>
      <tbody>
        {checks.map((c, i) => (
          <tr key={`${c.check}-${i}`}>
            <td data-label={t('imports.checks.check')} className="imp-table__wrap">
              {c.check}
              {c.note && (
                <Text as="div" size="2xs" tone="faint">
                  {c.note}
                </Text>
              )}
            </td>
            <td data-label={app.name} className="imp-table__num">
              {show(c.ynab_value, c.unit)}
            </td>
            <td data-label="Open Net Worth" className="imp-table__num">
              {show(c.onw_value, c.unit)}
            </td>
            <td data-label={t('imports.checks.difference')} className="imp-table__num">
              {c.difference == null ? '—' : signed(c.difference, c.unit)}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

// Mismatches come first; the checks that agree stay one click away.
export function VerificationBody({
  app = YNAB_APP,
  verification: v,
}: {
  app?: BudgetAppInfo
  verification: Verification
}) {
  const t = useT()
  return (
    <Stack gap="--space-4">
      <Badge tone={v.ok ? 'pos' : 'neg'}>
        {v.ok
          ? t('imports.checks.allMatch')
          : t('imports.checks.toLook', { n: v.mismatches.length })}
      </Badge>
      {v.mismatches.length > 0 && <ChecksTable app={app} checks={v.mismatches} />}
      {!v.ok && (
        <Text size="xs" tone="faint">
          {t('imports.checks.mismatchNote')}
        </Text>
      )}
      {v.matches.length > 0 && (
        <CollapsibleSection title={t('imports.checks.showMatches', { n: v.matches.length })}>
          <ChecksTable app={app} checks={v.matches} />
        </CollapsibleSection>
      )}
    </Stack>
  )
}
