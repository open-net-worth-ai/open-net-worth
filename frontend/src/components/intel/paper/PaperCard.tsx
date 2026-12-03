import { AutopilotTag } from './AutopilotTag'
import { Donut } from '../following/Donut'
import { signedPct, toneOf } from '../following/following.format'
import { fCurrency } from '../../../utils/format'
import type { PaperCard as Card } from '../../../api/paperTrading'
import { useT } from '../../../i18n'

/** One paper portfolio, built as a Copy Trading card (the tab already says Paper, so no
 *  Paper chip): name, source, its return against the
 *  benchmark, its two newest trades, and a ring of what it holds. The whole card opens it. */
export function PaperCard({ p, onOpen }: { p: Card; onOpen: () => void }) {
  const tr = useT()
  const gap =
    p.return_pct != null && p.benchmark_return_pct != null
      ? p.return_pct - p.benchmark_return_pct
      : null
  return (
    <button
      type="button"
      className="fol-card"
      onClick={onOpen}
      aria-label={tr('intel.paper.card.open', { name: p.name })}
    >
      <div className="fol-card-main">
        <div className="fol-card-name paper-card-name">
          <span className="paper-card-title" title={p.name}>
            {p.name}
          </span>
          {p.autopilot_mode === 'auto' && <AutopilotTag />}
        </div>
        <div className="fol-card-who">
          {/* A cash start names nothing; the line keeps its height so cards stay aligned. */}
          {[p.source_label, p.run_no > 1 ? tr('intel.paper.card.run', { n: p.run_no }) : '']
            .filter(Boolean)
            .join(' · ') || ' '}
        </div>
        <div className="fol-card-ret">
          <span className={toneOf(p.return_pct)}>{signedPct(p.return_pct)}</span>
          <span className="fol-card-period">{tr('intel.paper.card.day', { n: p.day_count })}</span>
        </div>
        {gap != null && (
          <div className="fol-card-vs">
            <span>
              {p.benchmark} {signedPct(p.benchmark_return_pct)}
            </span>
            <span className={toneOf(gap)}>{signedPct(gap, 'pts')}</span>
          </div>
        )}
        <div className="fol-card-moves">
          {p.recent_trades.map((t) => (
            <div key={`${t.at}-${t.label}`} className="fol-card-move">
              <b>{t.symbol ?? ''}</b>
              <span className={t.side === 'buy' ? 'up' : 'down'}>
                {t.side === 'buy' ? tr('intel.paper.bought') : tr('intel.paper.sold')}
              </span>
              <span className="fol-card-detail">
                {t.label.split(' at ')[1]
                  ? tr('intel.paper.card.atPrice', { price: t.label.split(' at ')[1] })
                  : ''}
              </span>
            </div>
          ))}
        </div>
        <div className="fol-card-updated">
          {p.value != null
            ? fCurrency(p.value, p.home_currency, { maximumFractionDigits: 0 })
            : '—'}
          {p.open_orders > 0 && ` · ${tr('intel.paper.card.openOrders', { count: p.open_orders })}`}
        </div>
      </div>
      <div className="fol-card-ring">
        <Donut weights={p.weights} count={p.holdings_count} size={160} />
      </div>
    </button>
  )
}
