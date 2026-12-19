/**
 * Sidebar.tsx — Accounts tab sidebar: net-worth header + grouped accounts +
 * venue nesting + resize handle + collapse button + affordances.
 *
 * Presentational — receives data and callbacks as props from AccountsTab.
 * Port of prototype/accounts/app.jsx Sidebar + AccountRow.
 */

import { useState } from 'react'
import type { PointerEventHandler } from 'react'
import { fBaseCompact, getBaseCurrency } from '../../../utils/format'
import { EntityRow } from '../../../lucius/EntityRow'
import type { Account, AccountGroup } from './types'
import { accountValue, fBase, fCur } from './data'
import { TYPE_ORDER, typeLabel } from './categories'
import { arrangeType, DEFAULT_ARRANGEMENT, unitIds } from './accountArrangement'
import { AccountsReorder } from './AccountsReorder'
import { AccountsSortMenu } from './AccountsSortMenu'
import type { ArrangementState } from './useAccountArrangement'
import { ChevronRight, Link2 } from '../../../ui/icons'
import { countNeedsReconciling, needReconcilingLabel, needsReconciling } from './reconcileDue'
import { sidebarLine } from './valuation'
import {
  useBankSyncMarks,
  type SyncMark,
  type SyncTone,
} from '../automations/datasync/bankSyncMarks'
import { useT } from '../../../i18n'

// ── Local icon helpers (SVG, pixel-centered) ─────────────────────────────────

function IconPlus({ size = 12 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.6"
      strokeLinecap="round"
    >
      <path d="M12 5v14M5 12h14" />
    </svg>
  )
}

function IconChevrons({ dir = 'left', size = 13 }: { dir?: 'left' | 'right'; size?: number }) {
  const d = dir === 'left' ? 'M17 6l-6 6 6 6M11 6l-6 6 6 6' : 'M7 6l6 6-6 6M13 6l6 6-6 6'
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={d} />
    </svg>
  )
}

// ── Prop types ───────────────────────────────────────────────────────────────

export interface SidebarTotals {
  cash: number
  fixed_deposit: number
  investment: number
  retirement: number
  receivable: number
  credit: number
  loan: number
  liabilities: number
}

export interface SidebarProps {
  accounts: Account[]
  groups: AccountGroup[]
  /** Raw sidebar-group totals (base currency) — used only for `liab` (Credit + Loans) here;
   *  `assets` in the net-worth split bar is derived from `netWorth` instead, never re-summed
   *  from these groups (owned assets aren't a group). */
  totals: SidebarTotals
  selectedId: string | null
  netWorth: number
  sheet?: boolean
  /** Rendered as the floating hover peek over a collapsed rail: no resize handle, and the
   *  corner button pins the rail open instead of collapsing it. */
  peek?: boolean
  collapsed: boolean
  onToggleCollapse?: () => void
  onPointerDown?: PointerEventHandler<HTMLDivElement>
  onSelect: (id: string | null) => void
  onAdd: () => void
  onManagePayees: () => void
  /** The saved sort, grouping and order. Absent: accounts show as they come, with no sort menu. */
  arrangementState?: ArrangementState
}

// ── AccountRow ───────────────────────────────────────────────────────────────

interface AccountRowProps {
  a: Account
  sel: boolean
  onSelect: (id: string) => void
  /** Set when the bank sync keeps this account: the link icon becomes its sync mark. */
  mark?: SyncMark
  /** The group's band color: tints the account's chip glyph in the Lucius picker. */
  color?: string
  /** Names the institution on the row, when no institution row above it does. */
  showInstitution?: boolean
}

const MARK_CLASS: Record<SyncTone, string> = {
  ok: 'acct-row-linked',
  warn: 'acct-row-linked acct-sync-warn',
  bad: 'acct-row-linked acct-sync-bad',
}

function AccountRow({ a, sel, onSelect, mark, color, showInstitution }: AccountRowProps) {
  const t = useT()
  const isSec = a.role === 'securities'
  const neg = a.balance < 0
  const base = getBaseCurrency()
  // A securities account reads in BASE, because `accountValue` sums two base figures
  // (positions + settlement cash); a plain account reads in its own currency.
  const value = accountValue(a)
  // A Brokerage total account says where its total comes from (unless it's due a reconcile):
  // a linked one is kept by its connector, an unlinked one by the total the user enters.
  const due = needsReconciling(a)
  const valueLine = due ? null : sidebarLine(a)
  const heldAt =
    showInstitution && !a.name.toLowerCase().includes(a.institution.toLowerCase())
      ? a.institution
      : ''
  const lead = [a.lastFour && '•••' + a.lastFour, heldAt].filter(Boolean).join(' · ')
  const linked = [...new Set((a.externalIds ?? []).map((e) => e.providerLabel))].join(', ')
  // Green only while every link is live — a paused or removed connector syncs nothing.
  const linkLive = (a.externalIds ?? []).every((e) => e.status === 'connected')
  const balanceStr = isSec
    ? fBase(value, { cents: true })
    : `${fCur(a.balance, a.currency, { cents: true })} ${a.currency}`

  return (
    <EntityRow
      as="div"
      type="account"
      id={a.id}
      label={a.name}
      search={[a.name, a.institution, typeLabel(a.type)].filter(Boolean).join(' ')}
      color={color}
      item={a}
      toFields={(it) => ({
        name: it.name,
        kind: it.kind,
        type: typeLabel(it.type),
        balance: balanceStr,
        custodian: it.institution || null,
        currency: it.currency !== base ? it.currency : null,
      })}
      className={'acct-row acct-row--leaf' + (sel ? ' sel' : '')}
      onClick={() => onSelect(a.id)}
    >
      <span className="acct-row-id">
        <span className="acct-row-name">{a.name}</span>
        {/* No type: the group heading above already says it. */}
        {(lead || due || linked || valueLine) && (
          <span className="acct-row-sub">
            {lead}
            {mark ? (
              <span className={MARK_CLASS[mark.tone]} title={mark.text}>
                <Link2 size={11} aria-label={mark.text} />
              </span>
            ) : (
              linked && (
                <span
                  className={linkLive ? 'acct-row-linked' : 'acct-row-linked acct-row-linked--off'}
                  title={
                    linkLive
                      ? t('accounts.sidebar.linkedTo', { provider: linked })
                      : t('accounts.sidebar.linkedNotSyncing', { provider: linked })
                  }
                >
                  <Link2
                    size={11}
                    aria-label={t('accounts.sidebar.linkedTo', { provider: linked })}
                  />
                </span>
              )
            )}
            {lead && due && ' · '}
            {due && <span className="acct-due">{t('accounts.sidebar.needsReconciling')}</span>}
            {valueLine && (
              <span className={'acct-row-src' + (valueLine.warn ? ' acct-row-src--warn' : '')}>
                {lead ? ' · ' : ''}
                {valueLine.text}
              </span>
            )}
          </span>
        )}
      </span>
      <span className="acct-row-v">
        {isSec ? (
          <span className={'acct-row-bal hold mask' + (value < 0 ? ' neg' : '')}>
            <span className="marker">◈</span>
            {fBaseCompact(value)}
          </span>
        ) : (
          <span className={'acct-row-bal mask' + (neg ? ' neg' : '')}>
            {fCur(a.balance, a.currency, { cents: true })}
          </span>
        )}
        {/* "value", not "holdings": the figure is positions PLUS settlement cash. */}
        <span className="acct-row-cur">{isSec ? 'value' : a.currency}</span>
      </span>
    </EntityRow>
  )
}

// ── Sidebar ──────────────────────────────────────────────────────────────────

export function Sidebar({
  accounts,
  groups,
  totals,
  selectedId,
  netWorth,
  sheet = false,
  peek = false,
  collapsed,
  onToggleCollapse,
  onPointerDown,
  onSelect,
  onAdd,
  onManagePayees,
  arrangementState,
}: SidebarProps) {
  const tr = useT()
  const marks = useBankSyncMarks()
  const [openVenues, setOpenVenues] = useState<Record<string, boolean>>({})
  const [reordering, setReordering] = useState(false)
  const arrangement = arrangementState?.arrangement ?? DEFAULT_ARRANGEMENT

  // `assets` is deliberately DEFINED from `netWorth` (assets − debts = net worth, rearranged),
  // never independently summed from `totals` — that re-sum is exactly the account-groups-only
  // total the Accounts-tab balance card shows, and it silently excludes owned assets (Assets
  // tab), since an owned asset isn't an account and contributes to no group. Anchoring on the
  // authoritative net worth instead makes "Assets − Debts = Net worth" true by construction,
  // with no separate owned-assets fetch to keep in sync.
  const liab = Math.abs(totals.liabilities)
  const assets = netWorth + liab
  const denom = assets + liab || 1

  // Build a lookup of accounts per group key for venue grouping
  const groupMap: Record<string, Account[]> = {}
  for (const g of groups) groupMap[g.key] = g.accounts

  // "All accounts" is the sum of the rows beneath it — NOT net worth, which also counts owned
  // assets (Assets tab) that are never accounts.
  const accountsTotal = TYPE_ORDER.reduce(
    (s, g) => s + (groupMap[g] ?? []).reduce((t, a) => t + accountValue(a), 0),
    0,
  )
  const listed = TYPE_ORDER.flatMap((g) => groupMap[g] ?? [])
  const accountsCount = listed.length
  const dueCount = countNeedsReconciling(listed)
  const types = TYPE_ORDER.flatMap((key) => {
    const group = groups.find((g) => g.key === key)
    if (!group?.accounts.length) return []
    return [{ group, units: arrangeType(group.accounts, arrangement) }]
  })

  // Moving things only means something in the owner's own order, so Reorder switches to it, and
  // waits for the list to come back in that order before anything can be picked up.
  const startReorder = async () => {
    if (!arrangementState) return
    if (arrangement.sort !== 'order' && !(await arrangementState.save({ sort: 'order' }))) return
    setReordering(true)
  }

  return (
    <aside
      className={
        'acct-side' +
        (sheet ? ' is-sheet' : '') +
        (peek ? ' is-peek' : '') +
        (collapsed ? ' is-collapsed' : '')
      }
    >
      {!sheet && (
        <>
          {!peek && (
            <div
              className="acct-side-resize"
              onPointerDown={onPointerDown}
              title={tr('accounts.sidebar.dragToResize')}
            />
          )}
          <button
            className="acct-side-collapse"
            onClick={onToggleCollapse}
            title={peek ? tr('accounts.sidebar.keepOpen') : tr('accounts.sidebar.collapse')}
            aria-label={peek ? tr('accounts.sidebar.keepOpen') : tr('accounts.sidebar.collapse')}
          >
            <IconChevrons dir={peek ? 'right' : 'left'} />
          </button>
        </>
      )}

      <div className="acct-side-head">
        {/* net-worth header — also the singleton net_worth mention/drag target */}
        <EntityRow
          as="div"
          type="net_worth"
          id=""
          label={tr('accounts.sidebar.netWorth')}
          search="net worth assets liabilities"
          item={{ netWorth, assets, liab }}
          toFields={(it) => ({
            net_worth: fBase(it.netWorth, { cents: true }),
            assets: fBase(it.assets, { cents: true }),
            liabilities: fBase(it.liab, { cents: true }),
          })}
          className="acct-side-nw"
        >
          <div className="acct-side-nw-k">{tr('accounts.sidebar.netWorth')}</div>
          <div className={'acct-side-nw-v mask l' + (netWorth < 0 ? ' neg' : '')}>
            {fBase(netWorth, { cents: true })}
          </div>
          <div className="acct-side-nw-bar">
            <i style={{ width: (assets / denom) * 100 + '%', background: 'var(--good)' }} />
            <i style={{ width: (liab / denom) * 100 + '%', background: 'var(--bad)' }} />
          </div>
          <div className="acct-side-nw-legend">
            <span>
              <i style={{ background: 'var(--good)' }} />
              {tr('accounts.sidebar.assets')} <b className="mask">{fBaseCompact(assets)}</b>
            </span>
            <span>
              <i style={{ background: 'var(--bad)' }} />
              {tr('accounts.sidebar.debts')} <b className="mask">{fBaseCompact(liab)}</b>
            </span>
          </div>
        </EntityRow>
        {/* Beside the header's row, not in it: that row is something to drag and mention. */}
        {arrangementState?.ready && accountsCount > 1 && !reordering && (
          <AccountsSortMenu state={arrangementState} onReorder={() => void startReorder()} />
        )}
      </div>

      {/* scrollable account list — the Lucius "nav" screen-context region */}
      <div className="acct-side-scroll" data-ctx-region="nav" data-ctx-region-label="Accounts">
        {reordering && arrangementState ? (
          <>
            <div className="acct-sortbar">
              <span className="acct-sortbar-title">{tr('accounts.arrange.dragToReorder')}</span>
              <button
                type="button"
                className="acct-sortbar-done"
                onClick={() => setReordering(false)}
              >
                {tr('accounts.arrange.done')}
              </button>
            </div>
            <AccountsReorder
              types={types}
              onMove={(type, units) =>
                void arrangementState.save({
                  order: types.flatMap((x) => unitIds(x.group.key === type ? units : x.units)),
                })
              }
            />
          </>
        ) : (
          <>
            {/* "All accounts" row */}
            <div
              className={'acct-all' + (selectedId === null ? ' sel' : '')}
              onClick={() => onSelect(null)}
              title={tr('accounts.sidebar.allAccountsHint')}
            >
              <span className="acct-all-name">
                <span className="acct-all-id">
                  {tr('accounts.sidebar.allAccounts')}
                  <span className="acct-all-sub">
                    {tr('accounts.sidebar.accountCount', { count: accountsCount })}
                  </span>
                  {/* Its own line: beside the count it ellipsized in a default-width sidebar. */}
                  {dueCount > 0 && (
                    <span className="acct-all-sub acct-due">{needReconcilingLabel(dueCount)}</span>
                  )}
                </span>
              </span>
              <span className={'acct-all-v mask' + (accountsTotal < 0 ? ' neg' : '')}>
                {fBaseCompact(accountsTotal)}
              </span>
            </div>

            {types.map(({ group, units }) => {
              const total = group.accounts.reduce((s, a) => s + accountValue(a), 0)
              const row = (a: Account, showInstitution = false) => (
                <AccountRow
                  key={a.id}
                  a={a}
                  sel={selectedId === a.id}
                  onSelect={onSelect}
                  mark={marks.get(a.id)}
                  color={group.color}
                  showInstitution={showInstitution}
                />
              )
              return (
                <div className="acct-grp" key={group.key}>
                  <div className="acct-grp-h">
                    <span>{group.label}</span>
                    {/* i18n-ignore */}
                    <span className={'t mask' + (total < 0 ? ' neg' : '')}>
                      {fBaseCompact(total)}
                    </span>
                  </div>

                  {units.map((u) => {
                    if (u.kind === 'account')
                      return row(u.account, !arrangement.group_by_institution)
                    const p = u.name
                    const arr = u.accounts
                    const sub = arr.reduce((s, a) => s + accountValue(a), 0)
                    const venueDue = countNeedsReconciling(arr)
                    const open = !!openVenues[p]
                    return (
                      <div key={p}>
                        <div
                          className="acct-row acct-row--venue"
                          onClick={() => setOpenVenues((v) => ({ ...v, [p]: !v[p] }))}
                        >
                          <span className="acct-row-id">
                            <span className="acct-row-name">
                              <span className="acct-venue-nm">{p}</span>
                              <span className="acct-venue-sub">• {arr.length}</span>
                            </span>
                            {venueDue > 0 && (
                              <span className="acct-row-sub acct-due">
                                {needReconcilingLabel(venueDue)}
                              </span>
                            )}
                          </span>
                          <span className="acct-row-v">
                            <span className="acct-row-bal mask">
                              {fBaseCompact(sub)}
                              <span className={'acct-venue-caret' + (open ? ' open' : '')}>
                                <ChevronRight size="1em" aria-hidden="true" />
                              </span>
                            </span>
                          </span>
                        </div>
                        {open && <div className="acct-venue-kids">{arr.map((a) => row(a))}</div>}
                      </div>
                    )
                  })}
                </div>
              )
            })}

            {accounts.length === 0 && (
              <div className="acct-side-empty">{tr('accounts.sidebar.noAccounts')}</div>
            )}

            <button className="acct-add" onClick={onAdd}>
              <IconPlus /> {tr('accounts.sidebar.addAccount')}
            </button>
            <button className="acct-managepayees" onClick={onManagePayees}>
              {tr('accounts.sidebar.managePayees')}
            </button>
          </>
        )}
      </div>
    </aside>
  )
}
