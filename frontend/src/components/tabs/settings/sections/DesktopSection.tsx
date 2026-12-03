import { useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import type { DesktopSettings } from '../../../../../../desktop/src/contracts'
import { ErrorState, Loading } from '../../../ui'
import { Badge, Btn, Empty, Panel, Toggle, row } from '../ds'
import {
  DESKTOP_SETTINGS_KEY as SETTINGS_KEY,
  desktopBridge,
  desktopClientBridge,
  fetchDesktopSettings as fetchSettings,
  queueWatchedImport,
} from '../../../../platform/desktop'
import { DesktopConnectionPanel } from './DesktopConnectionPanel'
import { fetchJson } from '../../../../hooks/serverState'
import { setCachedQueryData, useQueryCache } from '../../../../state/queryCache'
import { useT } from '../../../../i18n'

interface ImportJob {
  id: string
  grant_id: string
  status: string
  attachment_id: string | null
  filename: string
  error?: string | null
}

const JOBS_KEY = '/api/desktop/imports'
const fetchJobs = () => fetchJson<{ jobs: ImportJob[] }>(JOBS_KEY)

export function DesktopSection() {
  const local = desktopBridge()
  if (!local && !desktopClientBridge()) return null
  return (
    <>
      <DesktopConnectionPanel />
      {local ? <LocalDesktopSection /> : <ServerActivitySettings />}
    </>
  )
}

function ServerActivitySettings() {
  const t = useT()
  const openActivitySettings = desktopClientBridge()?.openActivitySettings
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  if (!openActivitySettings) return null

  async function open() {
    setBusy(true)
    setError(null)
    try {
      await openActivitySettings!()
    } catch {
      setError(t('settings.desktop.background.openFailed'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Panel
      title={t('settings.desktop.background.title')}
      sub={t('settings.desktop.background.sub')}
    >
      {row(
        t('settings.desktop.background.ready'),
        t('settings.desktop.background.ready.help'),
        <Btn disabled={busy} onClick={() => void open()}>
          {t('settings.desktop.background.open')}
        </Btn>,
      )}
      {error && <ErrorState message={error} />}
    </Panel>
  )
}

function LocalDesktopSection() {
  const t = useT()
  const bridge = desktopBridge()
  const navigate = useNavigate()
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const imports = useQueryCache(JOBS_KEY, fetchJobs, { enabled: !!bridge, refetchInterval: 5000 })
  const preferences = useQueryCache(SETTINGS_KEY, fetchSettings, {
    enabled: !!bridge,
    refetchInterval: bridge ? 5000 : undefined,
  })
  const settings = preferences.data

  async function load() {
    if (!bridge) return
    try {
      await preferences.refresh()
      setError(null)
    } catch {
      setError(t('settings.desktop.loadFailed'))
    }
  }
  async function mutate(action: () => Promise<DesktopSettings>) {
    setBusy(true)
    try {
      setCachedQueryData(SETTINGS_KEY, await action())
      setError(null)
      await imports.refresh()
    } catch {
      setError(t('settings.desktop.saveFailed'))
    } finally {
      setBusy(false)
    }
  }

  async function review(job: ImportJob) {
    if (!job.attachment_id) return
    setBusy(true)
    try {
      await queueWatchedImport({ ...job, attachment_id: job.attachment_id })
      await navigate({
        to: '/accounts',
        search: { account: undefined, txn: undefined, review: undefined },
      })
    } catch {
      setError(t('settings.desktop.reviewFailed'))
    } finally {
      setBusy(false)
    }
  }

  async function chooseBook() {
    if (!bridge) return
    setBusy(true)
    setError(null)
    try {
      await bridge.chooseBookFolder()
    } catch {
      setError(t('settings.desktop.bookFolderFailed'))
    } finally {
      setBusy(false)
    }
  }

  async function openBrowser() {
    if (!bridge) return
    setBusy(true)
    setError(null)
    try {
      await bridge.openBrowser()
    } catch {
      setError(t('settings.desktop.openBrowserFailed'))
    } finally {
      setBusy(false)
    }
  }

  if (!bridge) return null
  if (preferences.initialLoading && !error) return <Loading label={t('settings.desktop.loading')} />
  const displayError = error ?? (preferences.error ? t('settings.desktop.loadFailed') : null)
  const jobs = imports.data?.jobs ?? []
  return (
    <>
      {displayError && <ErrorState message={displayError} onRetry={() => void load()} />}
      {settings && (
        <>
          <Panel
            title={t('settings.desktop.browser.title')}
            sub={t('settings.desktop.browser.sub')}
          >
            {row(
              <span style={{ overflowWrap: 'anywhere' }}>
                {settings.browserUrl ?? t('settings.desktop.browser.unavailable')}
              </span>,
              t('settings.desktop.browser.help'),
              <Btn disabled={busy || !settings.browserUrl} onClick={() => void openBrowser()}>
                {t('settings.desktop.openInBrowser')}
              </Btn>,
            )}
          </Panel>
          <Panel title={t('settings.desktop.activity.title')}>
            {row(
              t('settings.desktop.activity.background'),
              t('settings.desktop.activity.background.help'),
              <Toggle
                label={t('settings.desktop.activity.background')}
                on={settings.background}
                disabled={busy}
                onChange={(on) => void mutate(() => bridge.updateSettings({ background: on }))}
              />,
            )}
            {row(
              t('settings.desktop.activity.launchAtLogin'),
              t('settings.desktop.activity.launchAtLogin.help'),
              <Toggle
                label={t('settings.desktop.activity.launchAtLogin')}
                on={settings.launchAtLogin}
                disabled={busy}
                onChange={(on) => void mutate(() => bridge.updateSettings({ launchAtLogin: on }))}
              />,
            )}
            {row(
              t('settings.desktop.activity.keepAwake'),
              t('settings.desktop.activity.keepAwake.help'),
              <Toggle
                label={t('settings.desktop.activity.keepAwake')}
                on={settings.keepAwake}
                disabled={busy}
                onChange={(on) => void mutate(() => bridge.updateSettings({ keepAwake: on }))}
              />,
            )}
          </Panel>
          <Panel title={t('settings.desktop.notifications.title')}>
            {row(
              t('settings.desktop.notifications.show'),
              t('settings.desktop.notifications.show.help'),
              <Toggle
                label={t('settings.desktop.notifications.show')}
                on={settings.notifications}
                disabled={busy}
                onChange={(on) => void mutate(() => bridge.updateSettings({ notifications: on }))}
              />,
            )}
          </Panel>
          <Panel
            title={t('settings.desktop.folders.title')}
            sub={t('settings.desktop.folders.sub')}
            actions={
              <Btn disabled={busy} onClick={() => void mutate(() => bridge.chooseWatchedFolder())}>
                {t('settings.desktop.folders.choose')}
              </Btn>
            }
          >
            {!settings.watchedFolders.length && (
              <Empty
                title={t('settings.desktop.folders.emptyTitle')}
                body={t('settings.desktop.folders.sub')}
              />
            )}
            {settings.watchedFolders.map((folder) => (
              <div key={folder.id}>
                {row(
                  <>
                    {folder.label}{' '}
                    <Badge tone={!folder.enabled ? 'bad' : folder.available ? 'good' : 'warn'}>
                      {!folder.enabled
                        ? t('settings.desktop.folders.revoked')
                        : folder.available
                          ? t('settings.desktop.folders.watching')
                          : t('settings.desktop.folders.unavailable')}
                    </Badge>
                  </>,
                  <span style={{ overflowWrap: 'anywhere' }}>{folder.location}</span>,
                  <Btn
                    disabled={busy || !folder.enabled}
                    onClick={() => void mutate(() => bridge.revokeWatchedFolder(folder.id))}
                  >
                    {t('settings.desktop.folders.removeAccess')}
                  </Btn>,
                )}
              </div>
            ))}
            {jobs
              .filter((job) => job.status !== 'reviewed')
              .map((job) => (
                <div key={job.id}>
                  {row(
                    job.filename,
                    job.status === 'failed'
                      ? t('settings.desktop.folders.readFailed')
                      : job.status === 'ready'
                        ? null
                        : t('settings.desktop.folders.reading'),
                    job.status === 'ready' && job.attachment_id ? (
                      <Btn size="xs" disabled={busy} onClick={() => void review(job)}>
                        {t('settings.desktop.folders.review')}
                      </Btn>
                    ) : null,
                  )}
                </div>
              ))}
            {Boolean(imports.error) && (
              <ErrorState
                message={t('settings.desktop.folders.importsFailed')}
                onRetry={() => void imports.refresh()}
              />
            )}
          </Panel>
          <Panel title={t('settings.desktop.book.title')} sub={t('settings.desktop.book.sub')}>
            {row(
              t('settings.desktop.book.folder'),
              <span style={{ overflowWrap: 'anywhere' }}>{settings.bookFolder}</span>,
              <Btn
                disabled={busy}
                onClick={() =>
                  void bridge
                    .saveExport()
                    .catch(() => setError(t('settings.desktop.book.exportFailed')))
                }
              >
                {t('settings.desktop.book.export')}
              </Btn>,
            )}
            {row(
              t('settings.desktop.book.openAnother'),
              t('settings.desktop.book.openAnother.help'),
              <Btn disabled={busy} onClick={() => void chooseBook()}>
                {t('settings.desktop.book.openAnotherFolder')}
              </Btn>,
            )}
          </Panel>
        </>
      )}
    </>
  )
}
