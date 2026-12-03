import { Fragment, useState } from 'react'
import {
  Badge,
  Button,
  Cluster,
  ConfirmDialog,
  EmptyState,
  SummaryBar,
  TabSkeleton,
  ErrorState,
} from '../../ui'
import type { BadgeTone } from '../../ui'
import { Building2, Plus, ChevronRight } from '../../../ui/icons'
import { useMaskText } from '../../../utils/amountMask'
import { fNum, fCurrency, fDate } from '../../../utils/format'
import { MaskedText } from '../../ui/MaskedText'
import type { Grant, PendingReleaseItem, Tranche } from '../../../types/equity'
import type { ComputedRow } from '../../../types/portfolio'
import { useEquityView } from './useEquityView'
import type { GrantVM, TrancheVM, UpcomingVM, VestHistoryVM } from './useEquityView'
import { AddGrantModal } from '../equity/AddGrantModal'
import { EditGrantModal } from '../equity/EditGrantModal'
import { EntityRow } from '../../../lucius/EntityRow'
import { LuciusCta } from '../../intro/LuciusCta'
import { MarkReleasedModal } from '../equity/MarkReleasedModal'
import { MarkVestModal } from '../equity/MarkVestModal'
import { authFetch } from '../../../api/client'
import './equity.css'
import { useT } from '../../../i18n'
import { Trans } from '../../../i18n/Trans'

// ── Props ─────────────────────────────────────────────────────────────────────

interface Props {
  /** Live portfolio rows, for the "since grant" current-price join on unvested units.
   *  Optional so existing callers/tests that don't need it keep working unchanged. */
  rows?: ComputedRow[]
  onAskLucius?: (text: string) => void
}

const GRANTS_MESSAGE =
  'Help me add my equity grants. Ask which company and grant type (RSU, ESOW or LTIP); I can ' +
  'send a screenshot or statement of my grants instead of typing. Ask me one thing at a time.'

// ── Vest target (which grant + tranche to vest) ───────────────────────────────

interface VestTarget {
  grant: Grant
  tranche: Tranche
}

// ── EqDrawer: expanded tranche timeline inside the grants table ───────────────

interface DrawerProps {
  gvm: GrantVM
  rawGrant: Grant
  onMark: (target: VestTarget) => void
  onRefetch: () => void
}

function EqDrawer({ gvm, rawGrant, onMark, onRefetch }: DrawerProps) {
  const tr = useT()
  const maskText = useMaskText()
  const [deleteState, setDeleteState] = useState<'idle' | 'confirm'>('idle')
  const [editOpen, setEditOpen] = useState(false)
  // Undo is confirmed in a Modal, never inline: the timeline row's action column is
  // 84px wide and sits inside a horizontally-scrolled panel on a phone, so a second
  // inline button has nowhere to go.
  const [confirmUndo, setConfirmUndo] = useState<Tranche | null>(null)
  const [undoingId, setUndoingId] = useState<string | null>(null)
  const [undoErrors, setUndoErrors] = useState<Record<string, string>>({})
  const nextT = gvm.tranches.find((t) => !t.vested)

  async function handleDelete() {
    try {
      const res = await authFetch(`/api/equity/grants/${gvm.id}/cancel`, { method: 'POST' })
      if (res.ok) onRefetch()
    } catch {
      /* best-effort */
    } finally {
      setDeleteState('idle')
    }
  }

  function requestUndo(trancheId: string) {
    const raw = rawGrant.tranches.find((rt) => rt.id === trancheId)
    if (raw?.vest_event_id) setConfirmUndo(raw)
  }

  async function handleUndoConfirmed(tranche: Tranche) {
    setConfirmUndo(null)
    setUndoingId(tranche.id)
    setUndoErrors((prev) => ({ ...prev, [tranche.id]: '' }))
    try {
      const res = await authFetch(`/api/equity/vest-events/${tranche.vest_event_id}/undo`, {
        method: 'POST',
      })
      if (res.ok) {
        onRefetch()
        return
      }
      const detail = await res.json().catch(() => ({}))
      const msg =
        (detail as { detail?: string }).detail ||
        (res.status === 409
          ? tr('investments.equityTab.undoSold')
          : tr('investments.equityTab.errorStatus', { status: res.status }))
      setUndoErrors((prev) => ({ ...prev, [tranche.id]: msg }))
    } catch {
      setUndoErrors((prev) => ({ ...prev, [tranche.id]: tr('investments.equityTab.undoFailed') }))
    } finally {
      setUndoingId(null)
    }
  }

  return (
    <>
      <div className="eq-dr-top">
        <div className="eq-dr-prog">
          <div className="eq-dr-prog-head">
            <span className="eq-dr-prog-pct">
              <Trans
                k="investments.equityTab.pctVested"
                values={{ pct: <span className="money">{gvm.pct}%</span> }}
              />
            </span>
            <span className="eq-dr-prog-sub">
              <Trans
                k="investments.equityTab.vestedOfTotal"
                values={{
                  vested: <span className="money">{fNum(gvm.vested)}</span>,
                  total: <span className="money">{fNum(gvm.total)}</span>,
                }}
              />
            </span>
          </div>
          <div className="eq-dr-bar">
            {gvm.tranches.map((t) => (
              <span
                key={t.id}
                className="eq-dr-seg"
                style={{
                  flex: t.units,
                  background: t.vested
                    ? 'var(--good)'
                    : nextT && t.id === nextT.id
                      ? 'color-mix(in srgb, var(--accent) 55%, var(--surface2))'
                      : 'var(--surface2)',
                }}
                title={maskText(
                  tr('investments.equityTab.segTitle', {
                    date: fDate(t.date, 'short', 'always'),
                    units: fNum(t.units),
                  }),
                )}
              />
            ))}
          </div>
          {gvm.sinceGrantLine && (
            <div className="eq-dr-since">
              <MaskedText>{gvm.sinceGrantLine}</MaskedText>
            </div>
          )}
        </div>
        <div className="eq-dr-meta">
          <div className="eq-dr-meta-k">{tr('investments.equityTab.nextVest')}</div>
          <div className="eq-dr-meta-v">
            {nextT ? fDate(nextT.date, 'short', 'always') : tr('investments.equityTab.fullyVested')}
          </div>
          {nextT && (
            <div className="eq-dr-meta-sub">
              <Trans
                k="investments.equityTab.subUnits"
                values={{
                  sub: nextT.sub,
                  units: <span className="money">{fNum(nextT.units)}</span>,
                }}
              />
            </div>
          )}
        </div>
      </div>

      <div className="eq-tl">
        {gvm.tranches.map((t) => (
          <TlRow
            key={t.id}
            t={t}
            rawGrant={rawGrant}
            onMark={onMark}
            onUndo={requestUndo}
            undoing={undoingId === t.id}
            undoError={undoErrors[t.id]}
          />
        ))}
      </div>

      <div className="eq-drawer-actions">
        {deleteState === 'idle' ? (
          <>
            <button className="eq-link" onClick={() => setEditOpen(true)}>
              {tr('investments.equityTab.editGrant')}
            </button>
            <button className="eq-link eq-link--danger" onClick={() => setDeleteState('confirm')}>
              {tr('investments.equityTab.deleteGrant')}
            </button>
          </>
        ) : (
          <>
            <Button variant="danger" size="sm" onClick={handleDelete}>
              {tr('investments.equityTab.confirmDelete')}
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setDeleteState('idle')}>
              {tr('investments.equityTab.cancel')}
            </Button>
          </>
        )}
      </div>

      {editOpen && (
        <EditGrantModal
          grant={rawGrant}
          onClose={() => setEditOpen(false)}
          onDone={() => {
            setEditOpen(false)
            onRefetch()
          }}
        />
      )}

      <ConfirmDialog
        data={
          confirmUndo
            ? {
                title: tr('investments.equityTab.undoTitle'),
                body: tr('investments.equityTab.undoBody', {
                  units: fNum(confirmUndo.units),
                  date: fDate(confirmUndo.vest_date, 'short', 'always'),
                }),
                confirmLabel: tr('investments.equityTab.undoVest'),
                danger: true,
              }
            : null
        }
        onConfirm={() => confirmUndo && handleUndoConfirmed(confirmUndo)}
        onCancel={() => setConfirmUndo(null)}
      />
    </>
  )
}

// ── TlRow: one row in the vesting timeline ────────────────────────────────────

interface TlRowProps {
  t: TrancheVM
  rawGrant: Grant
  onMark: (target: VestTarget) => void
  onUndo: (trancheId: string) => void
  undoing: boolean
  undoError?: string
}

function TlRow({ t, rawGrant, onMark, onUndo, undoing, undoError }: TlRowProps) {
  const tr = useT()
  function handleMark() {
    const rawTranche = rawGrant.tranches.find((rt) => rt.id === t.id)
    if (rawTranche) onMark({ grant: rawGrant, tranche: rawTranche })
  }

  return (
    <div className={`eq-tl-row ${t.cls}`}>
      <div className="eq-tl-node">
        <span className="eq-tl-dot" />
      </div>
      <div>
        <div className="eq-tl-date">{fDate(t.date, 'short', 'always')}</div>
        <div className="eq-tl-sub">
          <Trans
            k="investments.equityTab.unitsSub"
            values={{ units: <span className="money">{fNum(t.units)}</span>, sub: t.sub }}
          />
        </div>
        {undoError && <div className="eq-tl-err">{undoError}</div>}
      </div>
      <Badge tone={t.badgeTone as BadgeTone}>{t.badgeLabel}</Badge>
      <div className="eq-tl-act">
        {t.vested ? (
          <button className="eq-link" onClick={() => onUndo(t.id)} disabled={undoing}>
            {undoing ? tr('investments.equityTab.undoing') : tr('investments.equityTab.undo')}
          </button>
        ) : (
          <button className="eq-link" onClick={handleMark}>
            {tr('investments.equityTab.markVested')}
          </button>
        )}
      </div>
    </div>
  )
}

// ── UpcomingVestsList: eq-up panel ────────────────────────────────────────────

interface UpcomingProps {
  upcoming: UpcomingVM[]
  rawGrants: Grant[]
  onMark: (target: VestTarget) => void
}

const MAX_UPCOMING = 6

function UpcomingVestsList({ upcoming, rawGrants, onMark }: UpcomingProps) {
  const tr = useT()
  if (upcoming.length === 0) {
    return <div className="mk-empty-filter">{tr('investments.equityTab.noUpcoming')}</div>
  }

  return (
    <div className="eq-up">
      {upcoming.slice(0, MAX_UPCOMING).map((u) => (
        <div className="eq-up-row" key={`${u.grantId}-${u.trancheId}`}>
          <div className="eq-up-l">
            {u.overdue && <Badge tone="neg">{tr('investments.equityTab.overdue')}</Badge>}
            <span className="eq-up-date">{fDate(u.date, 'short', 'always')}</span>
            <span className="eq-up-meta">
              <Trans
                k="investments.equityTab.symbolUnits"
                values={{ symbol: u.symbol, units: <span className="money">{fNum(u.units)}</span> }}
              />
            </span>
          </div>
          <button
            className="eq-link"
            onClick={() => {
              const grant = rawGrants.find((g) => g.id === u.grantId)
              const tranche = grant?.tranches.find((t) => t.id === u.trancheId)
              if (grant && tranche) onMark({ grant, tranche })
            }}
          >
            {tr('investments.equityTab.markVested')}
          </button>
        </div>
      ))}
      {upcoming.length > MAX_UPCOMING && (
        <div className="mk-field-help" style={{ marginTop: 10 }}>
          {tr('investments.equityTab.moreUpcoming', { count: upcoming.length - MAX_UPCOMING })}
        </div>
      )}
    </div>
  )
}

// ── Vest history: persisted vest events, including release state ─────────────

const MAX_HISTORY = 8

function VestHistoryPanel({
  rows,
  onRelease,
}: {
  rows: VestHistoryVM[]
  onRelease: (item: PendingReleaseItem) => void
}) {
  const tr = useT()
  const [showAll, setShowAll] = useState(false)
  const shown = showAll ? rows : rows.slice(0, MAX_HISTORY)

  return (
    <div className="mk-panel">
      <div className="mk-panel-head">
        <span className="mk-panel-title">{tr('investments.equityTab.vestHistory')}</span>
        <span className="mk-panel-spacer" />
        <span className="mk-panel-sub">
          {tr('investments.equityTab.recorded', { count: rows.length })}
        </span>
      </div>
      <div className="mk-panel-body">
        {rows.length === 0 ? (
          <EmptyState
            title={tr('investments.equityTab.noHistoryTitle')}
            body={tr('investments.equityTab.noHistoryBody')}
          />
        ) : (
          <>
            <div className="inv-event-table inv-event-table--vest">
              <div className="inv-event-head" aria-hidden="true">
                <span>{tr('investments.equityTab.col.dateVested')}</span>
                <span>{tr('investments.equityTab.col.symbol')}</span>
                <span>{tr('investments.equityTab.col.units')}</span>
                <span>{tr('investments.equityTab.col.priceAtVest')}</span>
                <span>{tr('investments.equityTab.col.status')}</span>
              </div>
              {/* EntityRow renders the host <div> itself and stamps data-entity-id + draggable
                  + data-ctx-*, making a recorded vest @-mentionable, right-clickable
                  ("Ask Lucius about this") and draggable into the dock. `vest` is a registered
                  mention type (descriptors/equity_lots.py, order=22) keyed on the vest EVENT id
                  — the upcoming-tranche rows have no event id yet, so they stay unwired. */}
              {shown.map((row) => (
                <EntityRow
                  as="div"
                  className="inv-event-row"
                  key={row.vestEventId}
                  type="vest"
                  id={row.vestEventId}
                  label={row.symbol}
                  item={row}
                  toFields={(it) => ({
                    symbol: it.symbol,
                    date: it.date,
                    units: it.units,
                  })}
                  search={`${row.symbol} vest ${row.date}`}
                  sublabel={tr('investments.equityTab.unitsDate', {
                    units: fNum(row.units),
                    date: fDate(row.date, 'short', 'always'),
                  })}
                >
                  <time className="inv-event-date" dateTime={row.date}>
                    {fDate(row.date, 'short', 'always')}
                  </time>
                  <span className="inv-event-holding">
                    <strong>{row.symbol}</strong>
                    <span className="inv-event-mobile-meta">
                      {' '}
                      <Trans
                        k="investments.equityTab.bulletUnits"
                        values={{ units: <span className="money">{fNum(row.units)}</span> }}
                      />
                      {row.fmvPerUnit != null && row.fmvCurrency && (
                        <>
                          {' • '}
                          <span className="money">
                            {fCurrency(row.fmvPerUnit, row.fmvCurrency)}
                          </span>
                        </>
                      )}
                    </span>
                  </span>
                  <span className="inv-event-units money">{fNum(row.units)}</span>
                  <span className="inv-event-price money">
                    {row.fmvPerUnit != null && row.fmvCurrency
                      ? fCurrency(row.fmvPerUnit, row.fmvCurrency)
                      : '—'}
                  </span>
                  <span className="inv-event-status">
                    <span
                      className="inv-event-badges"
                      title={
                        row.releaseStatus === 'released' && row.releasedOn
                          ? tr('investments.equityTab.releasedOn', {
                              date: fDate(row.releasedOn, 'short', 'always'),
                            })
                          : row.releaseStatus === 'not_released'
                            ? tr('investments.equityTab.releaseNotRecorded')
                            : row.expectedReleaseDate
                              ? tr('investments.equityTab.expectedOn', {
                                  date: fDate(row.expectedReleaseDate, 'short', 'always'),
                                })
                              : tr('investments.equityTab.releaseDateNotSet')
                      }
                    >
                      <Badge tone={row.releaseStatus === 'released' ? 'pos' : 'warn'}>
                        {row.releaseStatus === 'released'
                          ? tr('investments.equityTab.released')
                          : row.releaseStatus === 'awaiting_release'
                            ? tr('investments.equityTab.awaitingRelease')
                            : tr('investments.equityTab.notReleased')}
                      </Badge>
                      {row.releaseStatus === 'awaiting_release' && row.overdue && (
                        <Badge tone="neg">{tr('investments.equityTab.overdue')}</Badge>
                      )}
                    </span>
                    <span className="inv-event-action">
                      {row.releaseItem && (
                        <Button
                          variant="ghost"
                          size="dense"
                          onClick={() => onRelease(row.releaseItem!)}
                        >
                          {tr('investments.equityTab.markReleased')}
                        </Button>
                      )}
                    </span>
                  </span>
                </EntityRow>
              ))}
            </div>
            {rows.length > MAX_HISTORY && (
              <Button
                variant="ghost"
                size="sm"
                className="inv-event-toggle"
                onClick={() => setShowAll((value) => !value)}
              >
                {showAll
                  ? tr('investments.equityTab.showTop8')
                  : tr('investments.equityTab.showAllVests', { count: rows.length })}
              </Button>
            )}
          </>
        )}
      </div>
    </div>
  )
}

// ── Empty state (no grants yet) ───────────────────────────────────────────────

function EquityEmpty({
  onAdd,
  onAskLucius,
}: {
  onAdd: () => void
  onAskLucius?: (text: string) => void
}) {
  const tr = useT()
  return (
    <EmptyState
      fill
      icon={<Building2 size={28} strokeWidth={1.5} aria-hidden="true" />}
      title={tr('investments.equityTab.emptyTitle')}
      body={tr('investments.equityTab.emptyBody')}
      action={
        <Cluster gap="--space-3" justify="center">
          <Button variant="primary" size="sm" onClick={onAdd}>
            {tr('investments.equityTab.addGrant')}
          </Button>
          <LuciusCta
            label={tr('investments.equityTab.addWithLucius')}
            message={GRANTS_MESSAGE}
            onAskLucius={onAskLucius}
          />
        </Cluster>
      }
    />
  )
}

// ── EquityTab root ────────────────────────────────────────────────────────────

export function EquityTab({ rows = [], onAskLucius }: Props) {
  const tr = useT()
  const vm = useEquityView(rows)
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [vestTarget, setVestTarget] = useState<VestTarget | null>(null)
  const [releaseTarget, setReleaseTarget] = useState<PendingReleaseItem | null>(null)
  const [addOpen, setAddOpen] = useState(false)

  function toggleExpanded(id: string) {
    setExpandedId((prev) => (prev === id ? null : id))
  }

  const isLoading = vm.loading
  const hasError = vm.error
  const isEmpty =
    !isLoading &&
    !hasError &&
    vm.grants.length === 0 &&
    vm.vestHistory.length === 0 &&
    vm.upcoming.length === 0

  return (
    <div className="mk-subt">
      {!isEmpty && <SummaryBar cards={vm.summaryCards} />}

      {/* Grants panel */}
      <div className="mk-panel">
        <div className="mk-panel-head">
          <span className="mk-panel-title">{tr('investments.equityTab.grants')}</span>
          <span className="mk-panel-spacer" />
          {!isEmpty && (
            <Button
              variant="primary"
              size="sm"
              iconLeft={<Plus size={14} aria-hidden="true" />}
              onClick={() => setAddOpen(true)}
            >
              {tr('investments.equityTab.addGrant')}
            </Button>
          )}
        </div>
        <div className="mk-panel-body" style={{ overflowX: 'auto' }}>
          {isLoading && (
            <TabSkeleton
              variant="equity"
              label={tr('investments.equityTab.loadingGrants')}
              header={false}
            />
          )}

          {hasError && (
            <ErrorState message={tr('investments.equityTab.loadFailed')} onRetry={vm.refetch} />
          )}

          {isEmpty && <EquityEmpty onAdd={() => setAddOpen(true)} onAskLucius={onAskLucius} />}

          {!isLoading && !hasError && vm.grants.length > 0 && (
            <table className="eq-table">
              <thead>
                <tr>
                  <th className="l">{tr('investments.equityTab.col.symbol')}</th>
                  <th className="l">{tr('investments.equityTab.col.granted')}</th>
                  <th>{tr('investments.equityTab.col.grantPrice')}</th>
                  <th>{tr('investments.equityTab.col.total')}</th>
                  <th>{tr('investments.equityTab.col.vested')}</th>
                  <th>{tr('investments.equityTab.col.unvested')}</th>
                  <th className="l">{tr('investments.equityTab.nextVest')}</th>
                  <th className="l">{tr('investments.equityTab.col.status')}</th>
                  <th aria-label={tr('investments.equityTab.col.expand')} />
                </tr>
              </thead>
              <tbody>
                {vm.grants.map((g) => {
                  const open = expandedId === g.id
                  const rawGrant = vm.rawGrants.find((r) => r.id === g.id)!
                  return (
                    <Fragment key={g.id}>
                      <EntityRow
                        as="tr"
                        type="grant"
                        id={g.id}
                        label={g.symbol}
                        search={[g.symbol, rawGrant.type, rawGrant.note].filter(Boolean).join(' ')}
                        item={rawGrant}
                        toFields={(it) => ({
                          symbol: it.symbol || null,
                          type: it.type || null,
                          grant_date: it.grant_date || null,
                          total_units: it.total_units,
                          currency: it.currency || null,
                          tax_event: it.tax_event || null,
                          status: it.status || null,
                          note: it.note || null,
                          created_at: it.created_at || null,
                        })}
                        className="eq-row--click"
                        onClick={() => toggleExpanded(g.id)}
                        aria-expanded={open}
                      >
                        <td className="l">
                          <strong>{g.symbol}</strong>
                        </td>
                        <td className="l not-money">{fDate(g.grantDate, 'short', 'always')}</td>
                        <td>{g.grantPrice != null ? fCurrency(g.grantPrice, g.currency) : '—'}</td>
                        <td>{fNum(g.total)}</td>
                        <td>{fNum(g.vested)}</td>
                        <td>{fNum(g.unvested)}</td>
                        <td className="l not-money">
                          {g.nextVest ? (
                            <span style={{ display: 'inline-flex', gap: 8, alignItems: 'center' }}>
                              {fDate(g.nextVest, 'short', 'always')}
                              {g.hasOverdue && (
                                <Badge tone="neg">{tr('investments.equityTab.overdue')}</Badge>
                              )}
                            </span>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="l not-money">
                          <Badge tone={g.badgeTone as BadgeTone}>{g.badgeLabel}</Badge>
                        </td>
                        <td className="not-money">
                          <span className={`eq-caret${open ? ' open' : ''}`} aria-hidden="true">
                            <ChevronRight size={14} />
                          </span>
                        </td>
                      </EntityRow>
                      {open && (
                        <tr className="eq-drawer-row">
                          <td className="eq-drawer-cell" colSpan={9}>
                            <div className="eq-drawer">
                              <EqDrawer
                                gvm={g}
                                rawGrant={rawGrant}
                                onMark={setVestTarget}
                                onRefetch={vm.refetch}
                              />
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  )
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Upcoming vests panel */}
      {!isLoading && !hasError && !isEmpty && (
        <div className="mk-panel">
          <div className="mk-panel-head">
            <span className="mk-panel-title">{tr('investments.equityTab.upcomingVests')}</span>
          </div>
          <div className="mk-panel-body">
            <UpcomingVestsList
              upcoming={vm.upcoming}
              rawGrants={vm.rawGrants}
              onMark={setVestTarget}
            />
          </div>
        </div>
      )}

      {!isLoading && !hasError && !isEmpty && (
        <VestHistoryPanel rows={vm.vestHistory} onRelease={setReleaseTarget} />
      )}

      {/* Modals */}
      {addOpen && (
        <AddGrantModal
          onClose={() => setAddOpen(false)}
          onDone={() => {
            setAddOpen(false)
            vm.refetch()
          }}
        />
      )}

      {vestTarget && (
        <MarkVestModal
          grant={vestTarget.grant}
          tranche={vestTarget.tranche}
          onClose={() => setVestTarget(null)}
          onDone={() => {
            setVestTarget(null)
            vm.refetch()
          }}
        />
      )}

      {releaseTarget && (
        <MarkReleasedModal
          item={releaseTarget}
          onClose={() => setReleaseTarget(null)}
          onDone={() => {
            setReleaseTarget(null)
            vm.refetch()
          }}
        />
      )}
    </div>
  )
}
