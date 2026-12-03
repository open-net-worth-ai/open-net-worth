// Risk — concentration & risk panel. Verbatim port of prototype Risk() (non-editing view).
// Shows top 5 single-name concentrations with flag when a position exceeds the guideline.

import { useState } from 'react'
import { fBase } from '../../../utils/format'
import { Button, Badge } from '../../ui'
import type { UntrackedExcluded } from '../../../types/aggregates'
import { UntrackedNote } from './UntrackedHoldings'
import { Tooltip } from '../../ui/Tooltip'
import { splitDetail, splitLine, type RiskSplit } from './riskSplit'
import { useT } from '../../../i18n'
import { Trans } from '../../../i18n/Trans'

interface RiskRow {
  nm: string
  pct: number
  val: number
  hot: boolean
  split?: RiskSplit
}

interface Props {
  risk: RiskRow[]
  grand: number
  guideline?: number
  dropPct?: number
  /** Brokerage total accounts' holdings not entered — out of the shares, said under them. */
  untracked?: UntrackedExcluded | null
  onSaveSettings?: (s: { guideline: number; dropPct: number }) => void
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

export function Risk({ risk, guideline = 20, dropPct = 30, untracked, onSaveSettings }: Props) {
  const t = useT()
  const [editing, setEditing] = useState(false)
  const [g, setG] = useState(guideline)
  const [dp, setDp] = useState(dropPct)

  const max = Math.max(...risk.map((r) => r.pct), 1)
  // `hot` is the server's one breach rule (investments_book.concentration_by_name); the
  // browser re-deriving it from `guideline` is how a second rule grows.
  const flagged = risk.find((r) => r.hot)
  const flagCount = risk.filter((r) => r.hot).length
  const dropCost = flagged ? flagged.val * (dropPct / 100) : 0

  if (editing) {
    return (
      <Card title={t('investments.risk.settingsTitle')}>
        <div className="mk-tgt-edit">
          <div className="mk-set-row">
            <span className="mk-set-lbl">
              {t('investments.risk.guideline')}
              <span className="mk-set-sub">{t('investments.risk.guidelineSub')}</span>
            </span>
            <span className="mk-set-field">
              <input
                className="mk-tgt-input"
                type="number"
                min="1"
                max="100"
                value={g}
                onChange={(e) =>
                  setG(
                    e.target.value === '' ? 0 : Math.max(1, Math.min(100, Number(e.target.value))),
                  )
                }
              />
              %
            </span>
          </div>
          <div className="mk-set-row">
            <span className="mk-set-lbl">
              {t('investments.risk.stress')}
              <span className="mk-set-sub">{t('investments.risk.stressSub')}</span>
            </span>
            <span className="mk-set-field">
              <input
                className="mk-tgt-input"
                type="number"
                min="1"
                max="100"
                value={dp}
                onChange={(e) =>
                  setDp(
                    e.target.value === '' ? 0 : Math.max(1, Math.min(100, Number(e.target.value))),
                  )
                }
              />
              %
            </span>
          </div>
        </div>
        <div className="mk-tgt-foot">
          <Button
            variant="primary"
            size="sm"
            onClick={() => {
              onSaveSettings?.({ guideline: g || 20, dropPct: dp || 30 })
              setEditing(false)
            }}
          >
            {t('investments.risk.save')}
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setEditing(false)}>
            {t('investments.risk.cancel')}
          </Button>
        </div>
      </Card>
    )
  }

  return (
    <Card
      title={t('investments.risk.title')}
      meta={
        <span className="mk-risk-meta">
          {flagged ? (
            <Badge tone="warn">{t('investments.risk.flags', { count: flagCount })}</Badge>
          ) : (
            <Badge tone="pos">{t('investments.risk.ok')}</Badge>
          )}
          <button
            className="mk-card-edit"
            style={{ marginLeft: 0 }}
            onClick={() => setEditing(true)}
          >
            {t('investments.risk.adjust')}
          </button>
        </span>
      }
    >
      <div className="mk-risk">
        {risk.map((r) => {
          const hot = r.hot
          return (
            <div className="mk-risk-row" key={r.nm}>
              {r.split ? (
                <Tooltip label={splitDetail(r.split)} multiline>
                  <span className="mk-risk-nm" tabIndex={0}>
                    {r.nm} ⊕
                  </span>
                </Tooltip>
              ) : (
                <span className="mk-risk-nm">{r.nm}</span>
              )}
              <span className="mk-risk-track">
                <span
                  className="mk-risk-fill"
                  style={{
                    width: (r.pct / max) * 100 + '%',
                    background: hot ? 'var(--warn)' : 'var(--muted)',
                  }}
                />
              </span>
              <span
                className="mk-risk-pct money"
                style={{ color: hot ? 'var(--warn)' : 'var(--ink)' }}
              >
                {Math.round(r.pct)}%
              </span>
              {r.split && (
                <Tooltip label={splitDetail(r.split)} multiline>
                  <span className="mk-risk-split">{splitLine(r.split)}</span>
                </Tooltip>
              )}
            </div>
          )
        })}
      </div>
      {flagged && (
        <div className="mk-stress">
          <span className="mk-stress-mark">⚠</span>
          <span>
            <Trans
              k="investments.risk.stressLine"
              values={{
                pct: Math.round(dropPct),
                name: flagged.nm,
                loss: <b className="mask">−{fBase(dropCost)}</b>,
              }}
            />
          </span>
        </div>
      )}
      {untracked && <UntrackedNote u={untracked} action="concentration" />}
    </Card>
  )
}
