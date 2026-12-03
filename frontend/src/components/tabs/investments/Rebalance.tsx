// Rebalance — rebalancing suggestions panel. Verbatim port of prototype Rebalance().
// Shows trades needed to bring each asset class back to its target allocation.

import { fBase } from '../../../utils/format'
import { useChatComposerOptional } from '../../../state/chatComposer'
import { LuciusMark } from '../../../ui/icons'
import { Button } from '../../ui'
import { MaskedText } from '../../ui/MaskedText'
import type { UntrackedExcluded } from '../../../types/aggregates'
import { UntrackedNote } from './UntrackedHoldings'
import { useT, type TFunction } from '../../../i18n'

interface AllocRow {
  cls: string
  cur: number // ROUNDED, display only
  tgt: number // ROUNDED, display only
  // Unrounded, server-computed (backend/services/investments_book.py `_sections`) — MATH-38:
  // sizing a trade off the rounded cur/tgt compounded the rounding into real money (book
  // 1,000,000, current 32.6%, target 29.4% → the true trade is -32,000, the rounded one -40,000).
  driftPp: number
  tradeBase: number
}

interface Props {
  alloc: AllocRow[]
  // Drift (pp) at/above which a class is flagged — the server's ONE constant
  // (rebalance.DRIFT_FLAG_PP), never a number of our own (MATH-37).
  thresholdPp: number
  /** Brokerage total accounts' holdings not entered — out of the trades, said under them. */
  untracked?: UntrackedExcluded | null
}

function Card({
  title,
  meta,
  children,
}: {
  title: string
  meta?: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <div className="mk-card">
      <div className="mk-card-head">
        <span className="mk-card-title">{title}</span>
        {meta && <span className="mk-card-meta">{meta}</span>}
      </div>
      <div className="mk-card-body">{children}</div>
    </div>
  )
}

/** The request a tap on "Place with Lucius" types into the composer — never sent on its own. */
function rebalancePrompt(t: TFunction, trades: { act: string; cls: string }[]): string {
  const list = trades
    .map((trade) =>
      trade.act === 'trim'
        ? t('investments.rebalance.promptTrim', { cls: trade.cls })
        : t('investments.rebalance.promptBuy', { cls: trade.cls }),
    )
    .join(', ')
  return t('investments.rebalance.prompt', { list })
}

export function Rebalance({ alloc, thresholdPp, untracked }: Props) {
  const t = useT()
  const composer = useChatComposerOptional()
  const hasTargets = alloc.some((a) => a.tgt > 0)
  const untrackedNote = untracked ? <UntrackedNote u={untracked} action="rebalance" /> : null

  if (!hasTargets) {
    return (
      <Card title={t('investments.rebalance.title')} meta={t('investments.rebalance.noTargets')}>
        <div style={{ fontSize: 12.5, color: 'var(--faint)' }}>
          {t('investments.rebalance.setTargetsHint')}
        </div>
        {untrackedNote}
      </Card>
    )
  }

  // Trade size and direction come straight from the server (`driftPp`/`tradeBase`) — never
  // re-derived from the rounded `cur`/`tgt` display percents (MATH-38).
  const trades = alloc
    .filter((a) => Math.abs(a.driftPp) >= thresholdPp)
    .map((a) => ({
      act: a.driftPp > 0 ? 'trim' : 'buy',
      cls: a.cls,
      amt: a.tradeBase,
      why:
        a.driftPp > 0
          ? t('investments.rebalance.whyTrim', { cls: a.cls, cur: a.cur, tgt: a.tgt })
          : t('investments.rebalance.whyTopUp', { cls: a.cls, cur: a.cur, tgt: a.tgt }),
    }))
    .sort((a, b) => Math.abs(b.amt) - Math.abs(a.amt))

  return (
    <Card
      title={t('investments.rebalance.title')}
      meta={
        trades.length
          ? t('investments.rebalance.trades', { count: trades.length })
          : t('investments.rebalance.onTarget')
      }
    >
      {trades.length ? (
        <div className="mk-rb">
          {trades.map((trade, i) => (
            <div className="mk-rb-row" key={i}>
              <span className={`mk-rb-act ${trade.act}`}>
                {trade.act === 'trim'
                  ? t('investments.rebalance.trim')
                  : t('investments.rebalance.buy')}
              </span>
              <span className="mk-rb-cls">{trade.cls}</span>
              <span
                className="mk-rb-amt mask"
                style={{ color: trade.amt < 0 ? 'var(--bad)' : 'var(--good)' }}
              >
                {(trade.amt < 0 ? '−' : '+') + fBase(Math.abs(trade.amt))}
              </span>
              <span className="mk-rb-why">
                <MaskedText>{trade.why}</MaskedText>
              </span>
            </div>
          ))}
        </div>
      ) : (
        <div style={{ fontSize: 12.5, color: 'var(--faint)' }}>
          {t('investments.rebalance.alreadyOnTarget')}
        </div>
      )}
      {trades.length > 0 && (
        <div className="mk-rb-foot">
          {composer && (
            <div className="mk-rb-actions">
              <Button
                variant="primary"
                size="sm"
                className="fi-lucius"
                iconLeft={<LuciusMark size={14} aria-hidden="true" />}
                onClick={() => {
                  composer.setPendingText(rebalancePrompt(t, trades))
                  composer.requestOpen()
                }}
              >
                {t('investments.rebalance.placeWithLucius')}
              </Button>
            </div>
          )}
          <div className="mk-rb-note">{t('investments.rebalance.note')}</div>
        </div>
      )}
      {untrackedNote}
    </Card>
  )
}
