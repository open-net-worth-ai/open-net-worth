import { useState } from 'react'
import { desktopClientBridge } from '../../../../platform/desktop'
import { useQueryCache } from '../../../../state/queryCache'
import { ErrorState, Loading } from '../../../ui'
import { Btn, Panel, row } from '../ds'
import { useT } from '../../../../i18n'

const CONNECTION_KEY = 'native:desktop-connection'
const fetchConnection = () => {
  const client = desktopClientBridge()
  return client
    ? client.getConnection()
    : Promise.reject(new Error('Desktop connection is unavailable'))
}

export function DesktopConnectionPanel() {
  const t = useT()
  const client = desktopClientBridge()
  const connection = useQueryCache(CONNECTION_KEY, fetchConnection, { enabled: !!client })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function run(action: () => Promise<unknown>, failure: string) {
    setBusy(true)
    setError(null)
    try {
      await action()
    } catch {
      setError(failure)
    } finally {
      setBusy(false)
    }
  }

  if (!client) return null
  const data = connection.data
  const displayError =
    error ?? (connection.error ? t('settings.desktop.connection.loadFailed') : null)
  const server = data?.mode === 'server'
  return (
    <Panel
      title={t('settings.desktop.connection.title')}
      sub={server ? t('settings.desktop.connection.serverSub') : undefined}
    >
      {connection.initialLoading && !data && (
        <Loading label={t('settings.desktop.connection.loading')} />
      )}
      {displayError && (
        <ErrorState
          message={displayError}
          onRetry={() => void run(connection.refresh, t('settings.desktop.connection.loadFailed'))}
        />
      )}
      {data &&
        row(
          server
            ? t('settings.desktop.connection.connected')
            : t('settings.desktop.connection.thisComputer'),
          server ? <span style={{ overflowWrap: 'anywhere' }}>{data.serverUrl}</span> : null,
          <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
            {server && (
              <Btn
                disabled={busy || !data.serverUrl}
                onClick={() =>
                  void run(() => client.openBrowser(), t('settings.desktop.openBrowserFailed'))
                }
              >
                {t('settings.desktop.openInBrowser')}
              </Btn>
            )}
            <Btn
              disabled={busy}
              onClick={() =>
                void run(
                  () => client.changeConnection(),
                  t('settings.desktop.connection.changeFailed'),
                )
              }
            >
              {t('settings.desktop.connection.change')}
            </Btn>
          </div>,
        )}
    </Panel>
  )
}
