// budgetLens/FirstRun.tsx — a NEW book's Plan › Budget: nothing to lose, so the chooser IS the
// pane. Pick a card, one CTA. Ported from the Budget Onboarding (cards) design
// (budget_onboarding/compare.jsx FirstRun, owner 2026-09-25).
import { useState } from 'react'
import type { CSSProperties } from 'react'
import { Button } from '../../../ui'
import { FitPicker, MethodCard, Spark } from './MethodCard'
import { METHODS, fitColor } from './methodsData'
import type { FitId, MethodId } from './methodsData'
import { Arrow } from '../icons'
import { useT } from '../../../../i18n'

export function FirstRun({
  onStart,
  onLucius,
  busy,
}: {
  onStart: (id: MethodId) => void
  onLucius: (prompt: string) => void
  busy?: boolean
}) {
  const t = useT()
  const [fit, setFit] = useState<FitId | null>(null)
  const [sel, setSel] = useState<MethodId | null>('proportional')
  const [more, setMore] = useState(false)
  const pick = (f: FitId | null) => {
    setFit(f)
    setSel(f ? (METHODS.find((m) => m.fit === f)?.id ?? null) : null)
  }
  const chosen = METHODS.find((m) => m.id === sel)
  return (
    <div className="bo-intro">
      <div className="bo-intro-head">
        <div>
          <h2 className="bo-intro-title">{t('plan.lens.firstRun.title')}</h2>
          <p className="bo-intro-note">{t('plan.lens.firstRun.note')}</p>
        </div>
        <FitPicker value={fit} onChange={pick} />
      </div>
      <div className="bo-cards" role="radiogroup" aria-label={t('plan.lens.firstRun.method')}>
        {METHODS.map((m) => (
          <div
            key={m.id}
            style={{ display: 'contents', '--fit': fitColor(m.fit) } as CSSProperties}
          >
            <MethodCard
              m={m}
              mode="pick"
              selected={sel === m.id}
              fit={!!fit && m.fit === fit}
              onSelect={() => setSel(m.id)}
              more={more}
              onMore={() => setMore((o) => !o)}
            />
          </div>
        ))}
      </div>
      <div className="bo-intro-foot">
        <span className="bo-prompts">
          <Button
            variant="primary"
            size="sm"
            className="fi-lucius"
            iconLeft={<Spark size={15} />}
            onClick={() => onLucius('Help me choose a budgeting method')}
          >
            {t('plan.lens.firstRun.helpChoose')}
          </Button>
        </span>
        <Button
          variant="primary"
          size="sm"
          disabled={!chosen}
          loading={busy}
          onClick={() => chosen && onStart(chosen.id)}
          data-tour="setup-plan"
        >
          {chosen
            ? t('plan.lens.firstRun.startWith', { name: t(chosen.nameKey) })
            : t('plan.lens.firstRun.start')}
          <Arrow size={14} />
        </Button>
      </div>
    </div>
  )
}
