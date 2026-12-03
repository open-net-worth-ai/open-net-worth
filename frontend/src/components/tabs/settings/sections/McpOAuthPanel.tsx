// The OAuth path of Settings → MCP (flag mcp_oauth): claude.ai, Claude on the phone, Claude
// Desktop's custom connectors and ChatGPT. The status call answers 404 while the flag is off.
//
// The pieces live here — the status, the public address every OAuth URL is built from (prefilled
// from the page's own https origin, saved only on Save), the address to paste, the apps connected
// with Revoke, and app credentials for an app that can't use the built-in identity. The pane that
// lays them out as a checklist is McpOAuthPane.tsx.
import { useState } from 'react'
import { authFetch } from '../../../../api/client'
import { Badge, Btn, Field, row } from '../ds'
import type { Toast } from '../ds'
import { ConfirmDialog } from '../../../ui/ConfirmDialog'
import type { ConfirmDialogData } from '../../../ui/ConfirmDialog'
import { KEY, suggestedPublicUrl } from './mcpOAuth'
import { Trans } from '../../../../i18n/Trans'
import { t, useT } from '../../../../i18n'
import type { OAuthApp, OAuthClient, OAuthStatus } from './mcpOAuth'

/** A pending confirmation: what the app's dialog shows, and what runs on Confirm. */
type Ask = { data: ConfirmDialogData; run: () => void } | null

function AskDialog({ ask, setAsk }: { ask: Ask; setAsk: (a: Ask) => void }) {
  return (
    <ConfirmDialog
      data={ask?.data ?? null}
      onConfirm={() => {
        const run = ask?.run
        setAsk(null)
        run?.()
      }}
      onCancel={() => setAsk(null)}
    />
  )
}

interface Created {
  client_id: string
  client_secret: string
}

async function send(path: string, method: string, body?: unknown): Promise<Response> {
  return authFetch(path, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
}

async function detail(r: Response): Promise<string> {
  try {
    const body = (await r.json()) as { detail?: unknown }
    return typeof body.detail === 'string'
      ? body.detail
      : t('settings.mcp.failed', { status: r.status })
  } catch {
    return t('settings.mcp.failed', { status: r.status })
  }
}

function copy(text: string, what: string, toast: Toast): void {
  void navigator.clipboard
    .writeText(text)
    .then(() => toast(t('settings.mcp.copied', { what })))
    .catch(() => toast(t('settings.mcp.copyFailed')))
}

function when(iso: string | null): string {
  if (!iso) return t('settings.mcp.never')
  const d = new Date(iso.replace(/\.\d+Z$/, 'Z'))
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString()
}

export function ConnectorAddress({ mcpUrl, toast }: { mcpUrl: string; toast: Toast }) {
  const tr = useT()
  return (
    <div className="mcp-hosted-status">
      <Field
        span="full"
        label={tr('settings.mcp.address.label')}
        help={tr('settings.mcp.address.help')}
      >
        <div className="mcp-hosted-url">
          <input
            className="rd-input"
            aria-label={tr('settings.mcp.address.label')}
            readOnly
            value={mcpUrl}
            data-ctx-secret=""
            onFocus={(e) => e.target.select()}
          />
          <Btn size="xs" onClick={() => copy(mcpUrl, tr('settings.mcp.address.what'), toast)}>
            {tr('settings.mcp.copy')}
          </Btn>
        </div>
      </Field>
      <ul className="mcp-hosted-list">
        <li>
          <Trans k="settings.mcp.address.claude" values={{ b: (c) => <strong>{c}</strong> }} />
        </li>
        <li>
          <Trans k="settings.mcp.address.chatgpt" values={{ b: (c) => <strong>{c}</strong> }} />
        </li>
      </ul>
    </div>
  )
}

export function PublicUrl({
  status,
  refresh,
  toast,
}: {
  status: OAuthStatus
  refresh: () => void
  toast: Toast
}) {
  const tr = useT()
  const [value, setValue] = useState(status.public_url || suggestedPublicUrl())
  const fromEnv = status.public_url_source === 'env'
  const [ask, setAsk] = useState<Ask>(null)
  function save() {
    if (status.apps.length && value !== status.public_url) {
      setAsk({
        data: {
          title: tr('settings.mcp.publicUrl.changeTitle'),
          body: tr('settings.mcp.publicUrl.changeBody'),
          confirmLabel: tr('settings.mcp.publicUrl.changeConfirm'),
          danger: true,
        },
        run: () => void put(),
      })
      return
    }
    void put()
  }
  async function put() {
    const r = await send(`${KEY}/public-url`, 'PUT', { public_url: value })
    if (!r.ok) return toast(await detail(r))
    toast(tr('settings.mcp.publicUrl.saved'))
    refresh()
  }
  return (
    <>
      <AskDialog ask={ask} setAsk={setAsk} />
      <Field
        label={tr('settings.mcp.publicUrl.label')}
        help={
          fromEnv
            ? tr('settings.mcp.publicUrl.fromEnv')
            : !status.public_url && value && value === suggestedPublicUrl()
              ? tr('settings.mcp.publicUrl.suggested')
              : tr('settings.mcp.publicUrl.help')
        }
      >
        <div style={{ display: 'flex', gap: 8 }}>
          <input
            className="rd-input"
            aria-label={tr('settings.mcp.publicUrl.label')}
            value={value}
            disabled={fromEnv}
            placeholder="https://wealth.example.com"
            onChange={(e) => setValue(e.target.value)}
          />
          {fromEnv ? null : (
            <Btn size="xs" onClick={save} disabled={value === status.public_url}>
              {tr('settings.mcp.save')}
            </Btn>
          )}
        </div>
      </Field>
    </>
  )
}

export function ConnectedApps({
  apps,
  refresh,
  toast,
}: {
  apps: OAuthApp[]
  refresh: () => void
  toast: Toast
}) {
  const tr = useT()
  const [ask, setAsk] = useState<Ask>(null)
  function revoke(app: OAuthApp) {
    setAsk({
      data: {
        title: tr('settings.mcp.apps.disconnectTitle', { name: app.name }),
        body: tr('settings.mcp.apps.disconnectBody', { host: app.host }),
        confirmLabel: tr('settings.mcp.apps.disconnect'),
        danger: true,
      },
      run: () => void disconnect(app),
    })
  }
  async function disconnect(app: OAuthApp) {
    const r = await send(`${KEY}/apps/${encodeURIComponent(app.grant_id)}`, 'DELETE')
    if (!r.ok) return toast(await detail(r))
    toast(tr('settings.mcp.apps.disconnected', { name: app.name }))
    refresh()
  }
  return (
    <div>
      <AskDialog ask={ask} setAsk={setAsk} />
      {apps.length === 0 ? (
        <span className="rd-help">{tr('settings.mcp.apps.none')}</span>
      ) : (
        apps.map((app) => (
          <div key={app.grant_id} style={{ marginBottom: 8 }}>
            {row(
              <>
                {app.name}{' '}
                <Badge tone={app.scopes.includes('write') ? 'warn' : ''}>
                  {app.scopes.includes('write')
                    ? tr('settings.mcp.apps.scopeWrite')
                    : app.scopes.includes('talk')
                      ? tr('settings.mcp.apps.scopeTalk')
                      : tr('settings.mcp.apps.scopeRead')}
                </Badge>
              </>,
              tr('settings.mcp.apps.meta', {
                host: app.host,
                connected: when(app.connected_at),
                used: when(app.last_used_at),
              }),
              <Btn size="xs" variant="danger" onClick={() => revoke(app)}>
                {tr('settings.mcp.apps.revoke')}
              </Btn>,
            )}
          </div>
        ))
      )}
    </div>
  )
}

export function Credentials({
  clients,
  refresh,
  toast,
  formOpen,
  setFormOpen,
}: {
  clients: OAuthClient[]
  refresh: () => void
  toast: Toast
  formOpen: boolean
  setFormOpen: (open: boolean) => void
}) {
  const tr = useT()
  const [name, setName] = useState('')
  const [redirect, setRedirect] = useState('')
  const [created, setCreated] = useState<Created | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [ask, setAsk] = useState<Ask>(null)
  async function create() {
    setError(null)
    const r = await send(`${KEY}/clients`, 'POST', { name, redirect_uris: [redirect.trim()] })
    if (!r.ok) return setError(await detail(r))
    const body = (await r.json()) as { created: Created }
    setCreated(body.created)
    setName('')
    setRedirect('')
    setFormOpen(false)
    refresh()
  }
  function remove(c: OAuthClient) {
    setAsk({
      data: {
        title: tr('settings.mcp.cred.deleteTitle', { name: c.name }),
        body: tr('settings.mcp.cred.deleteBody'),
        confirmLabel: tr('settings.mcp.cred.delete'),
        danger: true,
      },
      run: () => void destroy(c),
    })
  }
  async function destroy(c: OAuthClient) {
    const r = await send(`${KEY}/clients/${encodeURIComponent(c.client_id)}`, 'DELETE')
    if (!r.ok) return toast(await detail(r))
    refresh()
  }
  return (
    <div className="mcp-cred">
      <AskDialog ask={ask} setAsk={setAsk} />
      {clients.map((c) => (
        <div key={c.client_id} style={{ marginBottom: 8 }}>
          {row(
            c.name,
            c.redirect_uris.join(', '),
            <Btn size="xs" variant="ghost" onClick={() => remove(c)}>
              {tr('settings.mcp.cred.delete')}
            </Btn>,
          )}
        </div>
      ))}
      {created ? (
        <div style={{ marginBottom: 8 }}>
          <div className="rd-code" data-ctx-secret="">
            {tr('settings.mcp.cred.created', {
              id: created.client_id,
              secret: created.client_secret,
            })}
          </div>
          <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
            <Btn
              size="xs"
              onClick={() => copy(created.client_id, tr('settings.mcp.cred.idWhat'), toast)}
            >
              {tr('settings.mcp.cred.copyId')}
            </Btn>
            <Btn
              size="xs"
              onClick={() => copy(created.client_secret, tr('settings.mcp.cred.secretWhat'), toast)}
            >
              {tr('settings.mcp.cred.copySecret')}
            </Btn>
          </div>
        </div>
      ) : null}
      {formOpen ? (
        <>
          <Field
            span="full"
            label={tr('settings.mcp.cred.appName')}
            help={tr('settings.mcp.cred.appNameHelp')}
          >
            <input
              className="rd-input"
              aria-label={tr('settings.mcp.cred.appName')}
              placeholder={tr('settings.mcp.cred.appNamePlaceholder')}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </Field>
          <Field
            span="full"
            label={tr('settings.mcp.cred.callback')}
            help={tr('settings.mcp.cred.callbackHelp')}
          >
            <input
              className="rd-input"
              aria-label={tr('settings.mcp.cred.callback')}
              placeholder="https://app.example.com/oauth/callback"
              value={redirect}
              onChange={(e) => {
                setRedirect(e.target.value)
                setError(null)
              }}
            />
            {error ? <span className="mcp-cred__error">{error}</span> : null}
          </Field>
          <div style={{ display: 'flex', gap: 8 }}>
            <Btn
              size="xs"
              onClick={() => void create()}
              disabled={!name.trim() || !redirect.trim()}
            >
              {tr('settings.mcp.cred.create')}
            </Btn>
            <Btn size="xs" variant="ghost" onClick={() => setFormOpen(false)}>
              {tr('settings.mcp.cancel')}
            </Btn>
          </div>
        </>
      ) : (
        <div className="mcp-other">
          <span className="rd-help">{clients.length ? '' : tr('settings.mcp.cred.intro')}</span>
          <Btn size="xs" onClick={() => setFormOpen(true)}>
            {clients.length ? tr('settings.mcp.cred.new') : tr('settings.mcp.cred.createFirst')}
          </Btn>
        </div>
      )}
    </div>
  )
}
