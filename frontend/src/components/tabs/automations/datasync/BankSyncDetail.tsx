import { useState } from 'react'
import { ChevronRight } from 'lucide-react'
import { fDateTime } from '../../../../utils/format'
import { useHoldGuides } from '../../../intro/tourTarget'
import { ErrorState, Loading } from '../../../ui'
import { useT } from '../../../../i18n'
import { BankRunReport } from './BankRunReport'
import { BankSyncHead, BankSyncSettings } from './BankSyncPanel'
import { BankSyncTitle } from './BankSyncParts'
import { BankSyncReviews } from './BankSyncReviews'
import { BankSyncSetup } from './BankSyncSetup'
import { useBankSync, useBankSyncRuns } from './bankSync'
import './bankSync.css'

// A bank connector's Data Sync page in Automations (ADR 2026-11-13), laid out as the budget
// apps' page: the setup steps until its sync is on; then the switch and Sync now in the head,
// anything to review and the settings on the left, the run history on the right.

export function BankSyncDetail({ provider, onBack }: { provider: string; onBack: () => void }) {
  // The person came to set up or run this sync: no guide starts on top of it (ADR 2026-11-14).
  useHoldGuides()
  const t = useT()
  // Re-read every two seconds only while a run is in progress.
  const [poll, setPoll] = useState(false)
  const sync = useBankSync(provider, true, poll)
  const running = !!sync.data?.running
  if (running !== poll) setPoll(running)
  const label = sync.data?.label ?? t('automations.datasync.bank.defaultLabel')
  const crumb = (
    <nav className="a3-crumb" aria-label={t('automations.datasync.breadcrumb')}>
      <button type="button" onClick={onBack}>
        {t('automations.datasync.automations')}
      </button>
      <span aria-hidden="true">/</span>
      <span className="cur" aria-current="page">
        {label}
      </span>
    </nav>
  )
  if (sync.initialLoading)
    return (
      <div className="a3-wrap">
        {crumb}
        <Loading label={t('automations.datasync.bank.loading')} />
      </div>
    )
  if (!sync.data)
    return (
      <div className="a3-wrap">
        {crumb}
        <ErrorState
          title={t('automations.datasync.bank.unavailable')}
          message={
            sync.error instanceof Error
              ? sync.error.message
              : t('automations.datasync.bank.offOnServer')
          }
          onRetry={() => void sync.refresh()}
        />
      </div>
    )
  const status = sync.data
  if (status.stage === 'done')
    return (
      <div className="a3-wrap bs-detail" data-od-id="bank-sync-detail">
        {crumb}
        <BankSyncHead status={status} />
        <div className="a3-cols">
          <div className="a3-col-setup">
            <BankSyncReviews provider={provider} />
            <BankSyncSettings status={status} />
          </div>
          <BankSyncHistory provider={provider} />
        </div>
      </div>
    )
  return (
    <div className="a3-wrap" data-od-id="bank-sync-detail">
      {crumb}
      <div className="a3-detail-head">
        <BankSyncTitle provider={provider} label={label} />
      </div>
      <BankSyncSetup status={status} />
    </div>
  )
}

function BankSyncHistory({ provider }: { provider: string }) {
  const t = useT()
  const runs = useBankSyncRuns(provider)
  const [open, setOpen] = useState<string | null>(null)
  const list = runs.data ?? []
  return (
    <div className="a3-block a3-col-history" data-od-id="bank-sync-history">
      {open && <BankRunReport runId={open} onClose={() => setOpen(null)} />}
      <div className="a3-block-h">
        {t('automations.datasync.history')}
        <span className="count">{t('automations.datasync.runCount', { count: list.length })}</span>
      </div>
      {runs.initialLoading ? (
        <Loading label={t('automations.datasync.bank.loadingHistory')} />
      ) : list.length === 0 ? (
        <div className="a3-history-empty">{t('automations.datasync.noRuns')}</div>
      ) : (
        <div
          className="a3-hist"
          role="list"
          aria-label={t('automations.datasync.bank.historyAria')}
        >
          {list.map((run) => {
            const bad = run.status === 'failed' || run.status === 'interrupted'
            return (
              <button
                key={run.id}
                type="button"
                role="listitem"
                className="a3-hist-row"
                title={
                  run.trigger === 'scheduled'
                    ? t('automations.datasync.bank.scheduledRun')
                    : t('automations.datasync.bank.startedByYou')
                }
                onClick={() => setOpen(run.id)}
              >
                <span
                  className={`rd-dot ${bad ? 'bad' : run.status === 'running' ? 'run' : 'good'}`}
                  aria-hidden="true"
                />
                <span className="when">{fDateTime(run.started_at, 'short')}</span>
                <span className="note">
                  {run.status === 'running'
                    ? t('automations.datasync.bank.syncing')
                    : run.outcome || run.error || ''}
                </span>
                {run.status === 'running' && (
                  <span className="a3-live" title={t('automations.datasync.runningNow')} />
                )}
                <ChevronRight size={13} className="a3-hist-chevron" aria-hidden="true" />
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
