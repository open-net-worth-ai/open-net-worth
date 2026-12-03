// What to do once a connector has a linked account: linking imports nothing, so say so, and offer
// the one step that brings transactions in — the connector's sync Automation (as a draft the user
// reviews, on the template's own schedule) — or the sentence to ask Lucius for a one-off fetch.
import { useRouter } from '@tanstack/react-router'
import { Button, Text } from '../../ui'
import { useFlag } from '../../../hooks/useFlag'
import { useT, type TFunction } from '../../../i18n'
import { ALL_TEMPLATES, templateKeyForConnector } from '../automations/automationTemplates'
import { useBankSyncs } from '../automations/datasync/bankSync'

/** "every 6 hours" / "every hour" — the template's own interval, so the copy can't drift. */
function cadence(t: TFunction, templateKey: string | null): string | null {
  const trigger = ALL_TEMPLATES.find((t) => t.key === templateKey)?.trigger
  if (!trigger || trigger.kind !== 'schedule' || trigger.type !== 'interval') return null
  const hours = Math.round((trigger.seconds ?? 0) / 3600)
  if (hours < 1) return null
  return t('connectors.connectorNextStep.every', { count: hours })
}

export function ConnectorNextStep({
  provider,
  providerLabel,
  linkedCount,
  unlinkedCount,
  bare = false,
}: {
  provider: string
  providerLabel: string
  linkedCount: number
  unlinkedCount: number
  /** Inside a setup step that supplies its own frame and title — render the body only. */
  bare?: boolean
}) {
  const t = useT()
  // Optional: these forms also render outside the router (tests, previews).
  const router = useRouter({ warn: false }) as ReturnType<typeof useRouter> | undefined
  const templateKey = templateKeyForConnector(provider)
  // A bank with sync without AI gets ONE next step, the connector page's Sync card (Set up sync,
  // then its status). This card beside it offered a second, Lucius way in, and once the sync was
  // on it said "linking doesn't import anything yet" while it did. Lucius stays one click away:
  // the connector header's Automate.
  const bankSyncs = useBankSyncs(useFlag('bank_data_sync') === true)
  const hasBankSync = (bankSyncs.data ?? []).some((s) => s.provider === provider)
  if (linkedCount === 0 || hasBankSync) return null
  const every = cadence(t, templateKey)
  const target = t('connectors.connectorNextStep.target', { count: linkedCount })

  const openTemplate = () => {
    if (!templateKey) return
    if (router)
      void router.navigate({ to: '/automations', search: { template: templateKey } as never })
    else window.location.assign(`/automations?template=${encodeURIComponent(templateKey)}`)
  }

  const body = (
    <>
      <Text size="xs" tone="muted">
        {t('connectors.connectorNextStep.noImportYet')}{' '}
        {templateKey
          ? every
            ? t('connectors.connectorNextStep.automationEvery', {
                provider: providerLabel,
                target,
                every,
              })
            : t('connectors.connectorNextStep.automation', { provider: providerLabel, target })
          : t('connectors.connectorNextStep.askLucius', { provider: providerLabel, target })}
        {unlinkedCount > 0 &&
          ` ${t('connectors.connectorNextStep.skipped', { count: unlinkedCount })}`}
      </Text>
      <div className="conn-next-actions">
        {templateKey && (
          <Button size="sm" variant="primary" onClick={openTemplate}>
            {t('connectors.connectorNextStep.setUp')}
          </Button>
        )}
        <Text size="xs" tone="faint">
          {t('connectors.connectorNextStep.orAsk', { provider: providerLabel })}
        </Text>
      </div>
    </>
  )
  if (bare) return <div className="conn-next-body">{body}</div>
  return (
    <div
      className="conn-next"
      role="region"
      aria-label={t('connectors.connectorNextStep.regionLabel')}
    >
      <Text size="sm" tone="ink" weight={600}>
        {t('connectors.connectorNextStep.title')}
      </Text>
      {body}
    </div>
  )
}
