import { useMemo } from 'react'
import { useFlag } from '../../../../hooks/useFlag'
import { t as translate, useT, type TFunction } from '../../../../i18n'
import { fDate, timeAgo } from '../../../../utils/format'
import { useBankSyncs, type BankSyncAccount, type BankSyncStatus } from './bankSync'

// The sync mark on an account the bank sync keeps (ADR 2026-11-13), as YNAB and ZeroSum mark a
// linked account wherever it's listed: trouble shows where you look every day, not only on the
// sync's own page. Green while it syncs, amber when the bank's access ends soon, red when it has
// stopped (access ended, the bank wants a sign-in, the last sync failed).

export type SyncTone = 'ok' | 'warn' | 'bad'

export interface SyncMark {
  tone: SyncTone
  /** What hovering it says. */
  text: string
}

export const STOPPED = new Set([
  'auth_error',
  'reconnect_needed',
  'failed',
  'error',
  'connect_error',
  'account_gone',
])
export const SIGN_IN = new Set(['auth_error', 'reconnect_needed'])

/** How this account's last read went. One connector can hold several banks, so a bank that
 *  failed shows on its own accounts only (UAT 2026-11-14: a failed bank's error sat on the
 *  other bank's account too). An account no run has read yet falls back to the sync's own. */
export function readState(
  s: BankSyncStatus,
  a: BankSyncAccount,
): { status: string | null; error: string | null } {
  if (a.read_status) return { status: a.read_status, error: a.read_error ?? null }
  return { status: s.last_status, error: s.last_error }
}

export function markFor(
  s: BankSyncStatus,
  a: BankSyncAccount,
  t: TFunction = translate,
): SyncMark | null {
  if (s.mode !== 'data' || !a.sync) return null
  if (a.access_ended)
    return { tone: 'bad', text: t('automations.datasync.mark.accessEnded', { label: s.label }) }
  const read = readState(s, a)
  if (read.status && SIGN_IN.has(read.status))
    return { tone: 'bad', text: t('automations.datasync.mark.signIn', { label: s.label }) }
  if (read.status === 'account_gone')
    return {
      tone: 'bad',
      text: t('automations.datasync.mark.accountGone', { label: s.label }),
    }
  if (read.status && STOPPED.has(read.status))
    return {
      tone: 'bad',
      text: t('automations.datasync.mark.failed', {
        label: s.label,
        error: read.error ?? '',
      }).trim(),
    }
  if (a.access_renew_soon && a.access_ends_at)
    return {
      tone: 'warn',
      text: t('automations.datasync.mark.accessEnds', {
        label: s.label,
        date: fDate(a.access_ends_at),
      }),
    }
  const run = s.last_run
  return {
    tone: 'ok',
    text: run
      ? t('automations.datasync.mark.syncedAgo', {
          label: s.label,
          ago:
            Date.now() - new Date(run.finished_at || run.started_at).getTime() < 60_000
              ? t('automations.datasync.mark.justNow')
              : timeAgo(run.finished_at || run.started_at),
        })
      : t('automations.datasync.mark.synced', { label: s.label }),
  }
}

/** Account id → its sync mark, for every account a bank sync keeps. Empty with the flag off. */
export function useBankSyncMarks(): Map<string, SyncMark> {
  const on = useFlag('bank_data_sync') === true
  const syncs = useBankSyncs(on).data
  const t = useT()
  return useMemo(() => {
    const marks = new Map<string, SyncMark>()
    for (const s of syncs ?? [])
      for (const a of s.accounts ?? []) {
        const mark = markFor(s, a, t)
        if (mark && a.account_id) marks.set(a.account_id, mark)
      }
    return marks
  }, [syncs, t])
}
