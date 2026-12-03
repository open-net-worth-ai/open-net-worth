// The manage view's three sub-blocks — the Lucius suggestion set, one alert row, and the
// ticker's additional news feeds. Split out of ManageAlerts.tsx for file size only;
// the DOM and class names are the prototype's, unchanged.
import { useRef, useState } from 'react'
import { Button, Money, Switch, TextField } from '../../ui'
import { Check, ChevronDown, ChevronRight, RefreshCw, LuciusMark, X } from '../../../ui/icons'
import {
  AFTER_SHORT,
  NEAR,
  OPSYM,
  afterFireFromCondition,
  CUSTOM_FEED_POLL_SECONDS,
  conditionChip,
  fmt,
  rowTitle,
} from './alertModel'
import type { AlertRecord } from './alertModel'
import { routeSummary, useAlertRouting } from './alertRouting'
import { useT } from '../../../i18n'

export interface SuggestionView {
  op: '>=' | '<='
  value: number
  name: string
  why: string
  note: string
}

export function SuggestionSet({
  sym,
  ccy,
  sugg,
  onSuggest,
  onAdd,
  onAddAll,
  onDismiss,
}: {
  sym: string
  ccy: string
  sugg: SuggestionView[] | null
  onSuggest: () => void
  onAdd: (s: SuggestionView) => void
  onAddAll: () => void
  onDismiss: (index: number) => void
}) {
  const t = useT()
  if (sugg === null) {
    return (
      <div className="pa-sugg">
        <span className="pa-sugg-ic">
          <LuciusMark size={15} strokeWidth={1.7} />
        </span>
        <span className="pa-sugg-b">
          <span className="pa-sugg-t">{t('intel.priceAlerts.sugg.notSure')}</span>
          <span className="pa-sugg-s">{t('intel.priceAlerts.sugg.canSuggest', { sym })}</span>
        </span>
        <Button variant="secondary" size="sm" className="pa-sugg-btn" onClick={onSuggest}>
          {t('intel.priceAlerts.sugg.suggest')}
        </Button>
      </div>
    )
  }
  if (sugg.length === 0) return null
  return (
    <div className="pa-sg">
      <div className="pa-sg-head">
        <span className="pa-sugg-ic">
          <LuciusMark size={15} strokeWidth={1.7} />
        </span>
        <span className="pa-sg-t">{t('intel.priceAlerts.sugg.count', { count: sugg.length })}</span>
        <Button variant="secondary" size="sm" onClick={onAddAll}>
          {t('intel.priceAlerts.sugg.addAll')}
        </Button>
        <button
          type="button"
          className="pa-sg-x"
          aria-label={t('intel.priceAlerts.sugg.again')}
          onClick={onSuggest}
        >
          <RefreshCw size={13} strokeWidth={2} />
        </button>
      </div>
      {sugg.map((s, k) => (
        <div className="pa-sg-row" key={k}>
          <span className="pa-sg-lvl">
            <i>{OPSYM[s.op]}</i>
            <Money>
              {ccy}
              {fmt(s.value)}
            </Money>
          </span>
          <span>
            <span className="pa-sg-why">{s.why}</span>
            <span className="pa-sg-note">{s.note}</span>
          </span>
          <span className="pa-sg-acts">
            <Button variant="primary" size="sm" onClick={() => onAdd(s)}>
              {t('intel.priceAlerts.sugg.add')}
            </Button>
            <button type="button" className="pa-sg-skip" onClick={() => onDismiss(k)}>
              {t('intel.priceAlerts.sugg.skip')}
            </button>
          </span>
        </div>
      ))}
    </div>
  )
}

/** Additional news sources. Each feed commits itself, like the per-alert toggles; a row commits
 * on blur and an empty one is dropped there, matching the upstream filter. */
export function TickerSettings({
  sym,
  feeds,
  feedLaneActive,
  onFeeds,
  onCommitFeeds,
}: {
  sym: string
  feeds: string[]
  /** Whether the hot RSS lane that fetches these feeds is running (null = not known yet). */
  feedLaneActive: boolean | null
  onFeeds: (next: string[]) => void
  onCommitFeeds: (next: string[]) => void
}) {
  const t = useT()
  const [feedsOpen, setFeedsOpen] = useState(false)
  const [saved, setSaved] = useState(false)
  const savedT = useRef<ReturnType<typeof setTimeout> | null>(null)
  const flash = () => {
    setSaved(true)
    if (savedT.current) clearTimeout(savedT.current)
    savedT.current = setTimeout(() => setSaved(false), 2200)
  }
  return (
    <div className="pa-set">
      <div className="pa-feeds">
        <button
          type="button"
          className="pa-feeds-head"
          aria-expanded={feedsOpen}
          onClick={() => setFeedsOpen((o) => !o)}
        >
          <span className="pa-feeds-t">{t('intel.priceAlerts.feeds.title')}</span>
          {feeds.length > 0 && (
            <span className="pa-feeds-n">
              {t('intel.priceAlerts.feeds.count', { count: feeds.length })}
            </span>
          )}
          <ChevronDown
            size={13}
            strokeWidth={2.2}
            className={'pa-feeds-cv' + (feedsOpen ? ' pa-feeds-cv--open' : '')}
          />
        </button>
        {feedsOpen && (
          <div className="pa-feeds-body">
            <p className="pa-feeds-help">
              {t('intel.priceAlerts.feeds.help', { sym, seconds: CUSTOM_FEED_POLL_SECONDS })}
              {feedLaneActive === false && ' ' + t('intel.priceAlerts.feeds.paused')}
            </p>
            {feeds.length > 0 && (
              <div className="pa-feed-rows">
                {feeds.map((u, i) => (
                  <div className="pa-feed-row" key={i}>
                    <TextField
                      value={u}
                      placeholder="https://example.com/feed.xml"
                      onChange={(e) => onFeeds(feeds.map((x, j) => (j === i ? e.target.value : x)))}
                      onBlur={() => {
                        const cleaned = feeds.filter((x, j) => (j === i ? x.trim() : true))
                        if (cleaned.length !== feeds.length) onFeeds(cleaned)
                        if (u.trim()) {
                          onCommitFeeds(cleaned)
                          flash()
                        }
                      }}
                    />
                    <button
                      type="button"
                      className="pa-feed-x"
                      aria-label={t('intel.priceAlerts.feeds.remove')}
                      onClick={() => {
                        const next = feeds.filter((_, j) => j !== i)
                        onFeeds(next)
                        onCommitFeeds(next)
                        flash()
                      }}
                    >
                      <X size={13} strokeWidth={2} />
                    </button>
                  </div>
                ))}
              </div>
            )}
            <div className="pa-feeds-foot">
              <Button
                variant="ghost"
                size="sm"
                className="pa-addfeed"
                disabled={feeds.length >= 5}
                onClick={() => onFeeds([...feeds, ''])}
              >
                {t('intel.priceAlerts.feeds.add')}
              </Button>
              <span className="pa-feeds-cap">
                {feeds.length >= 5
                  ? t('intel.priceAlerts.feeds.max')
                  : t('intel.priceAlerts.feeds.left', { left: 5 - feeds.length })}
              </span>
              <span
                className={'pa-saved' + (saved ? ' pa-saved--on' : '')}
                style={{ marginLeft: 'auto' }}
              >
                <Check size={11} strokeWidth={2.4} /> {t('intel.priceAlerts.feeds.saved')}
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

export function AlertRow({
  r,
  gap,
  ccy,
  chg,
  onEdit,
  onToggle,
}: {
  r: AlertRecord
  gap: number
  ccy: string
  chg: number | null
  onEdit: (r: AlertRecord) => void
  onToggle: (id: string, on: boolean) => void
}) {
  const routing = useAlertRouting()
  const t = useT()
  const enabled = r.enabled !== false
  const near = enabled && gap > 0 && gap <= NEAR
  const chip = conditionChip(r)
  const stat =
    r.kind === 'move'
      ? chg == null
        ? ''
        : t('intel.priceAlerts.manage.pctToday', { pct: `${chg >= 0 ? '+' : ''}${chg.toFixed(1)}` })
      : !Number.isFinite(gap)
        ? ''
        : gap <= 0
          ? t('intel.priceAlerts.row.past')
          : t('intel.priceAlerts.row.away', { pct: gap.toFixed(1) })
  const after = t(AFTER_SHORT[afterFireFromCondition(r)])
  const label = `${chip.sym} ${r.kind === 'move' ? '' : ccy}${chip.text}`
  return (
    <div className={'pa-item' + (enabled ? '' : ' pa-item--off')}>
      <button type="button" className="pa-item-main" onClick={() => onEdit(r)}>
        <span className="pa-chip">
          <i>{chip.sym}</i>
          {r.kind === 'move' ? (
            chip.text
          ) : (
            <Money>
              {ccy}
              {chip.text}
            </Money>
          )}
        </span>
        <span className="pa-body">
          <span className="pa-role">{rowTitle(r, ccy)}</span>
          <span className="pa-note">
            {after} · {routeSummary(r.channels ?? [], routing)}
            {r.note && r.note.trim() ? ' · ' + t('intel.priceAlerts.row.hasInstructions') : ''}
          </span>
        </span>
      </button>
      <span className={'pa-stat' + (near ? ' pa-stat--near' : '')}>{stat}</span>
      <Switch
        checked={enabled}
        disabled={!r.id}
        onChange={(e) => r.id && onToggle(r.id, e.target.checked)}
        aria-label={t(enabled ? 'intel.priceAlerts.row.turnOff' : 'intel.priceAlerts.row.turnOn', {
          label,
        })}
      />
      <button
        type="button"
        className="pa-item-go"
        onClick={() => onEdit(r)}
        aria-label={t('intel.priceAlerts.row.edit')}
      >
        <ChevronRight size={12} strokeWidth={2.2} className="pa-chev" />
      </button>
    </div>
  )
}
