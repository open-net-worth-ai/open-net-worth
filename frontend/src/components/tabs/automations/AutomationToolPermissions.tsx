import { useEffect, useRef, useState } from 'react'
import { ChevronDown, Plus, Trash2 } from 'lucide-react'
import type { Automation } from '../../../api/automations'
import {
  LEVEL_LABELS,
  TOOL_PERMISSIONS_KEY,
  listToolPermissions,
  ownerLabel,
} from '../../../api/toolPermissionsV2'
import type { PermissionLevel, ToolPermissionsResponse } from '../../../api/toolPermissionsV2'
import { useCachedFetchState } from '../../../state/queryCache'
import { Select } from '../../ui'
import {
  listedName,
  listedTitle,
  removeEntry,
  removeTool,
  setTool,
  toolRows,
} from './toolPermissions'
import type { AutomationToolValue, ToolLists } from './toolPermissions'
import { useT } from '../../../i18n'

/** The most picker rows drawn at once — the catalogue is a few hundred tools, so narrow it by
 *  typing rather than render them all. */
const PICKER_LIMIT = 80

/** One Automation's own say over individual tools, on top of the global setting: **Always
 *  allow** a tool here (it never asks in this Automation) or **Block** it here (it is refused,
 *  and the run carries on without it). Everything not listed follows the tool's global value;
 *  a tool set to Ask is handled by this Automation's mode. The tool list is the same one
 *  Settings → Permissions shows. */
export function AutomationToolPermissions({
  automation,
  busy,
  modeLabel,
  onSave,
}: {
  automation: Automation
  busy: boolean
  modeLabel: string
  onSave: (lists: ToolLists) => void
}) {
  const t = useT()
  // Built at render: LEVEL_LABELS reads the interface language when it is read.
  const valueOptions = [
    { value: 'always_allow', label: LEVEL_LABELS.always_allow },
    { value: 'blocked', label: LEVEL_LABELS.blocked },
  ]
  const { data } = useCachedFetchState<ToolPermissionsResponse>(
    TOOL_PERMISSIONS_KEY,
    listToolPermissions,
    { staleTime: 0 },
  )
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const pickerRef = useRef<HTMLDivElement>(null)
  const lists: ToolLists = {
    always_allowed: automation.always_allowed ?? [],
    blocked: automation.blocked ?? [],
  }
  const rows = toolRows(lists)
  const listed = new Set(rows.flatMap((row) => (row.tool ? [row.tool] : [])))

  useEffect(() => {
    if (!open) return
    const onDown = (event: MouseEvent) => {
      if (!pickerRef.current?.contains(event.target as Node)) setOpen(false)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const needle = query.trim().toLowerCase()
  const candidates = (data?.permissions ?? []).filter(
    (row) =>
      row.tool_exists &&
      !listed.has(listedName(row)) &&
      (!needle ||
        [listedTitle(listedName(row)), row.tool, row.description, ownerLabel(row.connector_id)]
          .join(' ')
          .toLowerCase()
          .includes(needle)),
  )
  const globalLabel = (tool: string) => {
    const level = data?.permissions.find((row) => listedName(row) === tool)?.level
    return level && level in LEVEL_LABELS ? LEVEL_LABELS[level as PermissionLevel] : null
  }

  const choose = (tool: string, value: AutomationToolValue) => {
    onSave(setTool(lists, tool, value))
    setOpen(false)
    setQuery('')
  }

  return (
    <>
      {rows.length > 0 && (
        <div className="a3-perm" role="table" aria-label={t('automations.permissions.tableAria')}>
          <div className="a3-perm-row head" role="row">
            <span>{t('automations.permissions.tool')}</span>
            <span className="a3-perm-head-value">{t('automations.permissions.inThis')}</span>
          </div>
          {rows.map((row) => {
            const title = row.tool ? listedTitle(row.tool) : row.label
            return (
              <div
                className="a3-perm-row"
                role="row"
                key={`${row.value}:${row.label}:${row.entryIndex ?? ''}`}
              >
                <span className="a3-perm-name" title={row.tool ?? undefined}>
                  {title}
                </span>
                {row.tool ? (
                  <span className="a3-perm-select">
                    <Select
                      dense
                      aria-label={t('automations.permissions.rowAria', { title })}
                      value={row.value}
                      disabled={busy}
                      options={valueOptions}
                      onChange={(event) =>
                        onSave(setTool(lists, row.tool!, event.target.value as AutomationToolValue))
                      }
                    />
                    <ChevronDown size={13} className="a3-perm-select-chev" aria-hidden="true" />
                  </span>
                ) : (
                  <span className="a3-perm-fixed">{LEVEL_LABELS.always_allow}</span>
                )}
                <button
                  type="button"
                  className="a3-iconbtn danger"
                  aria-label={t('automations.permissions.removeAria', { title })}
                  title={t('automations.permissions.remove')}
                  disabled={busy}
                  onClick={() =>
                    onSave(
                      row.tool
                        ? removeTool(lists, row.tool)
                        : removeEntry(lists, row.entryIndex ?? 0),
                    )
                  }
                >
                  <Trash2 size={14} strokeWidth={1.8} aria-hidden="true" />
                </button>
              </div>
            )
          })}
        </div>
      )}
      <div className="a3-perm-add" ref={pickerRef}>
        <button
          type="button"
          className="a3-linkbtn"
          aria-expanded={open}
          disabled={busy}
          onClick={() => setOpen((on) => !on)}
        >
          <Plus size={12} aria-hidden="true" /> {t('automations.permissions.addTool')}
        </button>
        {open && (
          <div
            className="a3-perm-picker"
            role="dialog"
            aria-label={t('automations.permissions.addAria')}
          >
            <input
              type="search"
              autoFocus
              value={query}
              placeholder={t('automations.permissions.searchPlaceholder')}
              aria-label={t('automations.permissions.searchAria')}
              onChange={(event) => setQuery(event.target.value)}
            />
            <div className="a3-perm-list">
              {candidates.slice(0, PICKER_LIMIT).map((row) => (
                <div className="a3-perm-cand" key={`${row.connector_id}:${row.tool}`}>
                  <span className="a3-perm-cand-main">
                    <b title={listedName(row)}>{listedTitle(listedName(row))}</b>
                    <span className="a3-perm-cand-sub">
                      {ownerLabel(row.connector_id)}
                      {globalLabel(listedName(row))
                        ? ` · ${t('automations.permissions.globally', { level: globalLabel(listedName(row))! })}`
                        : ''}
                      {row.description ? ` — ${row.description}` : ''}
                    </span>
                  </span>
                  <button
                    type="button"
                    className="a3-perm-pick"
                    aria-label={t('automations.permissions.alwaysAllowAria', {
                      title: listedTitle(listedName(row)),
                    })}
                    onClick={() => choose(listedName(row), 'always_allow')}
                  >
                    {LEVEL_LABELS.always_allow}
                  </button>
                  <button
                    type="button"
                    className="a3-perm-pick danger"
                    aria-label={t('automations.permissions.blockAria', {
                      title: listedTitle(listedName(row)),
                    })}
                    onClick={() => choose(listedName(row), 'blocked')}
                  >
                    {LEVEL_LABELS.blocked}
                  </button>
                </div>
              ))}
              {candidates.length === 0 && (
                <div className="a3-block-note">
                  {data
                    ? t('automations.permissions.noMatch')
                    : t('automations.permissions.loading')}
                </div>
              )}
              {candidates.length > PICKER_LIMIT && (
                <div className="a3-block-note">
                  {t('automations.permissions.more', { count: candidates.length - PICKER_LIMIT })}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
      <div className="a3-block-note">
        {t('automations.permissions.everythingElse', { mode: modeLabel })}
      </div>
    </>
  )
}
