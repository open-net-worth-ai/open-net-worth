import { useNavigate } from '@tanstack/react-router'
import { RefreshCw } from 'lucide-react'
import { Button, Text } from '../../../ui'
import { useFlag } from '../../../../hooks/useFlag'
import { t as translate, useT, type TFunction } from '../../../../i18n'
import { everyLabel, nextRunLine } from './bankSyncHelpers'
import { bankSyncSearch, useBankSync, type BankSyncStatus } from './bankSync'
import './bankSync.css'

// The bank sync on a connector's page (ADR 2026-11-13). Before it's set up: the connector's one
// "Next: bring in transactions" card, with Set up sync. After: one line (on or off, next sync)
// and Manage. Both open its page in Automations → Data Sync. Nothing for a connector without a
// sync, or with the flag off.

export function BankSyncSection({ provider }: { provider: string }) {
  return useFlag('bank_data_sync') === true ? <BankSyncSummary provider={provider} /> : null
}

function BankSyncSummary({ provider }: { provider: string }) {
  const t = useT()
  const navigate = useNavigate()
  const sync = useBankSync(provider)
  const status = sync.data
  if (!status) return null
  const open = () =>
    void navigate({ to: '/automations', search: bankSyncSearch(provider) as never } as never)
  // Nothing to sync until an account is linked; then one line and a way in, set up or not.
  const setUp = status.stage === 'done'
  if (!setUp && !(status.accounts ?? []).length) return null
  return (
    // Headed like the Accounts list above it, with the sync's own icon: it read as small print
    // (owner, 2026-11-14), without a box of its own.
    <section
      className="bs-summary"
      aria-label={t('automations.datasync.summary.aria', { label: status.label })}
    >
      <Text size="sm" tone="ink" weight={600}>
        {t('automations.datasync.summary.title')}
      </Text>
      <div className="bs-summary-row">
        <RefreshCw size={15} className="bs-summary-icon" aria-hidden="true" />
        <p className="bs-summary-line">
          {setUp
            ? summaryLine(status, t)
            : t('automations.datasync.summary.bringIn', {
                every: everyLabel(status.interval_hours).toLowerCase(),
              })}
        </p>
        <Button size="sm" variant={setUp ? 'secondary' : 'primary'} onClick={open}>
          {setUp
            ? t('automations.datasync.summary.manage')
            : t('automations.datasync.summary.setUp')}
        </Button>
      </div>
    </section>
  )
}

function summaryLine(status: BankSyncStatus, t: TFunction = translate): string {
  const review = status.to_review
    ? t('automations.datasync.summary.toReview', { count: status.to_review })
    : ''
  if (status.mode === 'data')
    return t('automations.datasync.summary.on', {
      when: status.running ? t('automations.datasync.syncingNow') : nextRunLine(status),
      review,
    })
  return t('automations.datasync.off')
}
