// budgetLens/MethodExplainer.tsx — a method's diagram + who it's for / its strength / its honest
// cost, with no card, name or CTA around it. An engine's setup screen teaches the method with it
// (owner, 2026-08-23: "use this placeholder/empty state to also educate the user about this
// budget method"). Moved out of the retired first-run intro (BudgetLensIntro.tsx, replaced by
// FirstRun.tsx on 2026-09-25) — the setup screens still use it.
import type { ReactElement } from 'react'
import { Meter } from '../../../ui'
import { useT } from '../../../../i18n'

// ── Diagrams — illustrative only, obviously-round numbers ──────────────────────────────

function DiagramRow({
  label,
  value,
  tone,
  ariaLabel,
}: {
  label: string
  value: number
  tone: 'good' | 'bad' | 'warn' | 'neutral'
  ariaLabel: string
}) {
  return (
    <div className="bgl-intro-diagram__row">
      <span className="bgl-intro-diagram__row-label">{label}</span>
      <Meter
        variant="linear"
        size="sm"
        value={value}
        tone={tone}
        ariaLabel={ariaLabel}
        className="bgl-intro-diagram__meter"
      />
    </div>
  )
}

/** One pool (Ready to Assign) drained near-empty, feeding fully-funded categories — the
 *  readable idea is "the pool must reach zero". */
function ZeroBasedDiagram() {
  const t = useT()
  return (
    <div className="bgl-intro-diagram">
      <DiagramRow
        label={t('plan.lens.explainer.toAssign')}
        value={4}
        tone="neutral"
        ariaLabel={t('plan.lens.explainer.toAssignAria')}
      />
      <div className="bgl-intro-diagram__divider" aria-hidden="true" />
      <DiagramRow
        label={t('plan.lens.explainer.rent')}
        value={100}
        tone="good"
        ariaLabel={t('plan.lens.explainer.rentAria')}
      />
      <DiagramRow
        label={t('plan.lens.explainer.food')}
        value={100}
        tone="good"
        ariaLabel={t('plan.lens.explainer.foodAria')}
      />
      <DiagramRow
        label={t('plan.lens.explainer.save')}
        value={90}
        tone="good"
        ariaLabel={t('plan.lens.explainer.saveAria')}
      />
    </div>
  )
}

/** One bar split by proportion — the idea is "one income, three shares". */
function ProportionalDiagram() {
  const t = useT()
  return (
    <div className="bgl-intro-diagram bgl-intro-diagram--proportional">
      <Meter
        variant="linear"
        size="sm"
        segments={[
          {
            id: 'needs',
            pct: 50,
            className: 'bgl-seg-needs',
            ariaLabel: t('plan.lens.explainer.needsAria'),
          },
          {
            id: 'wants',
            pct: 30,
            className: 'bgl-seg-wants',
            ariaLabel: t('plan.lens.explainer.wantsAria'),
          },
          {
            id: 'savings',
            pct: 20,
            className: 'bgl-seg-savings-pos',
            ariaLabel: t('plan.lens.explainer.savingsAria'),
          },
        ]}
        ariaLabel={t('plan.lens.explainer.barAria')}
        valueText={t('plan.lens.explainer.barValue')}
      />
      <div className="bgl-hero__legend bgl-intro-diagram__legend">
        {[
          { id: 'needs', labelKey: 'plan.lens.card.needs', dotClass: 'bgl-seg-needs' },
          { id: 'wants', labelKey: 'plan.lens.card.wants', dotClass: 'bgl-seg-wants' },
          { id: 'savings', labelKey: 'plan.lens.card.savings', dotClass: 'bgl-seg-savings-pos' },
        ].map((l) => (
          <div key={l.id} className="bgl-hero__legend-item">
            <span className={`bgl-hero__dot ${l.dotClass}`} aria-hidden="true" />
            <span className="bgl-hero__legend-label">{t(l.labelKey)}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

const DIAGRAM_BY_ID: Record<string, () => ReactElement> = {
  zero_based: ZeroBasedDiagram,
  proportional: ProportionalDiagram,
}

interface Guidance {
  forWhomKey: string
  strengthKey: string
  costKey: string
}

const GUIDANCE: Record<string, Guidance> = {
  zero_based: {
    forWhomKey: 'plan.lens.explainer.zeroBased.forWhom',
    strengthKey: 'plan.lens.explainer.zeroBased.strength',
    costKey: 'plan.lens.explainer.zeroBased.cost',
  },
  proportional: {
    forWhomKey: 'plan.lens.explainer.proportional.forWhom',
    strengthKey: 'plan.lens.explainer.proportional.strength',
    costKey: 'plan.lens.explainer.proportional.cost',
  },
}

/** The method's diagram + its for/strength/cost, with NO card, name or CTA around it — the
 *  explanatory half of an option card, on its own.
 *
 *  Exported so an engine's empty/setup state can teach the method instead of just naming it
 *  (owner, 2026-08-23: "use this placeholder/empty state to also educate the user about this
 *  budget method"). That screen is the single best teaching moment in the whole feature — the
 *  user has chosen to look at a method and there is nothing else on the page competing for
 *  attention — and reusing this means the setup screen can never drift from the comparison. */
export function MethodExplainer({ engineId }: { engineId: string }) {
  const t = useT()
  const Diagram = DIAGRAM_BY_ID[engineId]
  const guidance = GUIDANCE[engineId]
  if (!Diagram && !guidance) return null
  // Its OWN fixed-label guidance grid, never a `subgrid`: out here there is no ancestor grid to
  // inherit row tracks from, and a subgrid with nothing to inherit lays itself out arbitrarily —
  // which is exactly what went ragged.
  return (
    <div className="bgl-explainer">
      {Diagram && (
        <div className="bgl-explainer__diagram">
          <Diagram />
        </div>
      )}
      {guidance && (
        <dl className="bgl-explainer__guidance">
          <div className="bgl-explainer__row">
            <dt>{t('plan.lens.explainer.for')}</dt>
            <dd>{t(guidance.forWhomKey)}</dd>
          </div>
          <div className="bgl-explainer__row">
            <dt>{t('plan.lens.explainer.strength')}</dt>
            <dd>{t(guidance.strengthKey)}</dd>
          </div>
          <div className="bgl-explainer__row">
            <dt>{t('plan.lens.explainer.cost')}</dt>
            <dd>{t(guidance.costKey)}</dd>
          </div>
        </dl>
      )}
    </div>
  )
}
