// EmptyHoldings — empty state when no positions exist.

import { Button, Cluster, EmptyState } from '../../ui'
import { TrendingUp } from '../../../ui/icons'
import { LuciusCta } from '../../intro/LuciusCta'
import type { UntrackedExcluded } from '../../../types/aggregates'
import { fBase } from '../../../utils/format'
import { Money } from '../../ui/Money'
import { untrackedWhere } from './untracked'
import { useT } from '../../../i18n'
import { Trans } from '../../../i18n/Trans'

interface Props {
  onAddHolding?: () => void
  onAskLucius?: (text: string) => void
  /** A Brokerage total account's total with no holdings entered: invested, not "nothing". */
  untracked?: UntrackedExcluded | null
}

const HOLDINGS_MESSAGE = 'investments.emptyHoldings.addPrompt'

export function EmptyHoldings({ onAddHolding, onAskLucius, untracked }: Props) {
  const t = useT()
  return (
    <EmptyState
      fill
      icon={<TrendingUp size={28} strokeWidth={1.5} aria-hidden="true" />}
      title={
        untracked
          ? t('investments.emptyHoldings.titleUntracked')
          : t('investments.emptyHoldings.title')
      }
      body={
        untracked ? (
          <Trans
            k="investments.emptyHoldings.bodyUntracked"
            values={{
              amount: <Money>{fBase(untracked.total)}</Money>,
              where: untrackedWhere(untracked),
            }}
          />
        ) : (
          t('investments.emptyHoldings.body')
        )
      }
      action={
        <Cluster gap="--space-3" justify="center">
          <Button variant="primary" size="sm" onClick={onAddHolding} data-tour="setup-investments">
            {t('investments.emptyHoldings.addHolding')}
          </Button>
          <LuciusCta
            label={t('investments.emptyHoldings.addWithLucius')}
            message={t(HOLDINGS_MESSAGE)}
            onAskLucius={onAskLucius}
          />
        </Cluster>
      }
    />
  )
}
