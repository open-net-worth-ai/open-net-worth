import { useFixedIncome } from '../../hooks/useFixedIncome'
import { fBase, fDate } from '../../utils/format'
import { CollapsibleSection, SummaryBar, Loading, ErrorState, EmptyState } from '../ui'
import type { StatCard } from '../ui'
import { useBreakpoint } from '../../hooks/useBreakpoint'
import { useT } from '../../i18n'

interface Props {
  // Bumped by the parent after a bond income event is recorded, so the card refetches.
  version?: number
}

// Human label for each bond subtype badge in the ladder list: a catalog key, or a literal
// abbreviation that reads the same in every language.
const SUBTYPE_LABEL: Record<string, { labelKey: string } | { text: string }> = {
  market: { labelKey: 'shared.bond.subtype.market' },
  ssb: { text: 'SSB' },
  tbill: { labelKey: 'shared.bond.subtype.tbill' },
  etf: { text: 'ETF' },
  fd: { labelKey: 'shared.bond.subtype.fd' },
}

/**
 * BondMaturityCard — a collapsible summary of upcoming maturities and the full ≤365d
 * maturity ladder. Renders nothing when the user holds no bonds (count === 0).
 * Data from GET /api/fixed-income via useFixedIncome.
 */
export function BondMaturityCard({ version }: Props) {
  const t = useT()
  const { data, loading, error } = useFixedIncome(version)
  const bp = useBreakpoint()
  // Open by default on desktop (md+), collapsed on mobile (<640px = only 'sm' label).
  const defaultOpen = bp !== 'sm'

  // Don't mount until we know there are bonds (avoids a flash on initial load).
  if (!loading && !error && data && data.count === 0) return null

  const subtypeLabel = (l: { labelKey: string } | { text: string } | undefined) =>
    l ? ('labelKey' in l ? t(l.labelKey) : l.text) : undefined

  const cards: StatCard[] = data
    ? [
        {
          label: t('shared.bond.matures30'),
          value: data.maturity_buckets.d30 > 0 ? fBase(data.maturity_buckets.d30) : '—',
        },
        {
          label: t('shared.bond.matures90'),
          value: data.maturity_buckets.d90 > 0 ? fBase(data.maturity_buckets.d90) : '—',
        },
        {
          label: t('shared.bond.matures1y'),
          value: data.maturity_buckets.y1 > 0 ? fBase(data.maturity_buckets.y1) : '—',
        },
      ]
    : []

  return (
    <CollapsibleSection
      title={t('shared.bond.title')}
      className="bond-maturity-card"
      defaultOpen={defaultOpen}
    >
      {loading && <Loading label={t('shared.bond.loading')} />}

      {!loading && error && <ErrorState message={t('shared.bond.loadError')} />}

      {!loading && !error && data && (
        <>
          {cards.length > 0 && <SummaryBar cards={cards} />}

          {data.maturity_ladder.length === 0 ? (
            <EmptyState title={t('shared.bond.emptyTitle')} body={t('shared.bond.emptyBody')} />
          ) : (
            <div className="bond-ladder-table">
              <div className="bond-ladder-row bond-ladder-row-head">
                <span className="bond-ladder-date">{t('shared.bond.col.matures')}</span>
                <span className="bond-ladder-name">{t('shared.bond.col.holding')}</span>
                <span className="bond-ladder-type">{t('shared.bond.col.type')}</span>
                <span className="bond-ladder-proceeds">
                  {t('shared.bond.col.proceeds', { currency: data.base_currency })}
                </span>
              </div>
              {data.maturity_ladder.map((row) => (
                <div key={row.instrument_id} className="bond-ladder-row">
                  <span className="bond-ladder-date">
                    {row.maturity_date ? fDate(row.maturity_date, 'short', 'always') : '—'}
                  </span>
                  <span className="bond-ladder-name">{row.name}</span>
                  <span className="bond-ladder-type">
                    {subtypeLabel(SUBTYPE_LABEL[row.subtype]) ?? row.subtype}
                  </span>
                  <span className="bond-ladder-proceeds">{fBase(row.proceeds_base)}</span>
                </div>
              ))}
            </div>
          )}
          {(data.ladder_excluded_count ?? 0) > 0 && (
            <p className="bond-ladder-footnote">
              {t('shared.bond.excluded', { count: data.ladder_excluded_count ?? 0 })}
            </p>
          )}
        </>
      )}
    </CollapsibleSection>
  )
}
