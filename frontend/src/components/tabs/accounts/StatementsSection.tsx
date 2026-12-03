// StatementsSection — the account's imported-statement history (RFC statement-import-unified D8).
// Collapsed by default; expanding fetches GET /api/accounts/{id}/statements. Each row: file,
// period, amount due, the reconcile badge, and a download link to the original bytes.
import { useCallback, useEffect, useState } from 'react'
import { useDataVersion } from '../../../hooks/useDataVersion'
import { useQueryCache } from '../../../state/queryCache'
import { ZoomImage } from '../../ui/ZoomImage'
import { DocumentReader } from '../../vault/DocumentReader'
import { useIsMobile } from '../../../hooks/useIsMobile'
import { authFetch } from '../../../api/client'
import { fetchVaultItem, type VaultItem } from '../../../api/vault'
import { DocumentPreview } from '../../vault/DocumentPreview'
import { Modal } from '../../ui/Modal'
import { ConfirmModal } from './ConfirmModal'
import { Button } from '../../ui/Button'
import { LuciusCta } from '../../intro/LuciusCta'
import {
  ActionMenu,
  Badge,
  Cluster,
  EmptyState,
  ErrorState,
  Loading,
  MaskedText,
  Money,
  Stack,
} from '../../ui'
import { fDate, fDateTime } from '../../../utils/format'
import { Download, FileText, ChevronDown, ChevronRight, Trash2 } from '../../../ui/icons'
import { fCur } from './data'
import { formatElapsed, progressPhaseLabel } from './importHelpers'
import { useDocumentVisible, useStatementParseStatus } from '../../../hooks/useImportProgress'
import { t, useT } from '../../../i18n'
import { Trans } from '../../../i18n/Trans'

interface StatementRow {
  id: string
  filename?: string
  created_at?: string
  period_start?: string | null
  period_end?: string | null
  statement_date?: string | null
  payment_due_date?: string | null
  amount_due?: number | null
  minimum_payment?: number | null
  closing_balance?: number | null
  currency?: string | null
  reconcile?: { status: string; delta?: number } | null
  batch_ids?: string[]
  /** Committed at least once — a batch id, or `filed_at` for a filing that wrote nothing. */
  filed?: boolean
  account_ids?: string[]
  llm_cost_usd?: number | null
  /** B20 async lifecycle: parsing | ready | failed | interrupted | null/undefined
   *  (legacy/pre-B20 — reads as an ordinary committed row). */
  parse_status?: string | null
  parse_error?: string | null
  /** Rows the file holds — every state, so a statement waiting for review says its size. */
  rows_read?: number | null
  /** When the first booking from it happened; null until something was booked. */
  imported_at?: string | null
  /** Transactions it added that are still in the ledger / existing entries it linked to. */
  added?: number | null
  linked?: number | null
}

// The facts every row shows, in the same order whatever its state (owner, 2026-10-25: a
// statement waiting for review showed no date, period or size). Each returns null when the
// statement has nothing to say for it.
function periodFact(s: StatementRow): string | null {
  if (s.period_start) {
    return `${fDate(s.period_start)} → ${s.period_end ? fDate(s.period_end, 'short', 'always') : '…'}`
  }
  return s.statement_date
    ? t('accounts.statements.statementOn', { date: fDate(s.statement_date) })
    : null
}
function rowsFact(s: StatementRow): string | null {
  if (!s.rows_read) return null
  const rows = t('accounts.statements.rows', { count: s.rows_read })
  if (s.added == null) return rows
  return s.linked
    ? t('accounts.statements.rowsNewLinked', { rows, added: s.added, linked: s.linked })
    : t('accounts.statements.rowsNew', { rows, added: s.added })
}
function uploadedFact(s: StatementRow, withTime = false): string | null {
  if (!s.created_at) return null
  return t('accounts.statements.uploaded', {
    date: withTime ? fDateTime(s.created_at) : fDate(s.created_at),
  })
}
function aiCostFact(s: StatementRow): string | null {
  if (typeof s.llm_cost_usd !== 'number') return null
  return s.llm_cost_usd > 0
    ? t('accounts.statements.aiCost', { cost: Math.max(s.llm_cost_usd, 0.01).toFixed(2) })
    : t('accounts.statements.noAiCost')
}
function Facts({ facts }: { facts: (string | null)[] }) {
  return (
    <>
      {facts.filter(Boolean).map((f) => (
        <span key={f} className="imp-metafact">
          {f}
        </span>
      ))}
    </>
  )
}
/** The balance check in words, or nothing when the file printed no balances to check. */
function BalanceBadge({ s }: { s: StatementRow }) {
  const tr = useT()
  const r = s.reconcile
  if (!r) return null
  const hint = tr('accounts.statements.balanceHint')
  if (r.status === 'ok')
    return (
      <span title={hint}>
        <Badge tone="pos">{tr('accounts.statements.balanceMatches')}</Badge>
      </span>
    )
  if (r.status === 'off')
    return (
      <span title={hint}>
        <Badge tone="warn">
          {typeof r.delta === 'number' ? (
            <Trans
              k="accounts.statements.balanceOffBy"
              values={{
                amount: (
                  <span className="money">
                    {fCur(Math.abs(r.delta), s.currency || 'SGD', { cents: true })}
                  </span>
                ),
              }}
            />
          ) : (
            tr('accounts.statements.balanceOff')
          )}
        </Badge>
      </span>
    )
  if (r.status === 'ok_if_flipped')
    return (
      <span title={hint}>
        <Badge tone="warn">{tr('accounts.statements.balanceFlipped')}</Badge>
      </span>
    )
  return null
}

/** A row still mid-lifecycle (not yet a plain, committed statement) — these sort ABOVE
 *  ordinary rows and get their own action instead of Download/Delete. `ready` only counts
 *  while nothing has been booked from it yet (`batch_ids` empty) — a `ready` statement that
 *  was already committed is just a normal row that happens to carry a status stamp. */
function isLifecycleRow(s: StatementRow): boolean {
  if (
    s.parse_status === 'parsing' ||
    s.parse_status === 'failed' ||
    s.parse_status === 'interrupted'
  ) {
    return true
  }
  return s.parse_status === 'ready' && !(s.filed || (s.batch_ids && s.batch_ids.length > 0))
}

interface DiffRow {
  id: string
  date?: string
  note?: string
  amount?: number | null
  currency?: string | null
  kind?: string
  source?: string
}

const _TEXT_EXTS = ['csv', 'txt', 'qif', 'ofx', 'sta', 'mt940', 'xml', 'json', 'camt']
const _TEXT_RENDER_CAP = 300_000 // chars — a statement export is small; anything bigger downloads

/** The fetch-then-render state machine shared by every in-app blob viewer (statements,
 *  receipts): PDFs and images render via a force-typed blob URL (never served inline from
 *  the app origin as a scriptable document — the Blob's type is set by US, not trusted from
 *  the response's own Content-Type); text formats preview as text; everything else offers
 *  the download. `isImage` is caller-supplied (a receipt knows its media_type; a statement
 *  never is one, so always passes false) rather than re-derived from `ext`, since a photo's
 *  extension is a much weaker signal than the stored media_type. */
export type FileViewerState =
  | { kind: 'loading' }
  | { kind: 'pdf'; url: string }
  | { kind: 'image'; url: string }
  | { kind: 'text'; text: string }
  | { kind: 'other' }
  | { kind: 'error' }

export function useFileViewerState(
  fileUrl: string,
  ext: string,
  isImage: boolean,
): FileViewerState {
  const [state, setState] = useState<FileViewerState>({ kind: 'loading' })
  useEffect(() => {
    let alive = true
    let url = ''
    setState({ kind: 'loading' })
    authFetch(fileUrl)
      .then(async (r) => {
        if (!r.ok) throw new Error(await r.text())
        if (ext === 'pdf') {
          const blob = new Blob([await r.arrayBuffer()], { type: 'application/pdf' })
          url = URL.createObjectURL(blob)
          if (alive) setState({ kind: 'pdf', url })
        } else if (isImage) {
          // Pinned to a fixed-safe type, never the response's own Content-Type header — the
          // server already refuses to serve a non-allowlisted media_type as anything but
          // application/octet-stream (backend/api/receipts.py), but an <img> consumer of this
          // blob URL should never be one line away from trusting a caller-declared type either.
          const blob = new Blob([await r.arrayBuffer()], { type: 'image/png' })
          url = URL.createObjectURL(blob)
          if (alive) setState({ kind: 'image', url })
        } else if (_TEXT_EXTS.includes(ext)) {
          const text = await r.text()
          if (alive)
            setState(text.length <= _TEXT_RENDER_CAP ? { kind: 'text', text } : { kind: 'other' })
        } else if (alive) setState({ kind: 'other' })
      })
      .catch(() => {
        if (alive) setState({ kind: 'error' })
      })
    return () => {
      alive = false
      if (url) URL.revokeObjectURL(url)
    }
  }, [fileUrl, ext, isImage])
  return state
}

/** Renders one of `FileViewerState`'s branches — the body every in-app blob viewer (this
 *  file's StatementViewer, accounts/ReceiptViewer) shares so the states never fork into
 *  divergent copies. `errorMessage` overrides the default download-fallback hint for a
 *  viewer whose copy differs (none currently do — both use the same line). */
export function FileViewerBody({
  state,
  filename,
  errorMessage,
  pageItemId,
}: {
  state: FileViewerState
  filename?: string
  errorMessage?: string
  /** The file's Documents id (`statement-…`/`receipt-…`). On a phone a PDF is then shown as
   *  server-drawn pages, stacked and zoomable (components/vault/DocumentReader) — the phone's
   *  own PDF view kept the page at its full width, so it scrolled sideways (owner report), and
   *  the app has the browser's pinch-zoom off, so the pages zoom themselves ("can't zoom in"). */
  pageItemId?: string
}) {
  const tr = useT()
  const isMobile = useIsMobile()
  if (state.kind === 'loading')
    return <div className="acct-stmtview-hint">{tr('accounts.statements.loading')}</div>
  if (state.kind === 'error')
    return (
      <div className="acct-stmtview-hint">
        {errorMessage || tr('accounts.statements.fileLoadFailed')}
      </div>
    )
  if (state.kind === 'other')
    return <div className="acct-stmtview-hint">{tr('accounts.statements.noPreview')}</div>
  if (state.kind === 'pdf' && isMobile && pageItemId)
    return <DocumentReader itemId={pageItemId} title={filename || tr('accounts.statements.file')} />
  if (state.kind === 'pdf')
    return (
      <iframe
        className="acct-stmtview-frame"
        src={state.url}
        title={filename || tr('accounts.statements.file')}
      />
    )
  if (state.kind === 'image')
    return (
      <div className="acct-receiptview-zoom">
        <ZoomImage
          className="acct-receiptview-img"
          src={state.url}
          alt={filename || tr('accounts.statements.receipt')}
        />
      </div>
    )
  return <pre className="acct-stmtview-text">{state.text}</pre>
}

/** The statement's own file, through the ONE previewer the Documents tab uses — PDF pages, a
 *  CSV/Excel spreadsheet grid, images, text (owner, 2026-10-26: "even the statement viewer is
 *  not supporting full files like we have in that documents tab"). */
function StatementFile({ statementId }: { statementId: string }) {
  const tr = useT()
  const [loaded, setLoaded] = useState<{ id: string; item: VaultItem | null } | null>(null)
  useEffect(() => {
    let alive = true
    fetchVaultItem(`statement-${statementId}`).then(
      (item) => alive && setLoaded({ id: statementId, item }),
      () => alive && setLoaded({ id: statementId, item: null }),
    )
    return () => {
      alive = false
    }
  }, [statementId])
  if (loaded?.id !== statementId)
    return <div className="acct-stmtview-hint">{tr('accounts.statements.loading')}</div>
  if (!loaded.item)
    return <div className="acct-stmtview-hint">{tr('accounts.statements.fileLoadFailed')}</div>
  return <DocumentPreview item={loaded.item} />
}

/** In-app statement viewer: the file (see StatementFile), its facts and the ledger check.
 *  Callers may pass just {id} (the due banner) — the viewer hydrates its own facts. */
export function StatementViewer({
  stmt: stmtProp,
  onClose,
}: {
  stmt: StatementRow
  onClose: () => void
}) {
  const tr = useT()
  const [hydrated, setHydrated] = useState<StatementRow | null>(null)
  const stmt = hydrated ?? stmtProp
  useEffect(() => {
    if (stmtProp.filename) return // caller already has the row
    let alive = true
    authFetch(`/api/statements/${stmtProp.id}`)
      .then(async (r) => (r.ok ? r.json() : null))
      .then((body) => {
        if (alive && body) setHydrated({ ...stmtProp, ...body })
      })
      .catch(() => {
        /* facts are a nicety — the file fetch below carries the modal */
      })
    return () => {
      alive = false
    }
  }, [stmtProp])

  const facts = [
    stmt.period_start
      ? `${fDate(stmt.period_start, 'short', 'always')} → ${stmt.period_end ? fDate(stmt.period_end, 'short', 'always') : '…'}`
      : null,
    stmt.statement_date
      ? tr('accounts.statements.issued', { date: fDate(stmt.statement_date, 'short', 'always') })
      : null,
    stmt.amount_due != null
      ? tr('accounts.statements.dueAmount', {
          date: stmt.payment_due_date ? fDate(stmt.payment_due_date, 'short', 'always') : '—',
          amount: fCur(stmt.amount_due, stmt.currency || 'SGD', { cents: true }),
        })
      : null,
    stmt.minimum_payment != null && stmt.minimum_payment > 0
      ? tr('accounts.statements.minimum', {
          amount: fCur(stmt.minimum_payment, stmt.currency || 'SGD', { cents: true }),
        })
      : null,
  ]
    .filter(Boolean)
    .join('  •  ')

  // Ledger check (owner ask): ledger transactions in this statement's window that the
  // statement does NOT contain — slipped duplicates to remove, or things to look into.
  const [diff, setDiff] = useState<DiffRow[] | null>(null)
  const [diffOpen, setDiffOpen] = useState(false)
  const loadDiff = useCallback(() => {
    authFetch(`/api/statements/${stmt.id}/ledger-diff`)
      .then(async (r) => (r.ok ? r.json() : null))
      .then((body) => {
        if (body?.status === 'ok') setDiff(body.rows || [])
      })
      .catch(() => {
        /* advisory panel — the viewer works without it */
      })
  }, [stmt.id])
  useEffect(() => {
    loadDiff()
  }, [loadDiff])
  const removeTxn = async (id: string) => {
    if (!window.confirm(tr('accounts.statements.removeConfirm'))) return
    const r = await authFetch(`/api/transactions/${id}`, { method: 'DELETE' })
    if (r.ok) loadDiff()
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="xl"
      title={stmt.filename || tr('accounts.statements.statement')}
      subtitle={facts ? <MaskedText>{facts}</MaskedText> : undefined}
      footer={
        <Button
          size="sm"
          variant="secondary"
          onClick={() => {
            const a = document.createElement('a')
            a.href = `/api/statements/${stmt.id}/file`
            a.download = stmt.filename || 'statement'
            a.click()
          }}
        >
          <Download size={14} aria-hidden="true" /> {tr('accounts.statements.downloadOriginal')}
        </Button>
      }
    >
      {diff !== null && diff.length > 0 && (
        <div className="acct-stmtview-check">
          <button
            type="button"
            className="acct-stmtview-check-head"
            onClick={() => setDiffOpen((o) => !o)}
            aria-expanded={diffOpen}
          >
            <Badge tone="warn">{tr('accounts.statements.ledgerCheck')}</Badge>
            <span className="acct-stmtview-check-t">
              {tr('accounts.statements.ledgerCheckBody', { count: diff.length })}
            </span>
            <span className="acct-stmtview-check-caret">
              {diffOpen ? (
                <ChevronDown size="1em" aria-hidden="true" />
              ) : (
                <ChevronRight size="1em" aria-hidden="true" />
              )}
            </span>
          </button>
          {diffOpen &&
            diff.map((d) => (
              <div key={d.id} className="acct-stmtview-check-row">
                <span className="nums">{d.date ? fDate(d.date, 'short', 'always') : ''}</span>
                <span className="acct-stmtview-check-note">{d.note || '—'}</span>
                <Badge tone="muted">{d.source || d.kind || tr('accounts.statements.row')}</Badge>
                <Money className="nums">
                  {d.amount != null ? fCur(d.amount, d.currency || 'SGD', { cents: true }) : ''}
                </Money>
                <Button size="sm" variant="danger" onClick={() => removeTxn(d.id)}>
                  {tr('accounts.statements.remove')}
                </Button>
              </div>
            ))}
        </div>
      )}
      <StatementFile statementId={stmt.id} />
    </Modal>
  )
}

/** One lifecycle row (B20 async): `parsing` polls its own live line every 4s (paused while
 *  the tab is hidden); `ready`-but-uncommitted offers "Review →"; `interrupted`/`failed`
 *  offer "Re-run". Every one but a row still being read also has the ⋯ menu a committed row
 *  has (owner, 2026-10-26: "why can't i delete the ready to review ones?"). */
function LifecycleStatementRow({
  s,
  onReview,
  onRerun,
  onDownload,
  onDelete,
}: {
  s: StatementRow
  onReview?: (statementId: string, filename?: string, uploadedAt?: string) => void
  onRerun: (s: StatementRow) => void
  onDownload: (s: StatementRow) => void
  onDelete: (s: StatementRow) => void
}) {
  const tr = useT()
  const visible = useDocumentVisible()
  const isParsing = s.parse_status === 'parsing'
  const [errorOpen, setErrorOpen] = useState(false)
  const { snapshot } = useStatementParseStatus(isParsing ? s.id : null, isParsing && visible, 4000)
  const stage = snapshot?.progress?.stages[snapshot.progress.stages.length - 1]
  // The badge already says "Reading…" — the line says which stage, and for how long.
  const liveLine = snapshot?.progress
    ? `${stage ? progressPhaseLabel(stage.stage, stage.page, stage.pages, stage.label) : tr('accounts.statements.starting')} · ${formatElapsed(snapshot.progress.elapsed_s)}`
    : tr('accounts.statements.starting')

  return (
    <div className="acct-stmt-row">
      <div className="acct-stmt-main">
        <Stack gap="--space-1">
          <Cluster gap="--space-3">
            <span className="acct-stmt-icon">
              <FileText size={14} strokeWidth={1.5} />
            </span>
            {s.parse_status === 'ready' || isParsing ? (
              <button
                type="button"
                className="acct-stmt-name"
                onClick={() => onReview?.(s.id, s.filename, s.created_at)}
              >
                {s.filename || tr('accounts.statements.statementFallback')}
              </button>
            ) : (
              <span className="acct-stmt-name-plain">
                {s.filename || tr('accounts.statements.statementFallback')}
              </span>
            )}
            {/* One status badge per row, the same vocabulary as a filed row's "imported"
                (owner, 2026-10-06: "show clearly the status — parsed, parsing, imported"). */}
            {isParsing && <Badge tone="neutral">{tr('accounts.statements.reading')}</Badge>}
            {s.parse_status === 'ready' && (
              <Badge tone="warn">{tr('accounts.statements.readyToReview')}</Badge>
            )}
            {s.parse_status === 'interrupted' && (
              <Badge tone="warn">{tr('accounts.statements.readingStopped')}</Badge>
            )}
            {s.parse_status === 'failed' && (
              <span title={s.parse_error || tr('accounts.statements.couldNotRead')}>
                <Badge tone="neg">{tr('accounts.statements.couldntRead')}</Badge>
              </span>
            )}
          </Cluster>
          <div className="imp-metaline">
            {isParsing && <span className="acct-stmt-live">{liveLine}</span>}
            {s.parse_status === 'ready' && (
              <Facts facts={[periodFact(s), rowsFact(s), uploadedFact(s), aiCostFact(s)]} />
            )}
            {s.parse_status === 'interrupted' && (
              <span className="imp-metafact">{tr('accounts.statements.interrupted')}</span>
            )}
            {s.parse_status === 'failed' &&
              (s.parse_error ? (
                <button
                  type="button"
                  className="acct-stmt-err-toggle"
                  onClick={() => setErrorOpen((o) => !o)}
                  aria-expanded={errorOpen}
                >
                  <span className="imp-metafact">{tr('accounts.statements.couldntReadFile')}</span>
                  <span className="acct-stmt-err-caret">
                    {errorOpen ? (
                      <ChevronDown size="1em" aria-hidden="true" />
                    ) : (
                      <ChevronRight size="1em" aria-hidden="true" />
                    )}
                  </span>
                </button>
              ) : (
                <span className="imp-metafact">{tr('accounts.statements.couldntReadFile')}</span>
              ))}
            {s.parse_status === 'failed' && errorOpen && s.parse_error && (
              <span className="acct-stmt-err-detail">{s.parse_error}</span>
            )}
            {s.parse_status !== 'ready' && <Facts facts={[uploadedFact(s, isParsing)]} />}
          </div>
        </Stack>
      </div>
      <Cluster gap="--space-2">
        {(s.parse_status === 'ready' || isParsing) && (
          <Button
            className="acct-stmt-action"
            variant="secondary"
            size="sm"
            onClick={() => onReview?.(s.id, s.filename, s.created_at)}
          >
            {isParsing ? tr('accounts.statements.open') : tr('accounts.statements.review')}
          </Button>
        )}
        {(s.parse_status === 'interrupted' || s.parse_status === 'failed') && (
          <Button
            className="acct-stmt-action"
            variant="secondary"
            size="sm"
            onClick={() => onRerun(s)}
          >
            {tr('accounts.statements.rerun')}
          </Button>
        )}
        {!isParsing && (
          <ActionMenu
            label={tr('accounts.statements.moreActions', {
              name: s.filename || tr('accounts.statements.statementFallback'),
            })}
            items={[
              {
                label: tr('accounts.statements.download'),
                icon: <Download size={14} strokeWidth={1.5} aria-hidden />,
                onSelect: () => onDownload(s),
              },
              {
                label: tr('accounts.statements.delete'),
                tone: 'danger',
                icon: <Trash2 size={14} strokeWidth={1.5} aria-hidden />,
                onSelect: () => onDelete(s),
              },
            ]}
          />
        )}
      </Cluster>
    </div>
  )
}

/** The account's statement history, opened from the account ⋯ menu (owner: a permanent
 *  inline row crowded the main UI). Fetches on open; rows click through to the viewer. */
export function StatementsModal({
  accountId,
  accountName,
  onClose,
  onImport,
  onAskLucius,
  onReviewStatement,
}: {
  accountId: string
  accountName?: string
  onClose: () => void
  onImport?: () => void
  /** Hands a message to Lucius; absent in a context with no chat. */
  onAskLucius?: (text: string) => void
  /** "Review →" on a `ready`-but-uncommitted row — opens the import modal straight at the
   *  review step for this statement's already-cached parse (no re-upload). */
  onReviewStatement?: (statementId: string, filename?: string, uploadedAt?: string) => void
}) {
  const tr = useT()
  const [viewing, setViewing] = useState<StatementRow | null>(null)

  // Read through the query cache: reopening shows the last list at once and refreshes it
  // behind (owner, 2026-10-26: "why loading statement takes so long?"). Any write — Lucius's
  // diff/verify, an upload, a commit — bumps the version and refetches.
  const anyWriteV = useDataVersion('*')
  const listUrl = `/api/accounts/${accountId}/statements`
  const fetchList = useCallback(async () => {
    const r = await authFetch(listUrl)
    if (!r.ok) throw new Error(await r.text())
    const body = await r.json()
    return (body.statements || []) as StatementRow[]
  }, [listUrl])
  const list = useQueryCache(listUrl, fetchList, { version: anyWriteV })
  const rows = list.data ?? null
  const error =
    list.error != null && rows === null ? tr('accounts.statements.loadFailedMessage') : ''
  const reload = () => void list.refresh().catch(() => {})

  // Lifecycle rows (parsing/failed/interrupted/ready-not-yet-reviewed) sort ABOVE ordinary
  // committed statements — a stable partition, each group keeping the server's own order.
  const sortedRows = rows
    ? [...rows.filter(isLifecycleRow), ...rows.filter((r) => !isLifecycleRow(r))]
    : null

  const download = (s: StatementRow) => {
    const a = document.createElement('a')
    a.href = `/api/statements/${s.id}/file`
    a.download = s.filename || 'statement'
    a.click()
  }
  // Asks in the app's own confirm window, in one short line (owner, 2026-10-26: the old browser
  // dialog was "too long and weird").
  const [deleting, setDeleting] = useState<StatementRow | null>(null)
  const removeStatement = (s: StatementRow) => setDeleting(s)
  const confirmRemove = async () => {
    const s = deleting
    setDeleting(null)
    if (!s) return
    const r = await authFetch(`/api/statements/${s.id}`, { method: 'DELETE' })
    if (r.ok) reload()
  }
  // "Re-run" (interrupted/failed rows): async so the modal doesn't have to sit and wait —
  // the row itself flips to `parsing` and starts polling as soon as the list reloads.
  const rerunStatement = async (s: StatementRow) => {
    const fd = new FormData()
    fd.append('force_reparse', 'true')
    fd.append('mode', 'async')
    const r = await authFetch(`/api/statements/${s.id}/preview`, { method: 'POST', body: fd })
    if (r.ok) reload()
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="xl"
      title={tr('accounts.statements.title')}
      subtitle={accountName}
    >
      {error && (
        <ErrorState title={tr('accounts.statements.loadFailed')} message={error} onRetry={reload} />
      )}
      {!error && rows === null && <Loading label={tr('accounts.statements.loadingStatements')} />}
      {!error && rows !== null && rows.length === 0 && (
        <EmptyState
          icon={<FileText size={28} strokeWidth={1.5} aria-hidden="true" />}
          title={tr('accounts.statements.emptyTitle')}
          body={tr('accounts.statements.emptyBody')}
          action={
            <Cluster gap="--space-3" justify="center">
              {onImport && (
                <Button size="sm" variant="primary" onClick={onImport}>
                  {tr('accounts.statements.importStatement')}
                </Button>
              )}
              <LuciusCta
                label={tr('accounts.statements.addWithLucius')}
                message={tr('accounts.statements.luciusMessage', {
                  account: accountName ?? tr('accounts.statements.accountFallback'),
                })}
                onAskLucius={onAskLucius}
              />
            </Cluster>
          }
        />
      )}
      {!error && sortedRows !== null && sortedRows.length > 0 && (
        <div className="acct-stmts-list">
          {sortedRows.map((s) =>
            isLifecycleRow(s) ? (
              <LifecycleStatementRow
                key={s.id}
                s={s}
                onReview={onReviewStatement}
                onRerun={rerunStatement}
                onDownload={download}
                onDelete={removeStatement}
              />
            ) : (
              <div key={s.id} className="acct-stmt-row">
                <div className="acct-stmt-main">
                  <Stack gap="--space-1">
                    <Cluster gap="--space-3">
                      <span className="acct-stmt-icon">
                        <FileText size={14} strokeWidth={1.5} />
                      </span>
                      <button
                        type="button"
                        className="acct-stmt-name"
                        title={tr('accounts.statements.view')}
                        onClick={() => setViewing(s)}
                      >
                        {s.filename || tr('accounts.statements.statementFallback')}
                      </button>
                      <Badge tone="pos">
                        {s.imported_at
                          ? tr('accounts.statements.importedOn', { date: fDate(s.imported_at) })
                          : tr('accounts.statements.imported')}
                      </Badge>
                      <BalanceBadge s={s} />
                      {(s.account_ids?.length ?? 0) > 1 && (
                        <Badge tone="neutral">
                          {tr('accounts.statements.accountsCount', {
                            count: s.account_ids!.length,
                          })}
                        </Badge>
                      )}
                    </Cluster>
                    <div className="imp-metaline">
                      <Facts facts={[periodFact(s), rowsFact(s), uploadedFact(s), aiCostFact(s)]} />
                    </div>
                  </Stack>
                </div>
                {/* A card statement's amount due — the only right-hand figure; a bank
                    statement owes nothing, so it shows none instead of a dash. */}
                {s.amount_due != null && (
                  <div className="acct-stmt-figure">
                    <Stack gap="--space-1">
                      <Money className="acct-stmt-amt">
                        {fCur(s.amount_due, s.currency || 'SGD', { cents: true })}
                      </Money>
                      {s.payment_due_date && (
                        <span className="acct-stmt-due">
                          {tr('accounts.statements.due', { date: fDate(s.payment_due_date) })}
                        </span>
                      )}
                    </Stack>
                  </div>
                )}
                <ActionMenu
                  label={tr('accounts.statements.moreActions', {
                    name: s.filename || tr('accounts.statements.statementFallback'),
                  })}
                  items={[
                    {
                      label: tr('accounts.statements.download'),
                      icon: <Download size={14} strokeWidth={1.5} aria-hidden />,
                      onSelect: () => download(s),
                    },
                    {
                      label: tr('accounts.statements.delete'),
                      tone: 'danger',
                      icon: <Trash2 size={14} strokeWidth={1.5} aria-hidden />,
                      onSelect: () => removeStatement(s),
                    },
                  ]}
                />
              </div>
            ),
          )}
        </div>
      )}
      {viewing && <StatementViewer stmt={viewing} onClose={() => setViewing(null)} />}
      <ConfirmModal
        open={deleting !== null}
        title={tr('accounts.statements.deleteTitle', {
          name: deleting?.filename || tr('accounts.statements.thisStatement'),
        })}
        body={
          deleting?.batch_ids?.length
            ? tr('accounts.statements.deleteBodyBooked')
            : tr('accounts.statements.deleteBody')
        }
        confirmLabel={tr('accounts.statements.delete')}
        danger
        onConfirm={() => void confirmRemove()}
        onClose={() => setDeleting(null)}
      />
    </Modal>
  )
}
