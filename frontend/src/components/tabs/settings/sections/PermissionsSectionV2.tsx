// Settings → Permissions: every BUILT-IN tool, one value each — Always allow, Ask or Block (ADR
// `2026-10-11-permissions-are-one-value-per-tool`). Ported from
// design_handoffs/settings_handoff/prototype/redesign/settings-permissions.jsx, then reshaped:
// the list used to show only the decisions the owner had made; now every tool has a row (it is
// seeded with a sensible default — a read runs, a change or a send asks), so the list is the
// whole built-in catalogue, searchable. A connector's or an MCP server's tools are set on that
// connector's own page in the Connectors tab, not here.
//
// The mode (manual / auto / skip) only decides what Ask means. Reset puts a tool back to its
// default and is offered only when the value differs from it.
import { useState } from 'react'
import {
  LEVEL_LABELS,
  LEVEL_ORDER,
  TOOL_PERMISSIONS_KEY,
  listToolPermissions,
  resetToolPermission,
  setToolPermission,
  toolTitle,
} from '../../../../api/toolPermissionsV2'
import type {
  PermissionLevel,
  ToolPermission,
  ToolPermissionsResponse,
} from '../../../../api/toolPermissionsV2'
import { useCachedFetchState } from '../../../../state/queryCache'
import { Badge, Btn, Empty, Panel, Select, useSectionBusy } from '../ds'
import type { SectionProps } from '../ds'
import { useT } from '../../../../i18n'

function isLevel(level: string): level is PermissionLevel {
  return level in LEVEL_LABELS
}

/** True when the owner has moved this tool off its default — or its tool is gone, which Reset
 *  also clears. */
function isChanged(row: ToolPermission): boolean {
  return !row.tool_exists || row.level !== row.default_level
}

function matches(row: ToolPermission, needle: string): boolean {
  if (!needle) return true
  return [toolTitle(row.tool), row.tool, row.description].join(' ').toLowerCase().includes(needle)
}

function PermissionRow({
  row,
  onReset,
  onChange,
}: {
  row: ToolPermission
  onReset: (row: ToolPermission) => void
  onChange: (row: ToolPermission, level: PermissionLevel) => void
}) {
  const t = useT()
  const title = toolTitle(row.tool)
  const editable = row.tool_exists && isLevel(row.level)
  return (
    <div className="rd-permrow-v2" role="row">
      <div className="rd-permrow-tool-v2" title={row.tool}>
        {title}
        {row.description && row.tool_exists ? (
          <div className="rd-permrow-desc">{row.description}</div>
        ) : null}
        {/* A rename retired this tool — the decision is inert but still real, so it is
            RENDERED rather than filtered out: a permission the user set and can no longer
            see is the failure this list exists to fix. */}
        {!row.tool_exists && (
          <div className="rd-permrow-desc">{t('settings.permissions.retired')}</div>
        )}
      </div>
      <span>
        {editable ? (
          <Select
            aria-label={t('settings.permissions.levelFor', { tool: title })}
            value={row.level}
            onChange={(e) => onChange(row, e.target.value as PermissionLevel)}
          >
            {LEVEL_ORDER.map((level) => (
              <option key={level} value={level}>
                {LEVEL_LABELS[level]}
              </option>
            ))}
          </Select>
        ) : (
          <Badge>{isLevel(row.level) ? LEVEL_LABELS[row.level] : row.level}</Badge>
        )}
      </span>
      <span>
        {isChanged(row) ? (
          <Btn
            size="xs"
            variant="ghost"
            onClick={() => onReset(row)}
            aria-label={t('settings.permissions.resetAria', { tool: title })}
          >
            {t('settings.permissions.reset')}
          </Btn>
        ) : (
          <span className="rd-permrow-default">{t('settings.permissions.default')}</span>
        )}
      </span>
    </div>
  )
}

export function PermissionsSectionV2({ toast }: SectionProps) {
  const t = useT()
  const { data, initialLoading, refresh } = useCachedFetchState<ToolPermissionsResponse>(
    TOOL_PERMISSIONS_KEY,
    listToolPermissions,
    { staleTime: 0 },
  )
  useSectionBusy(initialLoading && !data)
  const [query, setQuery] = useState('')
  const [changedOnly, setChangedOnly] = useState(false)

  // Built-in tools only — a connector's and an MCP server's tools live on their Connectors page.
  const all = (data?.permissions ?? []).filter((row) => row.connector_id === 'core')
  const changedCount = all.filter(isChanged).length
  const needle = query.trim().toLowerCase()
  const shown = all.filter((row) => matches(row, needle) && (!changedOnly || isChanged(row)))

  const reset = async (row: ToolPermission) => {
    try {
      const { level } = await resetToolPermission(row.tool, row.connector_id)
      void refresh()
      toast(
        level && isLevel(level)
          ? t('settings.permissions.backTo', {
              tool: toolTitle(row.tool),
              level: LEVEL_LABELS[level],
            })
          : t('settings.permissions.removed', { tool: toolTitle(row.tool) }),
      )
    } catch {
      toast(t('settings.permissions.resetFailed'))
    }
  }

  const change = async (row: ToolPermission, level: PermissionLevel) => {
    try {
      await setToolPermission({ tool: row.tool, level, connector_id: row.connector_id })
      void refresh()
      toast(
        t('settings.permissions.changed', {
          tool: toolTitle(row.tool),
          level: LEVEL_LABELS[level],
        }),
      )
    } catch {
      toast(t('settings.permissions.changeFailed'))
    }
  }

  return (
    <Panel
      title={
        <span>
          {t('settings.permissions.title')} {all.length ? <Badge>{all.length}</Badge> : null}
        </span>
      }
      sub={t('settings.permissions.v2.sub')}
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
      <div className="rd-permtoolbar">
        <input
          className="rd-input"
          type="search"
          value={query}
          placeholder={t('settings.permissions.searchPlaceholder')}
          aria-label={t('settings.permissions.searchLabel')}
          onChange={(e) => setQuery(e.target.value)}
        />
        <Btn
          size="xs"
          variant={changedOnly ? 'primary' : 'ghost'}
          aria-pressed={changedOnly}
          onClick={() => setChangedOnly((on) => !on)}
        >
          {changedOnly
            ? t('settings.permissions.showingChanged')
            : t('settings.permissions.changedCount', { count: changedCount })}
        </Btn>
      </div>
      {shown.length ? (
        <>
          <div className="rd-permrow-v2 head" role="row">
            <span>{t('settings.permissions.col.tool')}</span>
            <span>{t('settings.permissions.col.value')}</span>
            <span></span>
          </div>
          {shown.map((r) => (
            <PermissionRow
              key={r.tool}
              row={r}
              onReset={(row) => void reset(row)}
              onChange={(row, level) => void change(row, level)}
            />
          ))}
        </>
      ) : (
        <Empty
          title={
            initialLoading ? t('settings.permissions.loading') : t('settings.permissions.noMatch')
          }
          body={
            initialLoading
              ? undefined
              : changedOnly && !query
                ? t('settings.permissions.noneChanged')
                : t('settings.permissions.tryAnother')
          }
        />
      )}
    </Panel>
  )
}
