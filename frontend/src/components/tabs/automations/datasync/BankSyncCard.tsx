import { Clock3 } from 'lucide-react'
import { fScheduleWhen } from '../../../../utils/format'
import { useT } from '../../../../i18n'
import type { BankSyncStatus } from './bankSync'
import { everyLabel } from './bankSyncHelpers'
import { BankLogo } from './BankSyncParts'

// A bank connector in the Data Sync view: the same row as a budget app's sync, opening the
// bank's own sync page.

export function BankSyncCard({ status, onOpen }: { status: BankSyncStatus; onOpen: () => void }) {
  const t = useT()
  const on = status.mode === 'data'
  const when = status.running
    ? t('automations.datasync.syncingNow')
    : on
      ? status.next_run_at
        ? t('automations.datasync.everyNext', {
            every: everyLabel(status.interval_hours),
            when: fScheduleWhen(status.next_run_at),
          })
        : everyLabel(status.interval_hours)
      : t('automations.datasync.off')
  return (
    <article
      className={`a3-row${on ? '' : ' off'}`}
      aria-label={t('automations.datasync.card.bankAria', { label: status.label })}
      data-od-id={`automation-row-bank-${status.provider}`}
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(event) => {
        if (event.key === 'Enter') onOpen()
      }}
    >
      <span className="a3-row-body">
        <span className="a3-row-title">
          <BankLogo provider={status.provider} size="xs" />
          <span className="t">{status.label}</span>
          {status.to_review > 0 && (
            <span className="a3-tag warn">
              {t('automations.datasync.toReview', { count: status.to_review })}
            </span>
          )}
          {on && !status.ready && (
            <span className="a3-tag warn">{t('automations.datasync.connectionPaused')}</span>
          )}
        </span>
        <span className="a3-row-blurb">{t('automations.datasync.bankBlurb')}</span>
        <span className={`a3-when${on ? '' : ' off'}`}>
          <Clock3 size={13} strokeWidth={1.7} aria-hidden="true" />
          {when}
        </span>
      </span>
    </article>
  )
}
