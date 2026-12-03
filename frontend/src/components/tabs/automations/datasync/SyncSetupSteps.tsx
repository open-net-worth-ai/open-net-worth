import { Check } from 'lucide-react'
import { Button, SegmentedControl } from '../../../ui'
import { YnabImport } from '../../imports/YnabImport'
import type { RunSummary } from '../../imports/runs'
import { directionLabels, type SyncDirection } from '../../imports/sync'
import { useT } from '../../../../i18n'
import type { BudgetAppInfo } from './budgetApps'
import type { YnabSyncStage } from './ynabSync'

// A data sync's page before it is set up: connect, then review and import, then turn on.

/** The lines that name the app's own word for what it syncs (a YNAB plan, an Actual budget). */
const PLAN_LINES: Record<BudgetAppInfo['key'], { bringInKey: string; reviewKey: string }> = {
  ynab: {
    bringInKey: 'automations.datasync.setup.ynab.bringIn',
    reviewKey: 'automations.datasync.setup.ynab.review',
  },
  actual_budget: {
    bringInKey: 'automations.datasync.setup.actual.bringIn',
    reviewKey: 'automations.datasync.setup.actual.review',
  },
}

/** Which way changes flow. A change on both sides is asked about in every direction. */
function DirectionPicker({
  app,
  value,
  disabled,
  onChange,
}: {
  app: BudgetAppInfo
  value: SyncDirection
  disabled: boolean
  onChange: (direction: SyncDirection) => void
}) {
  const t = useT()
  return (
    <SegmentedControl
      ariaLabel={t('automations.datasync.syncDirection')}
      options={(Object.keys(directionLabels(app)) as SyncDirection[]).map((d) => ({
        value: d,
        label: directionLabels(app)[d],
      }))}
      value={value}
      onChange={(d) => {
        if (!disabled && d !== value) onChange(d)
      }}
    />
  )
}

export function SetupSteps({
  app,
  stage,
  runs,
  busy,
  planId,
  direction,
  onDirection,
  onConnect,
  onOpenReport,
  onImported,
  onTurnOn,
}: {
  app: BudgetAppInfo
  stage: YnabSyncStage
  runs: RunSummary[] | undefined
  busy: string | null
  planId: string | null
  direction: SyncDirection
  onDirection: (direction: SyncDirection) => void
  onConnect: () => void
  onOpenReport: (id: string) => void
  onImported: () => void
  onTurnOn: () => void
}) {
  // Two steps: the import is reviewed, then booked with the sync turned on, in one window. An
  // import that left the sync off (chosen, or it could not turn on) offers it here.
  const t = useT()
  const reached = { connect: 1, import: 2, enable: 2, off: 3, on: 3 }[stage]
  const plan = PLAN_LINES[app.key]
  return (
    <ol className="a3-steps" data-od-id="ynab-sync-setup">
      <Step
        n={1}
        reached={reached}
        title={t('automations.datasync.setup.connect', { name: app.name })}
      >
        {reached === 1 ? (
          <>
            <p>{t(app.setupLineKey)}</p>
            <div>
              <Button size="sm" variant="primary" onClick={onConnect}>
                {t('automations.datasync.setup.connectButton', { name: app.name })}
              </Button>
            </div>
          </>
        ) : (
          // A wrong or revoked token shows up as an error in step 2; fix it from here.
          <p>
            {`${t(app.savedLineKey)} ·`}{' '}
            <button type="button" className="a3-linkbtn" onClick={onConnect}>
              {t('automations.datasync.setup.change')}
            </button>
          </p>
        )}
      </Step>
      <Step n={2} reached={reached} title={t(plan.bringInKey)}>
        {stage === 'import' ? (
          <>
            <p>{t(plan.reviewKey)}</p>
            <YnabImport
              app={app}
              runs={runs}
              onStarted={onImported}
              onOpen={onOpenReport}
              onConnect={onConnect}
            />
          </>
        ) : stage === 'enable' ? (
          <>
            <p>{t('automations.datasync.setup.imported')}</p>
            <DirectionPicker app={app} value={direction} disabled={!!busy} onChange={onDirection} />
            <div>
              <Button
                size="sm"
                variant="primary"
                loading={busy === 'settings'}
                disabled={!planId}
                onClick={onTurnOn}
              >
                {t('automations.datasync.turnOn')}
              </Button>
            </div>
          </>
        ) : reached > 2 ? (
          <p>{t('automations.datasync.setup.syncing')}</p>
        ) : (
          <p>{t('automations.datasync.setup.afterConnect', { name: app.name })}</p>
        )}
      </Step>
    </ol>
  )
}

export function Step({
  n,
  reached,
  title,
  children,
}: {
  n: number
  reached: number
  title: string
  children: React.ReactNode
}) {
  const state = n < reached ? 'done' : n === reached ? 'current' : 'later'
  return (
    <li className={`a3-step ${state}`} aria-current={state === 'current' ? 'step' : undefined}>
      <span className="a3-step-n" aria-hidden="true">
        {state === 'done' ? <Check size={13} /> : n}
      </span>
      <div className="a3-step-body">
        <div className="a3-step-title">{title}</div>
        {children}
      </div>
    </li>
  )
}
