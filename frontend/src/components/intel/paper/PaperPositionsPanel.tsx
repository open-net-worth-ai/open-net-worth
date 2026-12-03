import { Panel, Tag } from '../../ui'
import { useFlag } from '../../../hooks/useFlag'
import { fCurrency, fDate } from '../../../utils/format'
import type { PaperPositionRow, PaperTrade } from '../../../api/paperTrading'
import { signedPct, toneOf } from '../following/following.format'
import { usePaperPositions } from './usePaper'
import { useT } from '../../../i18n'

/** The asset page's paper side of this instrument, under the real "Held at" table and apart
 *  from it: pretend money, so never added into the position's real figures. Where it is held on
 *  paper now, then every paper trade in it — a position sold out keeps its history. Nothing
 *  renders while `paper_trading` is off or it was never traded on paper. */
export function PaperPositionsPanel({ instrumentId }: { instrumentId: string | undefined }) {
  const t = useT()
  const on = useFlag('paper_trading') === true
  const data = usePaperPositions(instrumentId, on).data
  const positions = data?.positions ?? []
  const trades = data?.trades ?? []
  if (!on || (positions.length === 0 && trades.length === 0)) return null
  return (
    <Panel
      className="asd-pos-accounts"
      title={
        <span className="paper-title">
          {t('intel.paper.panel.onPaper')} <Tag>{t('intel.paper.tag')}</Tag>
        </span>
      }
    >
      {positions.length > 0 && <Positions rows={positions} />}
      {trades.length > 0 && <Trades rows={trades} />}
    </Panel>
  )
}

function Positions({ rows }: { rows: PaperPositionRow[] }) {
  const t = useT()
  return (
    <div className="paper-table-scroll">
      <table className="lots-table lots-table--accts">
        <thead>
          <tr>
            <th>{t('intel.paper.panel.colPortfolio')}</th>
            <th>{t('intel.paper.panel.colQuantity')}</th>
            <th>{t('intel.paper.panel.colValue')}</th>
            <th>{t('intel.paper.panel.colReturn')}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.portfolio_id}>
              <td>{r.portfolio_name}</td>
              <td>{r.quantity.toLocaleString(undefined, { maximumFractionDigits: 8 })}</td>
              <td>{r.value_home != null ? fCurrency(r.value_home, r.currency) : '—'}</td>
              <td className={toneOf(r.return_pct)}>{signedPct(r.return_pct)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Trades({ rows }: { rows: PaperTrade[] }) {
  const tr = useT()
  return (
    <div className="paper-table-scroll paper-trades">
      <table className="lots-table" aria-label={tr('intel.paper.panel.tradesLabel')}>
        <thead>
          <tr>
            <th>{tr('intel.paper.panel.colDate')}</th>
            <th>{tr('intel.paper.panel.colPortfolio')}</th>
            <th>{tr('intel.paper.panel.colTrade')}</th>
            <th>{tr('intel.paper.panel.colWhy')}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((t) => (
            <tr key={t.id}>
              <td>{fDate(t.at, 'short', 'auto')}</td>
              <td>{t.portfolio_name}</td>
              <td>{t.opening ? tr('intel.paper.panel.atStart', { label: t.label }) : t.label}</td>
              <td className="paper-trade-why">{t.note ?? ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
