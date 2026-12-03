// A Plan sub-tab with no accounts to project from — the first-run empty view, shown by both
// Cash flow and Outlook.

import type { ReactNode } from 'react'
import { Button, Cluster, EmptyState } from '../../ui'
import { LuciusCta } from '../../intro/LuciusCta'
import { useT } from '../../../i18n'

// A prompt Lucius reads, not interface text.
const ACCOUNTS_MESSAGE = 'Help me set up my accounts'

export function PlanEmptyBook({
  icon,
  title,
  body,
  onAddAccount,
  onAskLucius,
}: {
  icon: ReactNode
  title: string
  body: string
  onAddAccount: () => void
  onAskLucius?: (text: string) => void
}) {
  const t = useT()
  return (
    <EmptyState
      fill
      icon={icon}
      title={title}
      body={body}
      action={
        <Cluster gap="--space-3" justify="center">
          <Button variant="primary" size="sm" onClick={onAddAccount}>
            {t('plan.planEmptyBook.addAccount')}
          </Button>
          <LuciusCta
            label={t('plan.planEmptyBook.addWithLucius')}
            message={ACCOUNTS_MESSAGE}
            onAskLucius={onAskLucius}
          />
        </Cluster>
      }
    />
  )
}
