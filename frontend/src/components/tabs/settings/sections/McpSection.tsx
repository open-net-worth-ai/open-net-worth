// Settings → MCP, the API-token path: an app on your computer (Claude Desktop, Claude Code,
// Cursor, VS Code…) connects with a copied config holding the API token. Online apps (claude.ai,
// ChatGPT) use the OAuth path instead (McpOAuthPane). The reverse — Lucius using someone else's
// server — lives in Connectors.
//
// Snippets come from mcpClients.ts (the one source), filled with this instance's real origin,
// its real API token on copy, and the launch command the server reports for this install.
import { useState } from 'react'
import { authFetch } from '../../../../api/client'
import { useCachedFetchState } from '../../../../state/queryCache'
import { Btn, Panel, Toggle, useSectionBusy } from '../ds'
import type { SectionProps } from '../ds'
import {
  FALLBACK_LAUNCH,
  MCP_CLIENTS,
  STDIO_VARIANTS,
  defaultVariant,
  launchNote,
} from './mcpClients'
import type { McpLaunch, StdioVariant } from './mcpClients'
import { useT } from '../../../../i18n'

/** What the rendered snippet shows in place of the real bearer. */
export const TOKEN_MASK = 'ONW_API_TOKEN_PASTED_ON_COPY'

const LOOPBACK = /^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])(:|\/|$)/

async function getJson<T>(path: string): Promise<T> {
  const r = await authFetch(path)
  if (!r.ok) throw new Error(String(r.status))
  return r.json() as Promise<T>
}

export function McpSection({ toast, openSection }: SectionProps) {
  const t = useT()
  const [client, setClient] = useState('claude-desktop')
  // null until the user picks: the default follows what the server reports (Docker → remote).
  const [picked, setPicked] = useState<StdioVariant | null>(null)
  const [npx, setNpx] = useState(false)
  const { data: tokenData, initialLoading: loadingToken } = useCachedFetchState<{ token: string }>(
    '/api/auth/api-token',
    () => getJson<{ token: string }>('/api/auth/api-token'),
    { staleTime: 0 },
  )
  const { data: launchData, initialLoading: loadingLaunch } = useCachedFetchState<McpLaunch>(
    '/api/mcp/connect-info',
    () => getJson<McpLaunch>('/api/mcp/connect-info'),
    { staleTime: 0 },
  )
  useSectionBusy((loadingToken && !tokenData) || (loadingLaunch && !launchData))
  const launch = launchData ?? FALLBACK_LAUNCH
  const variant = picked ?? defaultVariant(launch)
  const origin = window.location.origin
  const token = tokenData?.token || 'YOUR_API_TOKEN'
  const g = MCP_CLIENTS.find((c) => c.id === client) || MCP_CLIENTS[0]!
  const local = g.transport === 'local'
  const showVariants = local && !launch.desktop
  const ctx = { origin, launch, variant: showVariants ? variant : ('installed' as const) }
  const showNpx = showVariants && ctx.variant === 'remote'
  const ctxFull = { ...ctx, npx: showNpx && npx }
  // The DISPLAYED snippet masks the token; only the clipboard gets the real one. Rendering
  // a full-access bearer as page text put it in reach of the Lucius screen snapshot, which
  // walks visible text and ships it to the model provider and into the saved transcript.
  const snippet = g.snippet({ ...ctxFull, token: TOKEN_MASK })
  const copyable = g.snippet({ ...ctxFull, token })

  return (
    <Panel
      className="mcp-token"
      title={t('settings.mcp.token.title')}
      sub={t('settings.mcp.token.sub')}
    >
      <span className="rd-help" style={{ display: 'block', lineHeight: 1.55 }}>
        {t('settings.mcp.token.intro')}
      </span>
      <div>
        <div className="rd-bars-lbl" style={{ marginBottom: 7 }}>
          {t('settings.mcp.token.yourApp')}
        </div>
        <div
          className="rd-seg rd-seg--scroll"
          role="tablist"
          aria-label={t('settings.mcp.token.clientLabel')}
        >
          {MCP_CLIENTS.map((c) => (
            <button
              type="button"
              key={c.id}
              role="tab"
              aria-selected={client === c.id}
              className={'rd-seg-b' + (client === c.id ? ' on' : '')}
              onClick={() => setClient(c.id)}
            >
              {t(c.labelKey)}
            </button>
          ))}
        </div>
      </div>
      <div>
        <span className="rd-help" style={{ display: 'block', lineHeight: 1.55 }}>
          <span className={'rd-badge ' + (local ? '' : 'warn')}>
            {local ? t('settings.mcp.token.local') : t('settings.mcp.token.needsPublic')}
          </span>{' '}
          {t(g.whereKey)}
        </span>
        {!local && LOOPBACK.test(origin) ? (
          <span className="rd-help" style={{ display: 'block', lineHeight: 1.55, marginTop: 6 }}>
            {t('settings.mcp.token.loopback', { host: window.location.host })}
          </span>
        ) : null}
        {showVariants ? (
          <div
            className="rd-seg"
            role="tablist"
            aria-label={t('settings.mcp.token.howRuns')}
            style={{ marginTop: 9 }}
          >
            {STDIO_VARIANTS.map(([key, label]) => (
              <button
                type="button"
                key={key}
                role="tab"
                aria-selected={variant === key}
                className={'rd-seg-b' + (variant === key ? ' on' : '')}
                onClick={() => setPicked(key)}
              >
                {t(label)}
              </button>
            ))}
          </div>
        ) : null}
        {showNpx ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 9 }}>
            <Toggle on={npx} onChange={setNpx} label={t('settings.mcp.token.npx')} />
            <span className="rd-help">{t('settings.mcp.token.npxHelp')}</span>
          </div>
        ) : null}
        {local ? (
          <span className="rd-help" style={{ display: 'block', lineHeight: 1.55, marginTop: 9 }}>
            {launchNote(launch, ctx.variant, ctxFull.npx, t)}
          </span>
        ) : null}
        {/* data-ctx-secret keeps this region out of the screen snapshot entirely — belt as
            well as braces, since the visible text is already masked. */}
        <div className="rd-code" style={{ marginTop: 9 }} data-ctx-secret="">
          {snippet}
        </div>
        <div style={{ display: 'flex', gap: 8, marginTop: 9, flexWrap: 'wrap' }}>
          <Btn
            size="xs"
            onClick={() => {
              void navigator.clipboard
                .writeText(copyable)
                .then(() => toast(t('settings.mcp.token.copied', { app: t(g.labelKey) })))
                .catch(() => toast(t('settings.mcp.token.copyFailed')))
            }}
          >
            {t('settings.mcp.token.copy')}
          </Btn>
          <Btn size="xs" variant="ghost" onClick={() => openSection?.('security')}>
            {t('settings.mcp.token.manage')}
          </Btn>
        </div>
        <span className="rd-help" style={{ display: 'block', lineHeight: 1.55, marginTop: 9 }}>
          {t('settings.mcp.token.oneToken')}
        </span>
      </div>
    </Panel>
  )
}
