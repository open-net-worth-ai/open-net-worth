import { useNavigate } from '@tanstack/react-router'
import { Panel, Stack, Text } from '../ui'
import { ArrowRight } from '../../ui/icons'
import { entityRefProps } from '../../utils/mentionable'
import { buildCtxFields } from '../../lucius/ctxFields'
import { filterByDescriptor } from '../../lucius/entityRegistry'
import { fBase, fDate, fPct, plClass, getCurrencySymbol, priceDigits } from '../../utils/format'
import type { AssetPosition } from '../../types/assetDetail'
import type { IncomeSummary } from '../../types/portfolio'
import { useT } from '../../i18n'
import { Trans } from '../../i18n/Trans'

interface Props {
  position: AssetPosition
  /** The instrument's ticker/symbol — the position block itself carries none. */
  symbol?: string
  /** Position-scoped dividend/interest/distribution income — fetched once by AssetDetailView
   *  and shared with PositionSubtab. Null while loading, on error, or for a merged
   *  multi-account holding (no single position_id to scope to). */
  income: IncomeSummary | null
  /** The instrument's asset class: a share's cost shows 2 decimals, a coin's up to 4. */
  assetClass?: string
}

function Row({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div className="asd-pos-row">
      <span className="asd-pos-label">{label}</span>
      <span className={`asd-pos-value money${tone ? ` ${tone}` : ''}`}>{value}</span>
    </div>
  )
}

// Rail summary only — the acquisition + realized lot tables now live in the Position subtab
// (the rail was too narrow for them). This card keeps the at-a-glance figures and links across.
export function YourPositionCard({ position, symbol, income, assetClass }: Props) {
  const navigate = useNavigate()
  const t = useT()
  const sym = getCurrencySymbol(position.cost_currency)
  const hasPL = position.unrealized_pl_base != null && position.unrealized_pl_pct != null
  const unvested = position.unvested

  return (
    <Panel
      title={t('intel.position.card.title')}
      // Decorative — the whole card already navigates to the Position tab (see the
      // clickable wrapper in AssetDetailView), same "See all" convention as the Price
      // Alerts/Analyst Consensus rail cards' header actions.
      actions={
        <span className="asd-rail-manage" aria-hidden="true">
          {t('intel.position.card.seeAll')} <ArrowRight size={12} />
        </span>
      }
      className="asd-rail-panel"
      {...(position.position_id
        ? {
            ...entityRefProps(
              'position',
              position.position_id,
              symbol ?? 'Position',
              `${symbol ?? ''} position`,
              `${position.qty} units`,
            ),
            'data-ctx': '',
            'data-ctx-type': 'position',
            'data-ctx-fields': buildCtxFields(
              filterByDescriptor('position', {
                symbol,
                quantity: position.qty,
                cost_currency: position.cost_currency,
              }),
            ),
            draggable: true,
          }
        : {})}
    >
      <Stack gap="--space-2">
        <Row
          label={t('intel.position.quantity')}
          value={position.qty.toLocaleString(undefined, { maximumFractionDigits: 8 })}
        />
        {position.cost_basis != null && (
          <>
            {/* Per-share stays in the NATIVE trading currency (what you actually paid per
                share) — but the total is base currency, same convention + derivation as
                PositionSubtab's "Avg cost" sub-caption (market value minus unrealized P&L,
                not cost_basis*qty converted at TODAY's rate): comparable to every other
                figure on this card (Market value/P&L/weight are all base already). */}
            <Row
              label={t('intel.position.costBasis')}
              value={`${sym}${position.cost_basis.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: priceDigits(assetClass) ?? 4 })}`}
            />
            {position.unrealized_pl_base != null && (
              <Row
                label={t('intel.position.card.totalCostBasis')}
                value={fBase(position.market_value_base - position.unrealized_pl_base)}
              />
            )}
          </>
        )}
        <Row label={t('intel.position.marketValue')} value={fBase(position.market_value_base)} />
        <Row label={t('intel.position.card.weight')} value={fPct(position.weight_pct)} />
        {hasPL && (
          <Row
            label={t('intel.position.unrealizedPl')}
            value={`${fBase(position.unrealized_pl_base!)} (${fPct(position.unrealized_pl_pct!, { sign: true })})`}
            tone={plClass(position.unrealized_pl_base)}
          />
        )}
        <Row
          label={t('intel.position.dividends')}
          value={income ? fBase(income.trailing_12m_base) : '—'}
        />
        {unvested && (
          <div className="asd-pos-unvested">
            <Row
              label={t('intel.position.unvested')}
              value={t('intel.position.card.units', {
                units: unvested.units.toLocaleString(undefined, { maximumFractionDigits: 4 }),
              })}
              tone="muted"
            />
            <Row
              label={t('intel.position.card.unvestedValue')}
              value={fBase(unvested.market_value_base)}
              tone="muted"
            />
            {unvested.next_vest && (
              <Text size="xs" tone="faint">
                <Trans
                  k="intel.position.card.nextVest"
                  values={{
                    date: fDate(unvested.next_vest.date, 'short', 'always'),
                    units: (
                      <span className="money">
                        {unvested.next_vest.units.toLocaleString(undefined, {
                          maximumFractionDigits: 4,
                        })}
                      </span>
                    ),
                  }}
                />
              </Text>
            )}
            <button
              type="button"
              className="asd-pos-unvested-link"
              onClick={(e) => {
                e.stopPropagation()
                navigate({ to: '/investments', search: { sub: 'equity' } } as never)
              }}
            >
              {t('intel.position.card.viewGrant')} <ArrowRight size={13} aria-hidden="true" />
            </button>
          </div>
        )}
      </Stack>
    </Panel>
  )
}
