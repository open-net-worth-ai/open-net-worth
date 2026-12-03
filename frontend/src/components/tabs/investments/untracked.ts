import type { UntrackedExcluded } from '../../../types/aggregates'
import { t } from '../../../i18n'

/** Where the untracked money is: "Old 401(k)" for one account, "2 accounts" for several. */
export function untrackedWhere(u: UntrackedExcluded): string {
  if (u.accounts.length === 1)
    return u.accounts[0]!.name || t('investments.untracked.oneAccountFallback')
  return t('investments.untracked.accounts', { count: u.accounts.length })
}
