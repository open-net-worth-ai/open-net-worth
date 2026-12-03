import { useT } from '../../../i18n'
import { fAmountNative, fDate } from '../../../utils/format'
import { Checkbox, Stack } from '../../ui'
import { PMSelect } from '../accounts/ds'
import type { BudgetAppInfo } from '../automations/datasync/budgetApps'
import type { LinkMatch, PreviewAccount } from './runs'

// Where an account of the budget goes in this book, in a review: a new account or one already
// here, and what that link matches and adds. The server answers each choice with a re-check.

export interface LinkProps {
  app: BudgetAppInfo
  links: Record<string, string>
  checking: boolean
  onLink: (ynabId: string, accountId: string) => void
  sameAs: Record<string, string>
  onSameAs: (next: Record<string, string>) => void
}

// A new account, or one already here of a type and currency the plan's account fits.
export function Destination({
  account: a,
  links,
  checking,
  onLink,
}: { account: PreviewAccount } & LinkProps) {
  const t = useT()
  if (a.link && !a.chosen)
    return <span className="ynr-dim">{t('imports.link.linked', { name: a.link.name })}</span>
  if (!a.id || !a.candidates?.length)
    return <span className="ynr-dim">{t('imports.link.newAccount')}</span>
  return (
    <PMSelect
      className="ynr-dest"
      ariaLabel={t('imports.link.whereGoes', { name: a.name })}
      value={links[a.id] ?? ''}
      disabled={checking}
      options={[
        { value: '', label: t('imports.link.newAccount') },
        ...a.candidates.map((c) => ({
          value: c.id,
          label: t('imports.review.use', { name: c.name }),
        })),
      ]}
      onChange={(v) => onLink(a.id!, v)}
    />
  )
}

export function LinkSummary({
  account: a,
  match: m,
  currency,
  app,
  checking,
  sameAs,
  onSameAs,
}: { account: PreviewAccount; match: LinkMatch; currency: string } & LinkProps) {
  const t = useT()
  if (checking) return <span className="ynr-dim">{t('imports.link.checking')}</span>
  const here = a.link?.name ?? t('imports.link.theAccount')
  const parts = [
    t('imports.link.alreadyIn', {
      count: m.matched,
      n: m.matched.toLocaleString(),
      here,
    }),
    t('imports.link.added', { n: m.added.toLocaleString() }),
  ]
  if (m.to_check > 0) parts.push(t('imports.link.toCheck', { n: m.to_check.toLocaleString() }))
  const money = (n: number) => fAmountNative(n, currency)
  return (
    <Stack gap="--space-2">
      <span>{parts.join('. ')}.</span>
      {m.own_only > 0 && (
        <span className="ynr-dim">
          {t('imports.link.ownOnly', {
            count: m.own_only,
            n: m.own_only.toLocaleString(),
            here,
            app: app.name,
          })}
        </span>
      )}
      {m.pairs.length > 0 && (
        <>
          <span className="ynr-dim">{t('imports.link.pairsNote')}</span>
          <ul className="ynr-pairs">
            {m.pairs.map((x) => (
              <li key={x.ref}>
                <Checkbox
                  checked={sameAs[x.ref] === x.existing.id}
                  onChange={(e) => {
                    const next = { ...sameAs }
                    if (e.target.checked) next[x.ref] = x.existing.id
                    else delete next[x.ref]
                    onSameAs(next)
                  }}
                  label={t('imports.link.sameAs', {
                    payee: x.existing.payee ?? t('imports.common.noPayee'),
                    date: fDate(x.existing.date),
                    amount: money(x.existing.amount),
                  })}
                  description={t('imports.link.theirs', {
                    app: app.name,
                    payee: x.payee ?? t('imports.common.noPayee'),
                    date: fDate(x.date),
                    amount: money(x.amount),
                  })}
                />
              </li>
            ))}
          </ul>
        </>
      )}
    </Stack>
  )
}
