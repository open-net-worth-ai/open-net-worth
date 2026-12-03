import { useEffect, useState } from 'react'
import { LuciusMark, X, RefreshCw, ArrowRight } from '../../ui/icons'
import { Button } from '../ui'
import { Spark } from '../../lucius/identity'
import { getCurrencySymbol } from '../../utils/format'
import { luciusSuggestAlerts, luciusReviewList } from '../../utils/luciusEngine'
import type {
  AlertSuggestion,
  LuciusAsset,
  LuciusContext,
  LuciusFinding,
  LuciusReviewItem,
} from '../../utils/luciusEngine'
import { useT } from '../../i18n'

// Lucius PROPOSES; the user disposes. None of these surfaces mutate watchlist
// state on their own — every suggestion is a card the user adds, edits, or skips.

function opSym(op: 'above' | 'below'): string {
  return op === 'above' ? '≥' : '≤'
}

// ── Draft / Rewrite link (instruction fields) ─────────────────────────────────

export function LuciusDraftLink({ label, onDraft }: { label?: string; onDraft: () => void }) {
  const t = useT()
  const [thinking, setThinking] = useState(false)
  function run() {
    setThinking(true)
    setTimeout(() => {
      setThinking(false)
      onDraft()
    }, 550)
  }
  return (
    <button type="button" className="intel-lx-draft" disabled={thinking} onClick={run}>
      <span className={thinking ? 'lx-pulse' : ''}>
        <LuciusMark size={11} />
      </span>
      {thinking ? t('intel.assist.drafting') : (label ?? t('intel.assist.draftWithLucius'))}
    </button>
  )
}

// ── Per-ticker alert suggestions (inside the Price Alerts modal) ───────────────

export function LuciusAlertSuggest({
  asset,
  ctx,
  onAdd,
}: {
  asset: LuciusAsset
  ctx: LuciusContext
  onAdd: (s: AlertSuggestion) => void
}) {
  const [phase, setPhase] = useState<'idle' | 'thinking' | 'shown'>('idle')
  const [items, setItems] = useState<AlertSuggestion[]>([])
  const sym = getCurrencySymbol(asset.ccy)
  const t = useT()

  function generate() {
    setPhase('thinking')
    setTimeout(() => {
      setItems(luciusSuggestAlerts(asset, ctx))
      setPhase('shown')
    }, 800)
  }
  function take(s: AlertSuggestion, i: number) {
    onAdd(s)
    setItems((its) => its.filter((_, j) => j !== i))
  }
  function dismiss(i: number) {
    setItems((its) => its.filter((_, j) => j !== i))
  }

  if (phase === 'idle') {
    return (
      <div className="lx-surface intel-lx-idle">
        <span className="lx-mark">
          <LuciusMark size={13} />
        </span>
        <div className="intel-lx-idle-body">
          <div className="intel-lx-idle-title">{t('intel.assist.notSure')}</div>
          <div className="intel-lx-idle-sub">
            {t('intel.assist.canSuggest', { symbol: asset.symbol })}
          </div>
        </div>
        <Button
          size="sm"
          variant="primary"
          className="fi-lucius intel-lx-suggest-cta"
          iconLeft={<Spark size={15} ariaHidden />}
          onClick={generate}
        >
          {t('intel.assist.suggestAlerts')}
        </Button>
      </div>
    )
  }
  if (phase === 'thinking') {
    return (
      <div className="lx-surface">
        <div className="lx-thinking">
          <span className="lx-pulse">
            <LuciusMark size={13} />
          </span>
          {t('intel.assist.reading', { symbol: asset.symbol })}
        </div>
      </div>
    )
  }
  return (
    <div className="lx-surface intel-lx-shown">
      <div className="intel-lx-shown-head">
        <span className="lx-mark lx-mark--sm">
          <LuciusMark size={12} />
        </span>
        <span className="intel-lx-shown-title">
          {items.length
            ? t('intel.assist.suggests', { count: items.length })
            : t('intel.assist.allHandled')}
        </span>
        <div className="intel-lx-shown-actions">
          {items.length > 1 && (
            <button
              type="button"
              className="intel-lx-addall"
              onClick={() => {
                items.forEach(onAdd)
                setItems([])
              }}
            >
              {t('intel.assist.addAll')}
            </button>
          )}
          <button
            type="button"
            className="intel-lx-regen"
            title={t('intel.assist.regenerate')}
            aria-label={t('intel.assist.regenerate')}
            onClick={generate}
          >
            <RefreshCw size={14} aria-hidden="true" />
          </button>
        </div>
      </div>
      {items.length === 0 ? (
        <div className="intel-lx-empty">
          {t('intel.assist.addedWhatYouNeed')}{' '}
          <button type="button" className="intel-lx-more" onClick={generate}>
            {t('intel.assist.suggestMore')} <ArrowRight size={13} aria-hidden="true" />
          </button>
        </div>
      ) : (
        <div className="intel-lx-sugs">
          {items.map((s, i) => (
            <div key={i} className="intel-lx-sug">
              <span className="intel-lx-sug-chip">
                {opSym(s.op)} {sym}
                {s.value.toLocaleString()}
              </span>
              <div className="intel-lx-sug-body">
                <div className="intel-lx-sug-why">{s.why}</div>
                <div className="intel-lx-sug-note">
                  <span className="intel-lx-sug-note-label">
                    {t('intel.assist.instructionLabel')}
                  </span>
                  {s.note}
                </div>
              </div>
              <div className="intel-lx-sug-actions">
                <button type="button" className="intel-lx-sug-add" onClick={() => take(s, i)}>
                  {t('intel.assist.add')}
                </button>
                <button type="button" className="intel-lx-sug-skip" onClick={() => dismiss(i)}>
                  {t('intel.assist.skip')}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

// ── Whole-list review (inside the workspace list view) ─────────────────────────

export function LuciusReviewButton({ active, onClick }: { active: boolean; onClick: () => void }) {
  const t = useT()
  return (
    <Button
      size="sm"
      variant="primary"
      className="fi-lucius intel-lx-review-btn"
      iconLeft={<Spark size={15} ariaHidden />}
      aria-pressed={active}
      onClick={onClick}
    >
      {t('intel.assist.reviewWithLucius')}
    </Button>
  )
}

const SEV_COLOR: Record<LuciusFinding['sev'], string> = {
  gap: 'var(--warn)',
  risk: 'var(--bad)',
  info: 'var(--faint)',
}

export function LuciusReviewPanel({
  listName,
  listMuted,
  items,
  ctx,
  onFix,
  onClose,
}: {
  listName: string
  listMuted: boolean
  items: LuciusReviewItem[]
  ctx: LuciusContext
  onFix: (finding: LuciusFinding) => void
  onClose: () => void
}) {
  const tr = useT()
  const [thinking, setThinking] = useState(true)
  const [result, setResult] = useState<ReturnType<typeof luciusReviewList> | null>(null)

  useEffect(() => {
    setThinking(true)
    const t = setTimeout(() => {
      setResult(luciusReviewList({ name: listName, muted: listMuted, items }, ctx))
      setThinking(false)
    }, 850)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listName])

  return (
    <div className="lx-surface intel-lx-review">
      {thinking || !result ? (
        <div className="lx-thinking">
          <span className="lx-pulse">
            <LuciusMark size={13} />
          </span>
          {tr('intel.assist.reviewing', { name: listName })}
        </div>
      ) : (
        <>
          <div className="intel-lx-review-head">
            <span className="lx-mark">
              <LuciusMark size={13} />
            </span>
            <div className="intel-lx-review-headbody">
              <div className="intel-lx-review-eyebrow">{tr('intel.assist.reviewEyebrow')}</div>
              <div className="intel-lx-review-headline">{result.headline}</div>
            </div>
            <button
              type="button"
              className="intel-lx-review-close"
              onClick={onClose}
              aria-label={tr('intel.assist.closeReview')}
            >
              <X size={11} />
            </button>
          </div>
          {result.findings.map((f) => (
            <div key={f.key} className="intel-lx-finding">
              <span
                className="intel-lx-finding-dot"
                style={{ background: SEV_COLOR[f.sev] }}
                aria-hidden
              />
              <div className="intel-lx-finding-body">
                <div className="intel-lx-finding-title">{f.title}</div>
                <div className="intel-lx-finding-text">{f.text}</div>
              </div>
              {!f.noCta && f.cta && (
                <button type="button" className="intel-lx-finding-cta" onClick={() => onFix(f)}>
                  {f.cta}
                </button>
              )}
            </div>
          ))}
        </>
      )}
    </div>
  )
}
