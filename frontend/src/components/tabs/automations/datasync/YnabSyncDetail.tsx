import { useState } from 'react'
import { ArrowLeftRight, Clock3, Link2, Play, ShieldCheck } from 'lucide-react'
import { authFetch } from '../../../../api/client'
import { invalidateQueryCache } from '../../../../state/queryCache'
import { fDate, fScheduleWhen, timeAgo } from '../../../../utils/format'
import { Button, ErrorState, Switch, TabSkeleton } from '../../../ui'
import { BulkReview, notAnswered, type KeptAll } from '../../imports/BulkReview'
import { RestorePoints } from './RestorePoints'
import { ToBudgetCompare } from './ToBudgetCompare'
import { UndoLastSync } from './UndoLastSync'
import { SyncPreviewPanel, usePreview } from './SyncPreview'
import { ReviewCard } from '../../imports/ReviewItem'
import { RunReportModal } from '../../imports/RunReport'
import { detailOf } from '../../imports/runs'
import { INTERVAL_LABELS, directionLabels, sendSync, type SyncDirection } from '../../imports/sync'
import { AutomationMenu } from '../AutomationMenu'
import { ConnectorPanel } from '../../connectors/ConnectorPanel'
import { useConnectors } from '../../connectors/useConnectors'
import { YNAB_APP, appBlurb, flowLine, trailRule, type BudgetAppInfo } from './budgetApps'
import { SettingMenu, SyncHistory, WorthChecking } from './SyncBlocks'
import { SetupSteps } from './SyncSetupSteps'
import { useBudgetSync } from './ynabSync'
import { useT } from '../../../../i18n'

// A budget app's data sync page in Automations. Until it is set up the page is the three setup
// steps (connect, import, turn on); after that it reads like any Automation: on/off and the next
// run on top, what needs you first, then the schedule and the run history.

export function YnabSyncDetail({
  app = YNAB_APP,
  reportId,
  onBack,
  onOpenReport,
}: {
  app?: BudgetAppInfo
  reportId: string | null
  onBack: () => void
  onOpenReport: (runId: string | null) => void
}) {
  const t = useT()
  const sync = useBudgetSync(app)
  const preview = usePreview(app)
  useConnectors() // warm the connector list, so the app's panel opens at once
  const [connectOpen, setConnectOpen] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const status = sync.status

  async function send(label: string, path: string, method: string, body?: unknown) {
    setBusy(label)
    setError(await sendSync(path, method, body, app))
    sync.refresh()
    setBusy(null)
  }

  // All in one request: the server answers them in one session with the app (one restore point
  // before it writes), and names any it couldn't answer, which stay in the list.
  async function keepAll(keep: 'onw' | 'ynab', ids: string[]) {
    setBusy('bulk')
    setError(null)
    try {
      const r = await authFetch(`${app.apiPrefix}/sync/conflicts/resolve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids, keep }),
      })
      if (!r.ok) setError(await detailOf(r, t('automations.datasync.detail.didNotWork')))
      else setError(notAnswered(((await r.json()) as KeptAll).failed))
      invalidateQueryCache('/api/imports/runs')
    } catch {
      setError(t('automations.datasync.unreachable'))
    } finally {
      sync.refresh()
      setBusy(null)
    }
  }

  async function recheck() {
    if (!sync.planId) return
    setBusy('verify')
    setError(null)
    try {
      const r = await authFetch(`${app.apiPrefix}/migration/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plan_id: sync.planId, confirm_nonempty: false }),
      })
      if (!r.ok) setError(await detailOf(r, t('automations.datasync.detail.recheckFailed')))
      invalidateQueryCache('/api/imports/runs')
      sync.refresh()
    } catch {
      setError(t('automations.datasync.unreachable'))
    } finally {
      setBusy(null)
    }
  }

  // The app's connector panel opens here, over the page, rather than on Connectors: setting up
  // or changing the sign-in should not cost the user the step they are on.
  const openConnector = () => setConnectOpen(true)

  const crumb = (
    <nav className="a3-crumb" aria-label={t('automations.datasync.breadcrumb')}>
      <button type="button" onClick={onBack}>
        {t('automations.datasync.automations')}
      </button>
      <span aria-hidden="true">/</span>
      <span className="cur" aria-current="page">
        {app.name}
      </span>
    </nav>
  )

  if (sync.loading) {
    return (
      <div className="a3-wrap">
        <TabSkeleton
          variant="automations"
          label={t('automations.datasync.detail.loading', { name: app.name })}
          header={false}
        />
      </div>
    )
  }
  if (sync.error || !status) {
    return (
      <div className="a3-wrap">
        {crumb}
        <ErrorState
          title={t('automations.datasync.syncLoadFailed', { name: app.name })}
          message={
            sync.error instanceof Error ? sync.error.message : t('automations.datasync.tryAgain')
          }
          onRetry={sync.refresh}
        />
      </div>
    )
  }

  const setUp = sync.stage === 'on' || sync.stage === 'off'
  const on = sync.stage === 'on'
  const tracking = status.budget_mode === 'tracking'
  const paused = !!status.connector_paused
  const next = !on
    ? t('automations.datasync.off')
    : status.running
      ? status.step
        ? t('automations.datasync.detail.syncingStep', { step: status.step })
        : t('automations.datasync.syncingNow')
      : paused
        ? t('automations.datasync.detail.waitingPaused', { name: app.name })
        : status.interval === 'manual'
          ? t('automations.datasync.detail.manual')
          : status.next_run_at
            ? t('automations.datasync.nextSync', { when: fScheduleWhen(status.next_run_at) })
            : t('automations.datasync.nextSyncSoon') // due: the scheduler checks every 60 seconds

  return (
    <div className="a3-wrap" data-od-id="ynab-sync-detail">
      {crumb}
      {reportId && <RunReportModal runId={reportId} onClose={() => onOpenReport(null)} />}
      {connectOpen && (
        <ConnectorPanel
          connectorId={app.key}
          configureOnOpen
          formFirst={app.opensConnectorForm}
          onClose={() => {
            setConnectOpen(false)
            sync.refresh()
          }}
        />
      )}
      <div className="a3-detail-head">
        <div className="a3-detail-title">
          <h1>{app.name}</h1>
          <div className="a3-detail-sub">{appBlurb(app, tracking)}</div>
        </div>
        {setUp && (
          <div className="a3-detail-bar">
            <div className="a3-detail-state">
              <Switch
                id="ynab-sync-enabled"
                checked={on}
                disabled={!!busy || status.running || !sync.planId}
                onChange={() =>
                  void send('settings', '/settings', 'PUT', { enabled: !on, plan_id: sync.planId })
                }
                aria-label={
                  on
                    ? t('automations.datasync.detail.turnOffAria', { name: app.name })
                    : t('automations.datasync.detail.turnOnAria', { name: app.name })
                }
              />
              <span>{next}</span>
            </div>
            <div className="a3-detail-actions">
              <Button
                size="sm"
                variant="primary"
                disabled={!on || status.running || paused}
                loading={status.running || busy === 'run'}
                iconLeft={<Play size={12} aria-hidden="true" />}
                onClick={() => void send('run', '/run', 'POST')}
              >
                {t('automations.datasync.syncNow')}
              </Button>
              <Button
                size="sm"
                variant="secondary"
                disabled={!sync.planId || status.running || paused || preview.busy}
                loading={preview.busy}
                onClick={() => void preview.run()}
              >
                {t('automations.datasync.detail.preview')}
              </Button>
              <AutomationMenu
                label={t('automations.datasync.detail.moreActions')}
                items={[
                  {
                    label: t('automations.datasync.detail.recheck', { name: app.name }),
                    disabled: !!busy || sync.running || paused,
                    icon: (
                      <span className="a3-menu-ic">
                        <ShieldCheck size={14} aria-hidden="true" />
                      </span>
                    ),
                    onSelect: () => void recheck(),
                  },
                  {
                    label: t('automations.datasync.detail.connection', { name: app.name }),
                    icon: (
                      <span className="a3-menu-ic">
                        <Link2 size={14} aria-hidden="true" />
                      </span>
                    ),
                    onSelect: openConnector,
                  },
                ]}
              />
            </div>
          </div>
        )}
      </div>
      {error && (
        <div className="a3-action-error" role="alert">
          {error}
        </div>
      )}

      {setUp ? (
        <div className="a3-cols">
          <div className="a3-col-setup">
            <SyncPreviewPanel app={app} preview={preview} />
            {status.conflicts.length > 0 && (
              <section className="a3-block a3-attention" data-od-id="ynab-sync-review">
                <div className="a3-block-h">
                  {t('automations.datasync.needsReview')}
                  <span className="count">{status.conflicts.length}</span>
                </div>
                <div className="a3-block-note">
                  {t('automations.datasync.detail.reviewNote', { name: app.name })}
                </div>
                <BulkReview
                  app={app}
                  items={status.conflicts}
                  busy={busy !== null || status.running}
                  onKeepAll={keepAll}
                />
                {status.conflicts.map((item) => (
                  <ReviewCard
                    key={item.id}
                    app={app}
                    item={item}
                    busy={busy === item.id || status.running}
                    onKeep={(keep, choice) =>
                      void send(item.id, `/conflicts/${item.id}/resolve`, 'POST', {
                        keep,
                        ...(choice && { choice }),
                      })
                    }
                  />
                ))}
              </section>
            )}
            {!!status.warnings?.length && (
              <WorthChecking
                app={app}
                status={status}
                planId={sync.planId}
                runs={sync.runs}
                onConnect={openConnector}
                onOpen={(id) => onOpenReport(id)}
                onImported={sync.refresh}
              />
            )}
            <ToBudgetCompare app={app} figures={status.to_budget} />
            {app.key === 'actual_budget' && (
              <UndoLastSync app={app} at={status.undo_at} onDone={sync.refresh} />
            )}
            <RestorePoints
              app={app}
              points={status.restore_points ?? []}
              unavailable={!!status.restore_points_unavailable}
            />
            <section className="a3-block" data-od-id="ynab-sync-direction">
              <div className="a3-block-h">{t('automations.datasync.detail.direction')}</div>
              <SettingMenu
                label={t('automations.datasync.syncDirection')}
                icon={<ArrowLeftRight size={14} aria-hidden="true" />}
                value={status.direction}
                options={(Object.keys(directionLabels(app)) as SyncDirection[]).map((d) => ({
                  value: d,
                  label: directionLabels(app)[d],
                }))}
                disabled={!!busy || status.running}
                onPick={(direction) => void send('settings', '/settings', 'PUT', { direction })}
              />
            </section>
            <section className="a3-block" data-od-id="ynab-sync-schedule">
              <div className="a3-block-h">{t('automations.datasync.schedule')}</div>
              <SettingMenu
                label={t('automations.datasync.howOften')}
                icon={<Clock3 size={14} aria-hidden="true" />}
                value={status.interval}
                options={status.intervals.map((i) => ({
                  value: i,
                  label: INTERVAL_LABELS[i] ?? i,
                }))}
                disabled={!!busy || status.running}
                onPick={(interval) => void send('settings', '/settings', 'PUT', { interval })}
              />
              {status.last_run && (
                <div className={`a3-last-sync${status.last_run.ok ? '' : ' bad'}`}>
                  {t('automations.datasync.detail.lastSync', {
                    ago: timeAgo(status.last_run.finished_at),
                  })}{' '}
                  {status.last_run.ok
                    ? status.last_run.summary
                    : t('automations.datasync.detail.lastFailed', {
                        error: status.last_run.error ?? '',
                      })}
                  {status.last_run.run_id && (
                    <>
                      {' '}
                      <button
                        type="button"
                        className="a3-linkbtn"
                        onClick={() => onOpenReport(status.last_run?.run_id ?? null)}
                      >
                        {t('automations.datasync.detail.openReport')}
                      </button>
                    </>
                  )}
                </div>
              )}
            </section>
            <section className="a3-block" data-od-id="ynab-sync-plan">
              <div className="a3-block-h">{t(app.planHeadingKey)}</div>
              <div className="a3-model-detail">
                <Link2 size={14} aria-hidden="true" />
                <b>{sync.planName ?? t('automations.datasync.detail.notChosen')}</b>
                {sync.planImport && (
                  <>
                    <span>•</span>
                    <span>
                      {t('automations.datasync.detail.importedOn', {
                        date: fDate(sync.planImport.started_at, 'short', 'always'),
                      })}
                    </span>
                  </>
                )}
              </div>
              {tracking && (
                <div className="a3-last-sync">
                  {t('automations.datasync.detail.tracking', { name: app.name })}
                </div>
              )}
            </section>
            <section className="a3-block" data-od-id="ynab-sync-rules">
              <div className="a3-block-h">{t('automations.datasync.detail.howItDecides')}</div>
              <ul className="a3-rules">
                <li>{flowLine(app, status.direction, tracking)}</li>
                <li>{t('automations.datasync.detail.bothSidesRule')}</li>
                {status.direction !== 'from_ynab' && trailRule(app, tracking) && (
                  <li>{trailRule(app, tracking)}</li>
                )}
              </ul>
            </section>
          </div>
          <SyncHistory app={app} runs={sync.runs ?? []} onOpen={(id) => onOpenReport(id)} />
        </div>
      ) : (
        <SetupSteps
          app={app}
          stage={sync.stage}
          runs={sync.runs}
          busy={busy}
          planId={sync.planId}
          direction={status.direction}
          onDirection={(direction) => void send('settings', '/settings', 'PUT', { direction })}
          onConnect={openConnector}
          onOpenReport={(id) => onOpenReport(id)}
          onImported={sync.refresh}
          onTurnOn={() =>
            void send('settings', '/settings', 'PUT', { enabled: true, plan_id: sync.planId })
          }
        />
      )}
    </div>
  )
}
