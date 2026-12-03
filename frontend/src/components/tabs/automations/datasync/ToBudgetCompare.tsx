import { fBareAmount } from '../../../../utils/format'
import { Stack, Text } from '../../../ui'
import { useT } from '../../../../i18n'
import type { BudgetAppInfo } from './budgetApps'

// Ready to Assign here beside the app's own To Budget for this month, worked out the way the app
// works it out (checked against Actual's engine), with the part they count differently: money in
// card payment envelopes, which Actual has no place for.

export interface ToBudgetFigures {
  month: string
  theirs: number
  here: number
  difference: number
  card_payment_envelopes: number
}

export function ToBudgetCompare({
  app,
  figures,
}: {
  app: BudgetAppInfo
  figures?: ToBudgetFigures | null
}) {
  const t = useT()
  if (!figures) return null
  const { here, theirs, difference, card_payment_envelopes: cards } = figures
  const rest = Math.round((difference + cards) * 100) / 100
  return (
    <section
      className="a3-block"
      aria-label={t('automations.datasync.toBudget.title', { app: app.name })}
    >
      <div className="a3-block-h">
        {t('automations.datasync.toBudget.title', { app: app.name })}
      </div>
      <Stack gap="--space-1">
        <Text size="sm">
          {t('automations.datasync.toBudget.figures', {
            here: fBareAmount(here),
            app: app.name,
            theirs: fBareAmount(theirs),
          })}
        </Text>
        {Math.abs(difference) < 0.005 ? (
          <Text size="xs" tone="faint">
            {t('automations.datasync.toBudget.agree')}
          </Text>
        ) : (
          <>
            <Text size="xs" tone="faint">
              {t('automations.datasync.toBudget.differ', {
                difference: fBareAmount(Math.abs(difference)),
                app: app.name,
                cards: fBareAmount(cards),
              })}
            </Text>
            {Math.abs(rest) >= 0.005 && (
              <Text size="xs" tone="faint">
                {t('automations.datasync.toBudget.rest', { rest: fBareAmount(Math.abs(rest)) })}
              </Text>
            )}
          </>
        )}
        <Text size="xs" tone="faint">
          {t('automations.datasync.toBudget.asOf', { app: app.name })}
        </Text>
      </Stack>
    </section>
  )
}
