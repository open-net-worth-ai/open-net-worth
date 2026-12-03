// Settings → Developer. Ported from the DeveloperSection in
// design_handoffs/settings_handoff/prototype/redesign/settings.jsx. Connecting other AI apps
// (Settings → MCP) and iPhone Shortcuts are everyday features with their own sections.
// Experimental (feature flags) is generated from the backend registry — ExperimentalPanel.
import { useState } from 'react'
import { authFetch } from '../../../../api/client'
import { useCachedFetchState } from '../../../../state/queryCache'
import { Zap } from '../../../../ui/icons'
import { ExperimentalPanel } from '../ExperimentalPanel'
import { SqlAccessPanel } from '../SqlAccessPanel'
import { Btn, Panel, Select, Toggle, row, useSectionBusy } from '../ds'
import type { SectionProps } from '../ds'
import { useT } from '../../../../i18n'

interface ExtensionRow {
  id: string
  name: string
  version: string
  type: string
  source: string
  domain?: string | null
  description?: string | null
  enabled: boolean
}

async function getJson<T>(path: string): Promise<T> {
  const r = await authFetch(path)
  if (!r.ok) throw new Error(String(r.status))
  return r.json() as Promise<T>
}

export function LogViewer({ toast }: SectionProps) {
  const t = useT()
  const [level, setLevel] = useState('INFO')
  const [q, setQ] = useState('')
  const key = `/api/logs?lines=500&level=${level}&q=${encodeURIComponent(q)}`
  const { data, refresh } = useCachedFetchState<{ lines: string[] }>(
    key,
    () => getJson<{ lines: string[] }>(key),
    { staleTime: 5_000 },
  )

  return (
    <Panel title={t('settings.developer.logs.title')} sub={t('settings.developer.logs.sub')}>
      <div style={{ display: 'flex', gap: 8 }}>
        <Select
          value={level}
          style={{ width: 110 }}
          aria-label={t('settings.developer.logs.level')}
          onChange={(e) => setLevel(e.target.value)}
        >
          <option value="DEBUG">{t('settings.developer.logs.debug')}</option>
          <option value="INFO">{t('settings.developer.logs.info')}</option>
          <option value="WARNING">{t('settings.developer.logs.warn')}</option>
          <option value="ERROR">{t('settings.developer.logs.error')}</option>
        </Select>
        <input
          className="rd-input"
          placeholder={t('settings.developer.logs.search')}
          style={{ maxWidth: 240 }}
          aria-label={t('settings.developer.logs.searchLabel')}
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <Btn
          size="xs"
          onClick={() => {
            void refresh()
            toast(t('settings.developer.refreshed'))
          }}
        >
          {t('settings.developer.refresh')}
        </Btn>
      </div>
      {/* Server logs carry email addresses, account names and other PII (see
          backend/api/logs.py) — never into the screen snapshot. */}
      <div className="rd-code" style={{ height: 340, overflowY: 'auto' }} data-ctx-secret="">
        {(data?.lines ?? []).join('\n') || t('settings.developer.logs.empty')}
      </div>
    </Panel>
  )
}

function CodeExecution({ toast }: SectionProps) {
  const t = useT()
  const { data, initialLoading, refresh } = useCachedFetchState<{
    enabled: boolean
    auto_run: boolean
  }>(
    '/api/config/code-execution',
    () => getJson<{ enabled: boolean; auto_run: boolean }>('/api/config/code-execution'),
    { staleTime: 0 },
  )
  useSectionBusy(initialLoading && !data)
  const codeExec = data?.enabled ?? false
  const autoRun = data?.auto_run ?? false

  async function patch(next: { enabled?: boolean; auto_run?: boolean }, message: string) {
    try {
      const r = await authFetch('/api/config/code-execution', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        // Only what changed — see SecuritySection for why the spread was a race. The one
        // case that genuinely needs both fields is the force-clear, and it passes both.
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
        {t('settings.developer.code.intro')}
      </span>
      {row(
        t('settings.developer.code.title'),
        codeExec ? t('settings.developer.code.onHelp') : t('settings.developer.code.offHelp'),
        <Toggle
          on={codeExec}
          disabled={!data}
          onChange={(v) =>
            // The parent force-clears the child: leaving auto_run set while the feature is off
            // would silently re-arm "always allow" the moment it is switched back on.
            void patch(
              v ? { enabled: true } : { enabled: false, auto_run: false },
              v ? t('settings.developer.code.enabled') : t('settings.developer.code.blocked'),
            )
          }
          label={t('settings.developer.code.title')}
        />,
      )}
      {codeExec
        ? row(
            t('settings.developer.code.always'),
            autoRun
              ? t('settings.developer.code.alwaysOn')
              : t('settings.developer.code.alwaysOff'),
            <Toggle
              on={autoRun}
              onChange={(v) =>
                void patch(
                  { auto_run: v },
                  v
                    ? t('settings.developer.code.allowing')
                    : t('settings.developer.code.prompting'),
                )
              }
              label={t('settings.developer.code.alwaysLabel')}
            />,
          )
        : null}
    </Panel>
  )
}

export function Extensions({ toast }: SectionProps) {
  const t = useT()
  const { data, initialLoading, refresh } = useCachedFetchState<ExtensionRow[]>(
    '/api/extensions',
    () => getJson<ExtensionRow[]>('/api/extensions'),
    { staleTime: 0 },
  )
  useSectionBusy(initialLoading && !data)
  const rows = data ?? []

  async function toggle(x: ExtensionRow, enabled: boolean) {
    try {
      const r = await authFetch(
        `/api/extensions/${encodeURIComponent(x.type)}/${encodeURIComponent(x.id)}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ enabled }),
        },
      )
      if (!r.ok) {
        toast(t('settings.developer.saveFailed', { status: r.status }))
        return
      }
      void refresh()
      toast(enabled ? t('settings.developer.ext.enabled') : t('settings.developer.ext.disabled'))
    } catch {
      toast(t('settings.developer.unreachable'))
    }
  }

  async function uninstall(x: ExtensionRow) {
    try {
      const r = await authFetch(
        `/api/extensions/${encodeURIComponent(x.type)}/${encodeURIComponent(x.id)}`,
        {
          method: 'DELETE',
        },
      )
      if (!r.ok) {
        const body = (await r.json().catch(() => null)) as { detail?: string } | null
        toast(body?.detail || t('settings.developer.ext.uninstallFailed', { status: r.status }))
        return
      }
      void refresh()
      toast(t('settings.developer.ext.uninstalled'))
    } catch {
      toast(t('settings.developer.unreachable'))
    }
  }

  return (
    <Panel title={t('settings.developer.ext.title')} sub={t('settings.developer.ext.sub')} flush>
      {rows.length ? (
        rows.map((x) => (
          <div className="rd-row" key={x.type + '/' + x.id}>
            <span className="rd-row-ic">
              <Zap size={13} strokeWidth={1.7} aria-hidden="true" />
            </span>
            <div className="rd-row-main">
              <div className="rd-row-title">
                {x.name}{' '}
                <span className="rd-faint" style={{ fontWeight: 500, fontSize: 11 }}>
                  {t('settings.developer.ext.version', { version: x.version })}
                </span>
              </div>
              <div className="rd-row-meta">
                <span>{x.description || x.type}</span>
                {x.source === 'shipped' ? <span>{t('settings.developer.ext.bundled')}</span> : null}
              </div>
            </div>
            <div className="rd-row-actions" style={{ opacity: 1, pointerEvents: 'auto' }}>
              <Toggle
                on={x.enabled}
                onChange={(v) => void toggle(x, v)}
                label={t('settings.developer.ext.enable', { name: x.name })}
              />
              {x.source === 'shipped' ? null : (
                <Btn size="xs" variant="ghost" onClick={() => void uninstall(x)}>
                  {t('settings.developer.ext.uninstall')}
                </Btn>
              )}
            </div>
          </div>
        ))
      ) : (
        <div style={{ padding: '14px 18px' }}>
          <span className="rd-help">{t('settings.developer.ext.empty')}</span>
        </div>
      )}
    </Panel>
  )
}

function ScriptSkills({ toast }: SectionProps) {
  const t = useT()
  const kill = useCachedFetchState<{ enabled: boolean }>(
    '/api/config/script-skills',
    () => getJson<{ enabled: boolean }>('/api/config/script-skills'),
    { staleTime: 0 },
  )
  const unattended = useCachedFetchState<{ enabled: boolean }>(
    '/api/config/script-skills-unattended',
    () => getJson<{ enabled: boolean }>('/api/config/script-skills-unattended'),
    { staleTime: 0 },
  )
  useSectionBusy(
    (kill.initialLoading && !kill.data) || (unattended.initialLoading && !unattended.data),
  )
  const scripts = kill.data?.enabled ?? false
  const unattendedOn = unattended.data?.enabled ?? false

  async function put(path: string, enabled: boolean) {
    const r = await authFetch(path, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled }),
    })
    if (!r.ok) throw new Error(String(r.status))
  }

  return (
    <Panel title={t('settings.developer.scripts.title')} sub={t('settings.developer.scripts.sub')}>
      {row(
        t('settings.developer.scripts.title'),
        t('settings.developer.scripts.killHelp'),
        <Toggle
          on={scripts}
          disabled={!kill.data}
          onChange={(v) => {
            void (async () => {
              try {
                await put('/api/config/script-skills', v)
                // Force-clear the child so turning the kill switch back on never silently
                // re-arms unattended runs.
                if (!v && unattendedOn) await put('/api/config/script-skills-unattended', false)
                void kill.refresh()
                void unattended.refresh()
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
      {row(
        t('settings.developer.scripts.unattended'),
        scripts
          ? t('settings.developer.scripts.unattendedHelp')
          : t('settings.developer.scripts.enableFirst'),
        <Toggle
          on={unattendedOn}
          disabled={!scripts}
          onChange={(v) => {
            void (async () => {
              try {
                await put('/api/config/script-skills-unattended', v)
                void unattended.refresh()
                toast(
                  v
                    ? t('settings.developer.scripts.unattendedOn')
                    : t('settings.developer.scripts.unattendedOff'),
                )
              } catch {
                toast(t('settings.developer.saveRetry'))
              }
            })()
          }}
          label={t('settings.developer.scripts.unattended')}
        />,
      )}
    </Panel>
  )
}

export function DeveloperSection({ toast }: SectionProps) {
  return (
    <>
      <ExperimentalPanel toast={toast} />
      <LogViewer toast={toast} />
      <CodeExecution toast={toast} />
      <SqlAccessPanel toast={toast} />
      <Extensions toast={toast} />
      <ScriptSkills toast={toast} />
    </>
  )
}
