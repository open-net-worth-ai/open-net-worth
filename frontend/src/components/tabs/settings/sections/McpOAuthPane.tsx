// The OAuth path of Settings → MCP: set up (a checklist built from the server's own reasons, each
// open item with a way to fix it), connect (the address to paste and where), a client ID and secret
// for an app that asks for one, and the apps already connected.
import { useState } from 'react'
import { Circle, CircleCheck } from '../../../../ui/icons'
import { InfoPopover } from '../../../ui'
import { Btn, Panel } from '../ds'
import type { Toast } from '../ds'
import { ConnectedApps, ConnectorAddress, Credentials, PublicUrl } from './McpOAuthPanel'
import { BLOCKERS, REASONS } from './mcpOAuth'
import type { OAuthStatus } from './mcpOAuth'
import { useT, type TFunction } from '../../../../i18n'

interface Step {
  done: boolean
  label: string
  hint?: string
  fix?: { label: string; section: string }
}

function steps(status: OAuthStatus | null, t: TFunction): Step[] {
  const flag: Step = {
    done: status !== null,
    label: t('settings.mcp.step.flag'),
    hint: t('settings.mcp.step.flagHint'),
    fix: { label: t('settings.mcp.step.openDeveloper'), section: 'developer' },
  }
  if (!status) return [flag]
  const r = new Set(status.reasons)
  return [
    flag,
    {
      done: !r.has('no_password') && !r.has('auth_disabled'),
      label: t('settings.mcp.step.password'),
      hint: t('settings.mcp.step.passwordHint'),
      fix: { label: t('settings.mcp.step.openSecurity'), section: 'security' },
    },
    {
      done: !r.has('loopback_trusted'),
      label: t('settings.mcp.step.always'),
      hint: t('settings.mcp.step.alwaysHint'),
      fix: { label: t('settings.mcp.step.openSecurity'), section: 'security' },
    },
    {
      done: !r.has('no_public_url') && !r.has('invalid_public_url'),
      label: t('settings.mcp.step.publicUrl'),
      hint: r.has('invalid_public_url')
        ? t('settings.mcp.step.publicUrlInvalid')
        : t('settings.mcp.step.publicUrlHint'),
    },
  ]
}

export function OAuthPane({
  status,
  refresh,
  toast,
  openSection,
}: {
  status: OAuthStatus | null
  refresh: () => void
  toast: Toast
  openSection?: (key: string) => void
}) {
  const t = useT()
  const blockers = status ? status.reasons.filter((r) => BLOCKERS.has(r)) : []
  if (blockers.length) {
    return (
      <Panel title={t('settings.mcp.pane.unavailable')}>
        <ul className="mcp-hosted-list">
          {blockers.map((r) => (
            <li key={r}>{REASONS[r] ? t(REASONS[r]) : r}</li>
          ))}
        </ul>
      </Panel>
    )
  }
  return (
    <>
      <Panel title={t('settings.mcp.pane.setUp')} sub={t('settings.mcp.pane.setUpSub')}>
        <ul className="mcp-check">
          {steps(status, t).map((step) => (
            <li key={step.label} className={'mcp-check__item' + (step.done ? ' done' : '')}>
              <span className="mcp-check__mark" aria-hidden="true">
                {step.done ? <CircleCheck size={17} /> : <Circle size={17} />}
              </span>
              <span className="mcp-check__text">
                {step.label}
                {step.hint && !step.done ? (
                  <InfoPopover
                    text={step.hint}
                    label={t('settings.mcp.pane.why', { label: step.label })}
                  />
                ) : null}
              </span>
              {!step.done && step.fix && openSection ? (
                <Btn size="xs" onClick={() => openSection(step.fix!.section)}>
                  {step.fix.label}
                </Btn>
              ) : null}
            </li>
          ))}
        </ul>
        {status ? <PublicUrl status={status} refresh={refresh} toast={toast} /> : null}
      </Panel>
      {status?.available ? (
        <Panel title={t('settings.mcp.pane.connect')} sub={t('settings.mcp.pane.connectSub')}>
          <ConnectorAddress mcpUrl={status.mcp_url} toast={toast} />
        </Panel>
      ) : null}
      {status ? <OtherApps status={status} refresh={refresh} toast={toast} /> : null}
      {status ? (
        <Panel title={t('settings.mcp.pane.connectedApps')}>
          <ConnectedApps apps={status.apps} refresh={refresh} toast={toast} />
        </Panel>
      ) : null}
    </>
  )
}

function OtherApps({
  status,
  refresh,
  toast,
}: {
  status: OAuthStatus
  refresh: () => void
  toast: Toast
}) {
  const t = useT()
  const [open, setOpen] = useState(false)
  return (
    <Panel title={t('settings.mcp.pane.credentials')}>
      <Credentials
        clients={status.clients}
        refresh={refresh}
        toast={toast}
        formOpen={open}
        setFormOpen={setOpen}
      />
    </Panel>
  )
}
