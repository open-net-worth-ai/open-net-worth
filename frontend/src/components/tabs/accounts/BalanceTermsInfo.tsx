/**
 * BalanceTermsInfo.tsx — the one "i" beside a balance card's title. It explains all three figures
 * at once; an "i" under each 16px label was three hard-to-hit targets saying a line each
 * (owner, 2026-10-26).
 */

import { InfoPopover } from '../../ui'
import { useT } from '../../../i18n'
import { Trans } from '../../../i18n/Trans'

export function BalanceTermsInfo({ total, meaning }: { total: string; meaning: string }) {
  const t = useT()
  return (
    <InfoPopover
      width={280}
      label={t('accounts.balanceTerms.label')}
      text={
        <span className="acct-bal-terms">
          <span>
            <Trans k="accounts.balanceTerms.cleared" values={{ b: (c) => <b>{c}</b> }} />
          </span>
          <span>
            <Trans k="accounts.balanceTerms.uncleared" values={{ b: (c) => <b>{c}</b> }} />
          </span>
          <span>
            <b>{total}</b> — {meaning}
          </span>
        </span>
      }
    />
  )
}
