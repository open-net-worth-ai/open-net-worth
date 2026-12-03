// Settings → Permissions. Ported from
// design_handoffs/settings_handoff/prototype/redesign/settings-permissions.jsx, then updated
// for the 2026-08-14 permission-store merge (ADR
// `2026-08-14-one-permission-store-for-every-tool`): this list used to show only durable
// `tool_grants` rows (always "Always"). The shared API now returns every stored decision in
// the app, but this Settings surface deliberately shows only built-in (`core`) tools. Connector,
// web-search, and MCP decisions stay on their owning connector pages.
//
// Reads never ask; writes (and send_email) confirm every time until a tool is set to
// `always_allow` here or elsewhere. Revoking here resets a tool to its DEFAULT
// (`needs_approval`) — it is the only way to undo a decision (decisions survive a checkpoint
// restore).
import { useState } from 'react'
import {
  CORE_CONNECTOR_ID,
  YOLO_TOOL,
  clearToolPermission,
  listToolPermissions,
} from '../../../../api/toolPermissions'
import type { DecisionRow, DecisionsResponse } from '../../../../api/toolPermissions'
import { useCachedFetchState } from '../../../../state/queryCache'
import { fDate } from '../../../../utils/format'
import { Badge, Btn, Empty, Panel, useSectionBusy } from '../ds'
import type { BadgeTone, SectionProps } from '../ds'
import { useT, type TFunction } from '../../../../i18n'

/** Level → [badge text, badge tone]. The text is the real level — never a hardcoded
 *  "Always", which is what this row rendered before the merge when every row here really
 *  was a durable grant. It no longer is: a "Blocked" set under Connectors shows up here too. */
const LEVEL_META: Record<string, { labelKey: string; tone: BadgeTone }> = {
  always_allow: { labelKey: 'settings.permissions.level.alwaysAllow', tone: 'good' },
  needs_approval: { labelKey: 'settings.permissions.level.needsApproval', tone: '' },
  blocked: { labelKey: 'settings.permissions.level.blocked', tone: 'bad' },
}

function levelMeta(level: string, t: TFunction): { label: string; tone: BadgeTone } {
  const meta = LEVEL_META[level]
  return meta ? { label: t(meta.labelKey), tone: meta.tone } : { label: level, tone: '' }
}

function capitalize(s: string): string {
  return s ? s[0]!.toUpperCase() + s.slice(1) : s
}

/** A decision's OWNER, in words — `connector_id` is an opaque id (`core`, `plaid`,
 *  `mcp:firecrawl`, `web_search:tavily`), and a bare `sync_plaid_now` row with no context
 *  is a puzzle now that a Connectors-tab decision shows up here too. */
function ownerLabel(connectorId: string, t: TFunction): string {
  if (connectorId === CORE_CONNECTOR_ID) return t('settings.permissions.owner.builtIn')
  if (connectorId.startsWith('mcp:')) return `MCP • ${connectorId.slice(4)}`
  if (connectorId.startsWith('web_search:'))
    return t('settings.permissions.owner.webSearch', { name: capitalize(connectorId.slice(11)) })
  return capitalize(connectorId.replace(/_/g, ' '))
}

function PermissionRow({
  row,
  onReset,
}: {
  row: DecisionRow
  onReset: (row: DecisionRow) => void
}) {
  const t = useT()
  const [armed, setArmed] = useState(false)
  const isYolo = row.tool === YOLO_TOOL
  const meta = levelMeta(row.level, t)
  return (
    <div className="rd-permrow" role="row">
      <div className="rd-permrow-tool">
        {isYolo ? t('settings.permissions.yolo') : row.tool}
        {/* A rename retired this tool — the decision is inert but still real, so it is
            RENDERED rather than filtered out: a permission the user set and can no longer
            see is the failure this list exists to fix. */}
        {!isYolo && !row.tool_exists && (
          <div style={{ fontSize: 11, fontWeight: 400, color: 'var(--faint)', marginTop: 2 }}>
            {t('settings.permissions.retired')}
          </div>
        )}
      </div>
      <span className="rd-permrow-owner">{ownerLabel(row.connector_id, t)}</span>
      <span>
        {/* Yolo is always flagged `bad` regardless of its (always `always_allow`) level —
            it is the one decision that silences every confirmation in the app, which
            deserves the loud tone even though the level itself is the "safe" one. */}
        <Badge tone={isYolo ? 'bad' : meta.tone}>{meta.label}</Badge>
      </span>
      <span className="rd-permrow-when">{fDate(row.updated_at, 'short', 'always')}</span>
      <span>
        <Btn
          size="xs"
          variant={armed ? 'danger' : 'ghost'}
          onClick={() => {
            if (!armed) {
              setArmed(true)
              setTimeout(() => setArmed(false), 4000)
            } else {
              setArmed(false)
              onReset(row)
            }
          }}
          aria-label={
            isYolo
              ? t('settings.permissions.resetAllAria')
              : t('settings.permissions.resetAria', { tool: row.tool })
          }
        >
          {armed ? t('settings.permissions.confirmReset') : t('settings.permissions.reset')}
        </Btn>
      </span>
    </div>
  )
}

export function PermissionsSection({ toast }: SectionProps) {
  const t = useT()
  const { data, initialLoading, refresh } = useCachedFetchState<DecisionsResponse>(
    '/api/tool-permissions',
    listToolPermissions,
    { staleTime: 0 },
  )
  useSectionBusy(initialLoading && !data)

  const rows = (data?.permissions ?? []).filter((row) => row.connector_id === CORE_CONNECTOR_ID)

  const reset = async (row: DecisionRow) => {
    try {
      await clearToolPermission(row.tool, row.connector_id)
      void refresh()
      toast(t('settings.permissions.resetDone'))
    } catch {
      toast(t('settings.permissions.resetFailed'))
    }
  }

  return (
    <Panel
      title={
        <span>
          {t('settings.permissions.title')} {rows.length ? <Badge>{rows.length}</Badge> : null}
        </span>
      }
      sub={t('settings.permissions.sub')}
      actions={
        <Btn
          size="xs"
          variant="ghost"
          onClick={() => {
            void refresh()
            toast(t('settings.permissions.refreshed'))
          }}
        >
          {t('settings.permissions.refresh')}
        </Btn>
      }
    >
      {rows.length ? (
        <>
          <div className="rd-permrow head" role="row">
            <span>{t('settings.permissions.col.tool')}</span>
            <span>{t('settings.permissions.col.owner')}</span>
            <span>{t('settings.permissions.col.level')}</span>
            <span>{t('settings.permissions.col.updated')}</span>
            <span></span>
          </div>
          {rows.map((r) => (
            <PermissionRow
              key={`${r.connector_id}:${r.tool}`}
              row={r}
              onReset={(row) => void reset(row)}
            />
          ))}
        </>
      ) : (
        <Empty
          title={t('settings.permissions.empty.title')}
          body={t('settings.permissions.empty.body')}
        />
      )}
    </Panel>
  )
}
