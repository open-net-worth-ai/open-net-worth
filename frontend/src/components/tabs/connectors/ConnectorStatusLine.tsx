// The "Last fetched …" line every provider config section renders — replaces each file's own
// "Last synced {timeAgo} • N accounts linked • N imported" line (that count now lives in
// ConnectorAccountsList). See .claude/rfcs/connectors-as-data-sources-ui-spec.md §1.2.A.
import { useT } from '../../../i18n'
import { Text, type TextTone } from '../../ui'
import { timeAgo } from './timeAgo'

/** Status → its phrase's message key. */
const STATUS_PHRASE: Record<string, string> = {
  ok: 'connectors.connectorStatusLine.ok',
  not_configured: 'connectors.connectorStatusLine.notConfigured',
  disabled: 'connectors.connectorStatusLine.disabled',
  auth_error: 'connectors.connectorStatusLine.authError',
  rate_limited: 'connectors.connectorStatusLine.rateLimited',
  connect_error: 'connectors.connectorStatusLine.connectError',
  error: 'connectors.connectorStatusLine.error',
}

const STATUS_TONE: Record<string, TextTone> = {
  ok: 'faint',
  not_configured: 'faint',
  disabled: 'faint',
  auth_error: 'bad',
  rate_limited: 'warn',
  connect_error: 'bad',
  error: 'bad',
}

export function ConnectorStatusLine({
  lastSyncedAt,
  lastStatus,
}: {
  lastSyncedAt: string | null
  lastStatus: string
}) {
  const t = useT()
  if (!lastSyncedAt) {
    return (
      <Text size="xs" tone="faint">
        {t('connectors.connectorStatusLine.never')}
      </Text>
    )
  }
  const phraseKey = STATUS_PHRASE[lastStatus]
  const phrase = phraseKey ? t(phraseKey) : lastStatus
  const tone = STATUS_TONE[lastStatus] ?? 'faint'
  return (
    <Text size="xs" tone={tone}>
      {t('connectors.connectorStatusLine.lastFetched', { ago: timeAgo(lastSyncedAt, t), phrase })}
    </Text>
  )
}
