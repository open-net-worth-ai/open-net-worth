import { useState } from 'react'
import { Play } from 'lucide-react'
import { Button, Checkbox, Switch } from '../../../ui'
import {
  ActionError,
  AccountBoxes,
  BankSyncTitle,
  LinkAccountsButton,
  ScheduleMenu,
} from './BankSyncParts'
import { nextRunLine, outOfReads, useAct, type Act } from './bankSyncHelpers'
import { bankSyncSend, type BankSyncStatus } from './bankSync'
import { t as translate, useT } from '../../../../i18n'
import './bankSync.css'

// A bank's Data Sync page once it is set up (ADR 2026-11-13), laid out as the budget apps' page
// is: the head holds the switch, the next sync and Sync now; the left column its settings. Data
// sync is the no-AI path: someone who wants Lucius to sync a bank uses a Lucius Automation.

export function BankSyncHead({ status }: { status: BankSyncStatus }) {
  const t = useT()
  const { busy, error, act } = useAct()
  const [notice, setNotice] = useState<string | null>(null)
  const p = status.provider
  const on = status.mode === 'data'
  const ticked = (status.accounts ?? []).filter((a) => a.sync)

  async function toggle() {
    setNotice(null)
    const mode = on ? 'off' : 'data'
    await act('mode', () => bankSyncSend(`/${p}/mode`, 'PUT', { mode }))
  }

  async function runNow() {
    const r = await act('run', () =>
      bankSyncSend<{ skipped_for_limit: number }>(`/${p}/run`, 'POST'),
    )
    setNotice(
      r?.skipped_for_limit
        ? t('automations.datasync.bank.waitTomorrow', { count: r.skipped_for_limit })
        : null,
    )
  }

  return (
    <>
      <div className="a3-detail-head">
        <BankSyncTitle provider={p} label={status.label} />
        <div className="a3-detail-bar">
          <div className="a3-detail-state">
            <Switch
              id={`bs-${p}-on`}
              checked={on}
              disabled={busy !== null || status.running}
              onChange={() => void toggle()}
              aria-label={
                on
                  ? t('automations.datasync.detail.turnOffAria', { name: status.label })
                  : t('automations.datasync.detail.turnOnAria', { name: status.label })
              }
            />
            <span>{stateLine(status)}</span>
          </div>
          <div className="a3-detail-actions">
            <Button
              size="sm"
              variant="primary"
              iconLeft={<Play size={12} aria-hidden="true" />}
              loading={status.running || busy === 'run'}
              disabled={
                !on || !status.ready || ticked.length === 0 || outOfReads(status) || status.running
              }
              onClick={() => void runNow()}
            >
              {t('automations.datasync.syncNow')}
            </Button>
          </div>
        </div>
      </div>
      {notice && (
        <p className="bs-notice" role="status">
          {notice}
        </p>
      )}
      <ActionError error={error} />
    </>
  )
}

function stateLine(status: BankSyncStatus): string {
  if (status.mode !== 'data') return translate('automations.datasync.off')
  if (status.running) return translate('automations.datasync.syncingNow')
  if (!status.ready)
    return translate('automations.datasync.bank.waitingNotConnected', { name: status.label })
  if (outOfReads(status)) return translate('automations.datasync.bank.outOfReads')
  return nextRunLine(status)
}

/** The left column: which accounts, and when. */
export function BankSyncSettings({ status }: { status: BankSyncStatus }) {
  const t = useT()
  const { busy, error, act } = useAct()
  const failed = status.last_error && status.last_status !== 'ok'
  return (
    <>
      <section className="a3-block" data-od-id="bank-sync-accounts">
        <div className="a3-block-h">{t('automations.datasync.bank.accounts')}</div>
        <ActionError error={error} />
        <AccountBoxes status={status} busy={busy} act={act} />
        <LinkAccountsButton status={status} />
      </section>
      <section className="a3-block" data-od-id="bank-sync-schedule">
        <div className="a3-block-h">{t('automations.datasync.schedule')}</div>
        <ScheduleMenu status={status} busy={busy} act={act} />
        {/* The last good run is the History's first row; only a failure earns a line here. */}
        {failed && <div className="a3-last-sync bad">{status.last_error}</div>}
      </section>
      <section className="a3-block" data-od-id="bank-sync-rules">
        <div className="a3-block-h">{t('automations.datasync.bank.howItBooks')}</div>
        <ul className="a3-rules">
          <li>{t('automations.datasync.bank.rule.category')}</li>
          <li>{t('automations.datasync.bank.rule.review')}</li>
          <li>{t('automations.datasync.bank.rule.pending')}</li>
          <li>{t('automations.datasync.bank.rule.later')}</li>
        </ul>
      </section>
    </>
  )
}

/** "Let Lucius categorise what's left". Built and wired, but HIDDEN for now: data sync runs
 *  without AI until its own results are understood (owner, 2026-11-13). Off by default, so
 *  nothing runs while it isn't rendered. */
export function FollowupBox({
  status,
  busy,
  act,
}: {
  status: BankSyncStatus
  busy: string | null
  act: Act
}) {
  const t = useT()
  return (
    <Checkbox
      id={`bs-${status.provider}-followup`}
      label={t('automations.datasync.bank.followup')}
      description={t('automations.datasync.bank.followupHelp')}
      checked={status.lucius_followup}
      disabled={busy !== null}
      onChange={() =>
        void act('followup', () =>
          bankSyncSend(`/${status.provider}/followup`, 'PUT', {
            enabled: !status.lucius_followup,
          }),
        )
      }
    />
  )
}
