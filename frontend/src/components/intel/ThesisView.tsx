import { Plus } from 'lucide-react'
import { useChatComposerOptional } from '../../state/chatComposer'
import { BuildWithLucius } from './BuildWithLucius'
import { Button, InfoPopover } from '../ui'
import type { InvestmentThesis } from '../../types/assetDetail'
import { BREAKS_IF_LABEL, thesisLevels, type ROLES, type ThesisLevel } from './thesisFields'
import { t as translateNow, useT } from '../../i18n'

// ThesisView — the one read view of a stock's investment thesis: its reason, what would break it
// and its price levels against today's price. The asset page's Your Thesis card and the alerts
// screen's Why you're watching both show it, with an Edit button that swaps in ThesisEditor.

function distance(level: number, price: number): string {
  const d = (level / price - 1) * 100
  return `${d >= 0 ? '+' : '−'}${Math.abs(d).toFixed(1)}%`
}

function PriceBar({
  thesis,
  levels,
  price,
  fmt,
}: {
  thesis: InvestmentThesis
  levels: ThesisLevel[]
  price: number
  fmt: (v: number) => string
}) {
  const t = useT()
  const zoneLow = thesis.buy_below != null ? (thesis.buy_above ?? null) : null
  const points = [price, ...levels.map((l) => l.at), ...(zoneLow != null ? [zoneLow] : [])]
  const lo = Math.min(...points) * 0.9
  const hi = Math.max(...points) * 1.05
  const pct = (v: number) => `${(((v - lo) / (hi - lo)) * 100).toFixed(2)}%`
  const zoneFrom =
    thesis.buy_below != null ? (zoneLow ?? Math.max(lo, thesis.buy_below * 0.88)) : null
  const label = t('intel.thesis.bar.label', {
    price: fmt(price),
    levels: levels.map((l) => `${l.label} ${l.value}`).join(', '),
  })
  return (
    <div className="asd-thesis-bar" role="img" aria-label={label}>
      <div className="asd-thesis-track" />
      {thesis.buy_below != null && zoneFrom != null && (
        <div
          className="asd-thesis-zone"
          style={{
            left: pct(zoneFrom),
            width: `${(((thesis.buy_below - zoneFrom) / (hi - lo)) * 100).toFixed(2)}%`,
          }}
        />
      )}
      {levels
        .filter((l) => l.key !== 'zone')
        .map((l) => (
          <div
            key={l.key}
            className={`asd-thesis-tick asd-thesis-tick--${l.key}`}
            style={{ left: pct(l.at) }}
          />
        ))}
      <div className="asd-thesis-now" style={{ left: pct(price) }} />
      <div className="asd-thesis-now-label" style={{ left: pct(price) }}>
        {fmt(price)}
      </div>
    </div>
  )
}

/** No thesis yet: the prompt is the button that starts one. */
/** The brief "Build with Lucius" hands the chat: interview the user one question at a time for
 *  every field the thesis form has, ground suggestions in their real position and the news, then
 *  save it. Held and watched differ the way the form does (role/breaks-if/stop/trim vs buy zone
 *  and fair value). */
export function thesisBuildPrompt(sym: string, held: boolean): string {
  return translateNow(held ? 'intel.thesis.buildPrompt.held' : 'intel.thesis.buildPrompt.watched', {
    sym,
  })
}

export function ThesisStart({
  sym,
  held,
  onClick,
  instrumentId,
}: {
  sym: string
  held: boolean
  onClick: () => void
  /** With it (and a chat to send to), a second button builds the thesis with Lucius. */
  instrumentId?: string
}) {
  const composer = useChatComposerOptional()
  const t = useT()
  const blurb = held
    ? t('intel.thesis.start.blurbHeld', { sym })
    : t('intel.thesis.start.blurbWatched', { sym })
  if (!composer || !instrumentId) {
    return (
      <Button
        variant="secondary"
        size="sm"
        iconLeft={<Plus size={13} aria-hidden="true" />}
        onClick={onClick}
      >
        {held
          ? t('intel.thesis.start.writeHeld', { sym })
          : t('intel.thesis.start.writeWatched', { sym })}
      </Button>
    )
  }
  // The same pair as an empty alerts card: Build with Lucius, then the manual way.
  return (
    <div className="asd-thesis-start">
      <p className="asd-thesis-start-blurb">{blurb}</p>
      <div className="asd-alerts-start">
        <BuildWithLucius
          sym={sym}
          instrumentId={instrumentId}
          prompt={thesisBuildPrompt(sym, held)}
        />
        <Button
          variant="secondary"
          size="sm"
          iconLeft={<Plus size={14} aria-hidden="true" />}
          onClick={onClick}
        >
          {t('intel.thesis.start.add')}
        </Button>
      </div>
    </div>
  )
}

/** The role chip with its one-line meaning. */
export function ThesisRoleBadge({ role }: { role: (typeof ROLES)[number] }) {
  const t = useT()
  const label = t(role.labelKey)
  return (
    <span className="asd-thesis-role-wrap">
      <span className="asd-thesis-role">{label}</span>
      <InfoPopover text={t(role.helpKey)} label={t('intel.thesis.roleMeans', { role: label })} />
    </span>
  )
}

export function ThesisView({
  thesis,
  held,
  price,
  fmt,
}: {
  thesis: InvestmentThesis
  held: boolean
  price: number | null
  fmt: (v: number) => string
}) {
  const t = useT()
  const levels = thesisLevels(thesis, held, fmt)
  return (
    <div className="asd-thesis-body">
      {thesis.reason && <p className="asd-thesis-reason">{thesis.reason}</p>}
      {held && thesis.breaks_if && (
        <div className="asd-thesis-breaks">
          <p className="asd-thesis-breaks-label">{t(BREAKS_IF_LABEL)}</p>
          <p className="asd-thesis-reason">{thesis.breaks_if}</p>
        </div>
      )}
      {levels.length > 0 && (
        <div>
          {price != null && <PriceBar thesis={thesis} levels={levels} price={price} fmt={fmt} />}
          <div className="asd-thesis-levels">
            {levels.map((l) => (
              <div key={l.key} className="asd-pos-row">
                <span className="asd-pos-label">
                  <span className={`asd-thesis-key asd-thesis-key--${l.key}`} aria-hidden="true" />
                  {l.label}
                </span>
                <span className="asd-pos-value">
                  {l.value}
                  {price != null && (
                    <span className="asd-thesis-dist">{distance(l.at, price)}</span>
                  )}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
