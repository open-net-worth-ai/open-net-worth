// Settings → Developer with permissions_v2 on. The same section as DeveloperSection, minus the
// switches that a tool's own value in Settings → Permissions replaced: the run_code "Always
// allow" switch and "Unattended script runs". What is left here only turns a feature on or off.
import { authFetch } from '../../../../api/client'
import { useCachedFetchState } from '../../../../state/queryCache'
import { ExperimentalPanel } from '../ExperimentalPanel'
import { SqlAccessPanel } from '../SqlAccessPanel'
import { Panel, Toggle, row, useSectionBusy } from '../ds'
import type { SectionProps } from '../ds'
import { Extensions, LogViewer } from './DeveloperSection'
import { useT } from '../../../../i18n'

async function getJson<T>(path: string): Promise<T> {
  const r = await authFetch(path)
  if (!r.ok) throw new Error(String(r.status))
  return r.json() as Promise<T>
}

function CodeExecutionV2({ toast }: SectionProps) {
  const t = useT()
  const { data, initialLoading, refresh } = useCachedFetchState<{ enabled: boolean }>(
    '/api/config/code-execution',
    () => getJson<{ enabled: boolean }>('/api/config/code-execution'),
    { staleTime: 0 },
  )
  useSectionBusy(initialLoading && !data)
  const codeExec = data?.enabled ?? false

  async function patch(next: { enabled: boolean }, message: string) {
    try {
      const r = await authFetch('/api/config/code-execution', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(next),
      })
      if (!r.ok) {
        toast(t('settings.developer.saveFailed', { status: r.status }))
        return
      }
      void refresh()
      toast(message)
    } catch {
      toast(t('settings.developer.unreachable'))
    }
  }

  return (
    <Panel title={t('settings.developer.code.title')} sub={t('settings.developer.code.sub')}>
      <span className="rd-help" style={{ display: 'block', lineHeight: 1.55 }}>
        {t('settings.developer.code.introV2')}
      </span>
      {row(
        t('settings.developer.code.title'),
        codeExec ? t('settings.developer.code.onHelpV2') : t('settings.developer.code.offHelp'),
        <Toggle
          on={codeExec}
          disabled={!data}
          onChange={(v) =>
            void patch(
              { enabled: v },
              v ? t('settings.developer.code.enabled') : t('settings.developer.code.blocked'),
            )
          }
          label={t('settings.developer.code.title')}
        />,
      )}
    </Panel>
  )
}

function ScriptSkillsV2({ toast }: SectionProps) {
  const t = useT()
  const kill = useCachedFetchState<{ enabled: boolean }>(
    '/api/config/script-skills',
    () => getJson<{ enabled: boolean }>('/api/config/script-skills'),
    { staleTime: 0 },
  )
  useSectionBusy(kill.initialLoading && !kill.data)
  const scripts = kill.data?.enabled ?? false

  async function put(enabled: boolean) {
    const r = await authFetch('/api/config/script-skills', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled }),
    })
    if (!r.ok) throw new Error(String(r.status))
  }

  return (
    <Panel
      title={t('settings.developer.scripts.title')}
      sub={t('settings.developer.scripts.subV2')}
    >
      {row(
        t('settings.developer.scripts.title'),
        t('settings.developer.scripts.killHelpV2'),
        <Toggle
          on={scripts}
          disabled={!kill.data}
          onChange={(v) => {
            void (async () => {
              try {
                await put(v)
                void kill.refresh()
                toast(
                  v
                    ? t('settings.developer.scripts.enabled')
                    : t('settings.developer.scripts.blocked'),
                )
              } catch {
                toast(t('settings.developer.saveRetry'))
              }
            })()
          }}
          label={t('settings.developer.scripts.title')}
        />,
      )}
    </Panel>
  )
}

export function DeveloperSectionV2({ toast }: SectionProps) {
  return (
    <>
      <ExperimentalPanel toast={toast} />
      <LogViewer toast={toast} />
      <CodeExecutionV2 toast={toast} />
      <SqlAccessPanel toast={toast} />
      <Extensions toast={toast} />
      <ScriptSkillsV2 toast={toast} />
    </>
  )
}
