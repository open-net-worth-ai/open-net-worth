// Settings → Security. Ported from the SecuritySection in
// design_handoffs/settings_handoff/prototype/redesign/settings.jsx.
import { useState } from 'react'
import { authFetch } from '../../../../api/client'
import { useCachedFetchState } from '../../../../state/queryCache'
import { Btn, Field, Panel, Select, Toggle, row, useSectionBusy } from '../ds'
import type { SectionProps } from '../ds'
import { GatewayAccountPanel } from './GatewayAccountPanel'
import { PasswordPanel } from './PasswordPanel'
import type { PasswordState } from './PasswordPanel'
import { useT } from '../../../../i18n'

interface AuthSettings {
  session_ttl: number
  trust_loopback: boolean
  auth_disabled: boolean
}

type AuthState = AuthSettings & PasswordState

interface ApiToken {
  token: string
  configured: boolean
}

const TTL_OPTIONS: [string, number][] = [
  ['settings.security.ttl.8h', 8 * 3600],
  ['settings.security.ttl.7d', 7 * 86400],
  ['settings.security.ttl.30d', 30 * 86400],
]

const MASK = '••••••••••••••••••••'

async function getJson<T>(path: string): Promise<T> {
  const r = await authFetch(path)
  if (!r.ok) throw new Error(String(r.status))
  return r.json() as Promise<T>
}

export function SecuritySection({ toast, gatewayMode = false }: SectionProps) {
  const t = useT()
  const {
    data: settings,
    initialLoading: loadingSettings,
    refresh: refreshSettings,
  } = useCachedFetchState<AuthState>(
    '/api/auth/settings',
    () => getJson<AuthState>('/api/auth/settings'),
    { staleTime: 0 },
  )
  useSectionBusy(loadingSettings && !settings)
  const { data: tokenData, refresh: refreshToken } = useCachedFetchState<ApiToken>(
    '/api/auth/api-token',
    () => getJson<ApiToken>('/api/auth/api-token'),
    { staleTime: 0 },
  )

  const [reveal, setReveal] = useState(false)
  // Blocks a second toggle while the first PUT is in flight, so two rapid clicks cannot race.
  const [busy, setBusy] = useState(false)

  // Send ONLY what changed. Spreading the cached `settings` re-asserts every other field
  // from a closure that may already be stale: toggle "Trust loopback", then toggle "Disable
  // auth" before the first PUT's refresh lands, and the second request quietly reverts the
  // first — with a success toast. The endpoint merges partials (exclude_none), so the spread
  // bought nothing and cost that.
  async function patchAuth(patch: Partial<AuthSettings>, message: string) {
    setBusy(true)
    try {
      const res = await authFetch('/api/auth/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      })
      if (!res.ok) {
        toast(t('settings.security.saveFailed', { status: res.status }))
        void refreshSettings()
        return
      }
      void refreshSettings()
      toast(message)
    } catch {
      toast(t('settings.security.unreachable'))
      void refreshSettings()
    } finally {
      setBusy(false)
    }
  }

  async function rotate() {
    try {
      const res = await authFetch('/api/auth/api-token/rotate', { method: 'POST' })
      if (!res.ok) {
        toast(t('settings.security.rotateFailed', { status: res.status }))
        return
      }
      void refreshToken()
      toast(t('settings.security.rotated'))
    } catch {
      toast(t('settings.security.unreachable'))
    }
  }

  async function copyToken() {
    const token = tokenData?.token
    if (!token) return
    try {
      await navigator.clipboard.writeText(token)
      toast(t('settings.security.copied'))
    } catch {
      toast(t('settings.security.copyFailed'))
    }
  }

  // The server stores seconds; snap an unrecognised value onto the nearest offered option
  // rather than rendering a blank select.
  const ttl = settings?.session_ttl ?? 30 * 86400
  const ttlValue = TTL_OPTIONS.some(([, v]) => v === ttl) ? ttl : TTL_OPTIONS[2]![1]

  return (
    <>
      {gatewayMode && <GatewayAccountPanel />}
      {!gatewayMode && <PasswordPanel state={settings} refresh={refreshSettings} toast={toast} />}

      <Panel title={t('settings.security.token.title')} sub={t('settings.security.token.sub')}>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <input
            className="rd-input"
            readOnly
            value={reveal ? tokenData?.token || '' : MASK}
            // Fills the row rather than stopping at a fixed 320px: a real token is ~40
            // characters and the panel is full width, so the cap only wasted space and
            // truncated the thing the field exists to show.
            style={{ flex: 1, minWidth: 0, fontFamily: 'ui-monospace, monospace' }}
            aria-label={t('settings.security.token.title')}
          />
          {/* Sized for the LONGER label so swapping Reveal/Hide doesn't reflow Copy and
              Rotate out from under the pointer mid-click. */}
          <Btn size="xs" style={{ minWidth: 62 }} onClick={() => setReveal(!reveal)}>
            {reveal ? t('settings.security.hide') : t('settings.security.reveal')}
          </Btn>
          <Btn size="xs" onClick={() => void copyToken()}>
            {t('settings.security.copy')}
          </Btn>
          <Btn size="xs" variant="danger" onClick={() => void rotate()}>
            {t('settings.security.rotate')}
          </Btn>
        </div>
      </Panel>

      {!gatewayMode && (
        <Panel title={t('settings.security.auth.title')}>
          <div className="rd-formgrid">
            <Field label={t('settings.security.ttl.label')} help={t('settings.security.ttl.help')}>
              <Select
                value={ttlValue}
                disabled={!settings || busy}
                onChange={(e) =>
                  void patchAuth(
                    { session_ttl: Number(e.target.value) },
                    t('settings.security.ttl.updated'),
                  )
                }
              >
                {TTL_OPTIONS.map(([label, value]) => (
                  <option key={value} value={value}>
                    {t(label)}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          {row(
            t('settings.security.loopback.label'),
            t('settings.security.loopback.help'),
            <Toggle
              on={settings?.trust_loopback ?? false}
              disabled={!settings || busy}
              onChange={(v) =>
                void patchAuth(
                  { trust_loopback: v },
                  v ? t('settings.security.loopback.on') : t('settings.security.loopback.off'),
                )
              }
              label={t('settings.security.loopback.label')}
            />,
          )}
          {row(
            <span style={{ color: 'var(--bad)' }}>{t('settings.security.disable.label')}</span>,
            t('settings.security.disable.help'),
            <Toggle
              on={settings?.auth_disabled ?? false}
              disabled={!settings || busy}
              onChange={(v) =>
                void patchAuth(
                  { auth_disabled: v },
                  v ? t('settings.security.disable.on') : t('settings.security.disable.off'),
                )
              }
              label={t('settings.security.disable.toggle')}
            />,
          )}
        </Panel>
      )}
    </>
  )
}
