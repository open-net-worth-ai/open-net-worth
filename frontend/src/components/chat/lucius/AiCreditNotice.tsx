import { useState } from 'react'
import { AlertCircle, X } from 'lucide-react'
import { authFetch } from '../../../api/client'
import { useT } from '../../../i18n'
import { useCachedFetchState } from '../../../state/queryCache'
import {
  creditLevel,
  creditNotice,
  ONW_AI_CREDIT_PAGE,
  ONW_AI_STATUS_PATH,
} from '../../tabs/settings/sections/onwAiStatus'
import type { CreditLevel, OnwAiStatus } from '../../tabs/settings/sections/onwAiStatus'

// Open Net Worth AI credit running low or gone: the composer card's top row, like a call's problem
// (VoiceCallNotice), so it is read before a message that would be refused. Only while Lucius runs
// on it and the figure is known (Private Cloud asks its portal); a pasted key has no figure yet.
// Dismissing hides that level; a drop from low to empty shows again.

async function fetchStatus(): Promise<OnwAiStatus | null> {
  const r = await authFetch(ONW_AI_STATUS_PATH)
  if (!r.ok) return null
  return (await r.json()) as OnwAiStatus
}

export function AiCreditNotice() {
  const t = useT()
  const status = useCachedFetchState<OnwAiStatus | null>(ONW_AI_STATUS_PATH, fetchStatus, {
    staleTime: 60_000,
  })
  const [dismissed, setDismissed] = useState<CreditLevel>('')
  const level = creditLevel(status.data)
  if (!level || !status.data || dismissed === level) return null
  return (
    <div className="lx-call-notice" role="status">
      <AlertCircle size={14} aria-hidden="true" />
      <span className="lx-call-notice-text">{creditNotice(status.data, level)}</span>
      <button
        type="button"
        className="lx-call-notice-close"
        aria-label={t('chat.lucius.credit.dismiss')}
        onClick={() => setDismissed(level)}
      >
        <X size={14} />
      </button>
      <div className="lx-call-notice-actions">
        <a
          className="lx-call-notice-link"
          href={ONW_AI_CREDIT_PAGE}
          target="_blank"
          rel="noopener noreferrer"
        >
          {t('chat.lucius.credit.addCredit')}
        </a>
      </div>
    </div>
  )
}
