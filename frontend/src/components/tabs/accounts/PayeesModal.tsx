// PayeesModal.tsx — Payees manager (master-detail).
// PMSelect imported from ./ds. PMConfirmDialog is local only.
import { useState, useEffect, useRef } from 'react'
import { Modal, Button, TextField, Select, Checkbox } from '../../ui'
import { EntityRow } from '../../../lucius/EntityRow'
import { useIsMobile } from '../../../hooks/useIsMobile'
import type { Category, Payee } from './types'
import { PMSelect } from './ds'
import { fDate } from '../../../utils/format'
import { AddCategoryField } from './pickers'
import { usePayeeUsage } from './usePayeeUsage'
import { Trans } from '../../../i18n/Trans'
import { useT } from '../../../i18n'
import { Plus, ChevronRight, ChevronLeft, X } from '../../../ui/icons'

// Format ISO date for display; returns '' for null/undefined.
function fmtDate(s: string | null | undefined): string {
  return s ? fDate(s, 'short', 'always') : ''
}

interface PMConfirmData {
  title: string
  body: string
  confirmLabel: string
  danger?: boolean
  onConfirm: () => void
}

function PMConfirmDialog({ data, onClose }: { data: PMConfirmData | null; onClose: () => void }) {
  const t = useT()
  if (!data) return null
  return (
    <Modal
      open
      onClose={onClose}
      title={data.title}
      size="sm"
      className="pm-confirm"
      footer={
        <div className="pm-confirm-actions">
          <Button size="sm" variant="ghost" onClick={onClose}>
            {t('accounts.payees.cancel')}
          </Button>
          <Button
            size="sm"
            variant={data.danger ? 'danger' : 'primary'}
            onClick={() => {
              data.onConfirm()
              onClose()
            }}
          >
            {data.confirmLabel}
          </Button>
        </div>
      }
    >
      <div className="pm-confirm-body">{data.body}</div>
    </Modal>
  )
}

// ── Props ─────────────────────────────────────────────────────────────────

export interface PayeesModalProps {
  open: boolean
  payees: Payee[]
  categories: Category[]
  onClose: () => void
  onChange: (id: string, patch: Partial<Payee>) => void
  onMerge: (fromId: string, toId: string) => void
  onView: (payeeName: string) => void // open register filtered to payee
  onAdd: (name: string) => string // creates payee, returns new id
  onDelete: (id: string, reassignTo?: string) => void
  onApplyRules?: () => void
  onAddRule?: (payeeId: string, matchType: string, value: string) => void
  onRemoveRule?: (payeeId: string, index: number) => void
  onApplyCategory?: (payeeId: string) => void
  onApplyPayeeRules?: (payeeId: string) => void
  onRemoveAlias?: (payeeId: string, alias: string) => void
}

// ── Component ─────────────────────────────────────────────────────────────

export function PayeesModal({
  open,
  payees: listedPayees,
  categories,
  onClose,
  onChange,
  onMerge,
  onView,
  onAdd,
  onDelete,
  onApplyRules,
  onAddRule,
  onRemoveRule,
  onApplyCategory,
  onApplyPayeeRules,
  onRemoveAlias,
}: PayeesModalProps) {
  const t = useT()
  const { payees, status: usageStatus } = usePayeeUsage(listedPayees)
  const usageKnown = usageStatus === 'ready'
  const isMobile = useIsMobile()
  const [q, setQ] = useState('')
  const [selId, setSelId] = useState<string | null>(payees[0]?.id ?? null)
  const [mobileView, setMobileView] = useState<'list' | 'detail'>('list')
  const [creating, setCreating] = useState(false)
  const [newName, setNewName] = useState('')
  const [rulesById, setRulesById] = useState<
    Record<string, Array<{ type: string; value: string }>>
  >({})
  const [ruleType, setRuleType] = useState('contains'),
    [ruleVal, setRuleVal] = useState(''),
    [ruleErr, setRuleErr] = useState('')
  const [mergeTo, setMergeTo] = useState(''),
    [reassignTo, setReassignTo] = useState('')
  const [createErr, setCreateErr] = useState(''),
    [nameDraft, setNameDraft] = useState(''),
    [nameErr, setNameErr] = useState('')
  const [applyRulesMsg, setApplyRulesMsg] = useState(''),
    [applyCatMsg, setApplyCatMsg] = useState('')
  const [confirm, setConfirm] = useState<PMConfirmData | null>(null)
  const [fmode, setFmode] = useState('all'),
    [sortBy, setSortBy] = useState('count'),
    [historyMsg, setHistoryMsg] = useState('')
  const listRef = useRef<HTMLDivElement>(null)

  const catLabel = (k: string | null | undefined) =>
    (categories.find((c) => c.id === k) || {}).label || ''
  const nameTaken = (name: string, exceptId?: string) =>
    payees.some(
      (p) => p.id !== exceptId && p.name.trim().toLowerCase() === name.trim().toLowerCase(),
    )

  useEffect(() => {
    if (!payees.length) {
      setSelId(null)
      return
    }
    if (!payees.some((p) => p.id === selId)) setSelId(payees[0]!.id)
  }, [payees]) // eslint-disable-line

  useEffect(() => {
    if (!isMobile) setMobileView('list')
  }, [isMobile])

  useEffect(() => {
    setMergeTo('')
    setReassignTo('')
    setRuleVal('')
    setNameErr('')
    setApplyRulesMsg('')
    setApplyCatMsg('')
    setConfirm(null)
    setRuleErr('')
    setNameDraft((payees.find((p) => p.id === selId) || {}).name || '')
  }, [selId]) // eslint-disable-line

  function moveSel(id: string) {
    setSelId(id)
    requestAnimationFrame(() => {
      listRef.current?.querySelector<HTMLElement>('[data-pid="' + id + '"]')?.focus()
    })
  }

  function selectPayee(id: string) {
    setSelId(id)
    if (isMobile) setMobileView('detail')
  }

  let visible = payees.filter((p) => p.name.toLowerCase().includes(q.toLowerCase().trim()))
  if (fmode === 'uncat') visible = visible.filter((p) => !p.defaultCategories?.expense)
  else if (fmode === 'hidden') visible = visible.filter((p) => p.hidden)
  visible = visible
    .slice()
    .sort((a, b) => (sortBy === 'name' ? a.name.localeCompare(b.name) : b.txnCount - a.txnCount))

  const sel = payees.find((p) => p.id === selId) || null
  const others = payees.filter((p) => sel && p.id !== sel.id)
  const totalTxns = payees.reduce((a, p) => a + (p.txnCount || 0), 0)
  // Per-kind default: options for one transaction kind — its own categories first, then the
  // cross-kind labels that are still legal to pick (income refunds carry an expense category;
  // a transfer/investment may carry any label). Grouped by kind so the natural picks lead.
  const KIND_LABEL: Record<string, string> = {
    expense: t('accounts.payees.kind.expense'),
    income: t('accounts.payees.kind.income'),
    transfer: t('accounts.payees.kind.transfer'),
    investment: t('accounts.payees.kind.investment'),
  }
  const optsForKind = (kind: string) => {
    const order =
      kind === 'expense'
        ? ['expense']
        : kind === 'income'
          ? ['income', 'expense']
          : [kind, 'expense', 'income']
    const out: Array<Category & { group: string }> = [
      {
        id: '',
        label: t('accounts.payees.none'),
        color: 'transparent',
        group: KIND_LABEL[kind] || t('accounts.payees.other'),
        kind: kind as Category['kind'],
      },
    ]
    for (const g of order)
      for (const c of categories) if (c.kind === g) out.push({ ...c, group: KIND_LABEL[g] ?? g })
    return out
  }
  const DEFAULT_KINDS: Array<{ kind: string; label: string }> = [
    { kind: 'expense', label: t('accounts.payees.kind.expense') },
    { kind: 'income', label: t('accounts.payees.kind.income') },
    { kind: 'transfer', label: t('accounts.payees.kind.transfer') },
    { kind: 'investment', label: t('accounts.payees.kind.investment') },
  ]
  // The current per-kind map.
  const perKindMap = (p: Payee): Record<string, string> => ({ ...(p.defaultCategories || {}) })
  const setPerKind = (p: Payee, kind: string, catId: string) => {
    // An explicit null tells the server "Uncategorized on purpose", so it stops learning that
    // kind's default from new transactions; the server stores the map without it.
    const m: Record<string, string | null> = perKindMap(p)
    m[kind] = catId || null
    onChange(p.id, { defaultCategories: m as Payee['defaultCategories'] })
  }
  const aliasesFor = (p: Payee) => (p.aliases.length > 0 ? p.aliases : [p.name.toLowerCase()])
  const rules = sel ? rulesById[sel.id] || [] : []

  function createPayee() {
    const name = newName.trim()
    if (!name) {
      setCreating(false)
      return
    }
    if (nameTaken(name)) {
      setCreateErr(t('accounts.payees.createErrTaken', { name }))
      return
    }
    const id = onAdd(name)
    setCreating(false)
    setNewName('')
    setCreateErr('')
    if (id) setSelId(id)
  }

  function editName(v: string) {
    setNameDraft(v)
    const trimmed = v.trim()
    if (!trimmed) {
      setNameErr(t('accounts.payees.nameEmpty'))
      return
    }
    if (nameTaken(trimmed, sel!.id)) {
      setNameErr(t('accounts.payees.nameTaken'))
      return
    }
    setNameErr('')
    onChange(sel!.id, { name: trimmed })
  }

  // Hydrate rules from the server-loaded payees (re-syncs after every add/remove → refresh).
  useEffect(() => {
    const m: Record<string, Array<{ type: string; value: string }>> = {}
    for (const p of payees)
      if (p.rules?.length) m[p.id] = p.rules.map((r) => ({ type: r.match_type, value: r.value }))
    setRulesById(m)
  }, [payees])

  function addRule() {
    const v = ruleVal.trim()
    if (!v || !sel) return
    if (ruleType === 'regex') {
      try {
        new RegExp(v)
      } catch {
        setRuleErr(t('accounts.payees.invalidRegex'))
        return
      }
    }
    setRuleErr('')
    setRulesById((m) => ({
      ...m,
      [sel.id]: (m[sel.id] || []).concat([{ type: ruleType, value: v }]),
    })) // optimistic
    onAddRule?.(sel.id, ruleType, v) // persist (server refresh re-hydrates)
    setRuleVal('')
  }

  function removeRule(i: number) {
    setRulesById((m) => ({ ...m, [sel!.id]: (m[sel!.id] || []).filter((_, j) => j !== i) })) // optimistic
    onRemoveRule?.(sel!.id, i) // persist
  }

  function removeAlias(alias: string) {
    onRemoveAlias?.(sel!.id, alias) // persist (server refresh re-hydrates the chip list)
  }

  function doDelete() {
    if (!sel) return
    const nextId = (payees.find((p) => p.id !== sel.id) || {}).id || null
    onDelete(sel.id, sel.txnCount > 0 ? reassignTo || undefined : undefined)
    setSelId(nextId)
  }

  function requestDelete() {
    if (!sel) return
    setConfirm({
      title: t('accounts.payees.deleteTitle'),
      body:
        sel.txnCount > 0
          ? t('accounts.payees.deleteBodyReassign', {
              name: sel.name,
              count: sel.txnCount,
              target: String((others.find((o) => o.id === reassignTo) || {}).name),
            })
          : t('accounts.payees.deleteBodyEmpty', { name: sel.name }),
      confirmLabel: t('accounts.payees.deletePayee'),
      danger: true,
      onConfirm: doDelete,
    })
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="xl"
      title={t('accounts.payees.title')}
      footer={
        <Button size="sm" variant="primary" className="pm-done" onClick={onClose}>
          {t('accounts.payees.done')}
        </Button>
      }
    >
      <div className={`pm-body${isMobile ? ` pm-mobile pm-mobile--${mobileView}` : ''}`}>
        <div
          className="pm-listcol"
          aria-hidden={isMobile && mobileView !== 'list' ? true : undefined}
        >
          <div className="pm-tools">
            <TextField
              placeholder={t('accounts.payees.searchPlaceholder')}
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
            <Button
              size="sm"
              variant="secondary"
              className="pm-newbtn"
              onClick={() => {
                setCreating((c) => !c)
                setNewName('')
              }}
            >
              <Plus size={13} aria-hidden="true" /> {t('accounts.payees.new')}
            </Button>
          </div>
          {creating && (
            <div className="pm-create">
              <TextField
                autoFocus
                invalid={!!createErr}
                placeholder={t('accounts.payees.namePlaceholder')}
                value={newName}
                onChange={(e) => {
                  setNewName(e.target.value)
                  setCreateErr('')
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') createPayee()
                  if (e.key === 'Escape') {
                    setCreating(false)
                    setCreateErr('')
                  }
                }}
              />
              {createErr && <div className="pm-err">{createErr}</div>}
              <div className="pm-create-row">
                <Button size="sm" variant="primary" onClick={createPayee}>
                  {t('accounts.payees.create')}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setCreating(false)
                    setCreateErr('')
                  }}
                >
                  {t('accounts.payees.cancel')}
                </Button>
              </div>
            </div>
          )}
          <div className="pm-filterbar">
            <div className="pm-seg">
              <button
                type="button"
                className={'pm-seg-btn' + (fmode === 'all' ? ' on' : '')}
                onClick={() => setFmode('all')}
              >
                {t('accounts.payees.filterAll')}
              </button>
              <button
                type="button"
                className={'pm-seg-btn' + (fmode === 'uncat' ? ' on' : '')}
                onClick={() => setFmode('uncat')}
              >
                {isMobile
                  ? t('accounts.payees.filterUncategorized')
                  : t('accounts.payees.filterUncatShort')}
              </button>
              <button
                type="button"
                className={'pm-seg-btn' + (fmode === 'hidden' ? ' on' : '')}
                onClick={() => setFmode('hidden')}
              >
                {t('accounts.payees.filterHidden')}
              </button>
            </div>
            <PMSelect
              compact
              className="pm-sort"
              options={[
                { value: 'count', label: t('accounts.payees.sortMostUsed') },
                { value: 'name', label: t('accounts.payees.sortAZ') },
              ]}
              value={sortBy}
              onChange={(v) => setSortBy(v)}
            />
          </div>
          <div className="pm-list" ref={listRef}>
            {visible.map((p) => (
              <EntityRow
                key={p.id}
                as="button"
                htmlType="button"
                data-pid={p.id}
                type="payee"
                id={p.id}
                label={p.name}
                search={p.name}
                item={p}
                toFields={(it) => ({
                  name: it.name,
                  default_category: catLabel(it.defaultCategories?.expense) || null,
                  txn_count: it.txnCount,
                  hidden: it.hidden ? 'Hidden' : null,
                })}
                className={'pm-item' + (p.id === selId ? ' sel' : '') + (p.hidden ? ' hid' : '')}
                onClick={() => selectPayee(p.id)}
                onKeyDown={(e) => {
                  const i = visible.findIndex((x) => x.id === p.id)
                  if (e.key === 'ArrowDown') {
                    e.preventDefault()
                    const nx = visible[Math.min(i + 1, visible.length - 1)]
                    if (nx) moveSel(nx.id)
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault()
                    const pv = visible[Math.max(i - 1, 0)]
                    if (pv) moveSel(pv.id)
                  }
                }}
              >
                <span className="pm-item-tx">
                  <span className="pm-item-nm">{p.name}</span>
                  <span className="pm-item-sub">
                    {catLabel(p.defaultCategories?.expense) || t('accounts.payees.uncategorized')}
                    {p.hidden ? t('accounts.payees.hiddenSuffix') : ''}
                  </span>
                </span>
                <span className="pm-item-ct">{usageKnown ? p.txnCount : '–'}</span>
                {isMobile && (
                  <span className="pm-item-chev" aria-hidden="true">
                    <ChevronRight size={16} />
                  </span>
                )}
              </EntityRow>
            ))}
            {visible.length === 0 && (
              <div className="pm-empty">
                {payees.length === 0
                  ? t('accounts.payees.emptyNone')
                  : t('accounts.payees.emptyNoMatch')}
              </div>
            )}
          </div>
          {historyMsg && <div className="pm-foot-msg">{historyMsg}</div>}
          <div className="pm-foot">
            <span>{t('accounts.payees.count', { count: payees.length })}</span>
            {onApplyRules && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() =>
                  setConfirm({
                    title: t('accounts.payees.historyTitle'),
                    body: t('accounts.payees.historyBody', { total: totalTxns }),
                    confirmLabel: t('accounts.payees.historyConfirm'),
                    onConfirm: () => {
                      onApplyRules!()
                      setHistoryMsg(t('accounts.payees.historyDone', { total: totalTxns }))
                      setTimeout(() => setHistoryMsg(''), 4000)
                    },
                  })
                }
              >
                {t('accounts.payees.historyButton')}
              </Button>
            )}
          </div>
        </div>

        <div
          className="pm-main"
          aria-hidden={isMobile && mobileView !== 'detail' ? true : undefined}
        >
          {isMobile && (
            <div className="pm-mobile-nav">
              <Button
                size="sm"
                variant="ghost"
                className="pm-mobile-back"
                onClick={() => setMobileView('list')}
                aria-label={t('accounts.payees.backAria')}
              >
                <ChevronLeft size={14} aria-hidden="true" /> {t('accounts.payees.back')}
              </Button>
            </div>
          )}
          {!sel ? (
            payees.length === 0 ? (
              <div className="pm-emptybig">
                <span className="pm-emptybig-ic">
                  <svg
                    width="22"
                    height="22"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z" />
                    <line x1="7" y1="7" x2="7.01" y2="7" />
                  </svg>
                </span>
                <div className="pm-emptybig-title">{t('accounts.payees.emptyTitle')}</div>
                <div className="pm-emptybig-sub">{t('accounts.payees.emptySub')}</div>
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => {
                    setCreating(true)
                    setNewName('')
                  }}
                >
                  <Plus size={14} aria-hidden="true" /> {t('accounts.payees.newPayee')}
                </Button>
              </div>
            ) : (
              <div className="pm-editor-empty">{t('accounts.payees.selectPrompt')}</div>
            )
          ) : (
            <div key={sel.id}>
              <div className="pm-ed-head">
                <div className="pm-ed-headtext">
                  <h3 className="pm-ed-title">{sel.name}</h3>
                  <div className="pm-ed-sub">
                    {!usageKnown
                      ? usageStatus === 'error'
                        ? t('accounts.payees.usageUnavailable')
                        : t('accounts.payees.counting')
                      : fmtDate(sel.lastUsed)
                        ? t('accounts.payees.lastUsed', { date: fmtDate(sel.lastUsed) })
                        : t('accounts.payees.neverUsed')}
                  </div>
                </div>
                {!usageKnown ? null : sel.txnCount > 0 ? (
                  <Button size="sm" variant="ghost" onClick={() => onView(sel.name)}>
                    {t('accounts.payees.showTransactions', { count: sel.txnCount })}
                  </Button>
                ) : (
                  <span className="pm-ed-count">
                    {t('accounts.payees.txnsShort', { count: sel.txnCount })}
                  </span>
                )}
              </div>

              <div className="pm-field">
                <label className="pm-label">{t('accounts.payees.displayName')}</label>
                <TextField
                  invalid={!!nameErr}
                  value={nameDraft}
                  onChange={(e) => editName(e.target.value)}
                />
                {nameErr && <div className="pm-err">{nameErr}</div>}
              </div>

              <div className="pm-field">
                <label className="pm-label">{t('accounts.payees.defaultByKind')}</label>
                <p className="pm-sec-hint">{t('accounts.payees.defaultByKindHint')}</p>
                {DEFAULT_KINDS.map(({ kind, label }) => (
                  <div className="pm-kindrow" key={kind}>
                    <span className="pm-kindlabel">{label}</span>
                    {typeof AddCategoryField !== 'undefined' ? (
                      <AddCategoryField
                        value={perKindMap(sel)[kind] || ''}
                        options={optsForKind(kind)}
                        advance={() => {}}
                        onChange={(k: string) => setPerKind(sel, kind, k)}
                      />
                    ) : (
                      <Select
                        options={optsForKind(kind).map((o) => ({ value: o.id, label: o.label }))}
                        value={perKindMap(sel)[kind] || ''}
                        onChange={(e) => setPerKind(sel, kind, e.target.value)}
                      />
                    )}
                  </div>
                ))}
              </div>

              <div className="pm-checks">
                <Checkbox
                  label={t('accounts.payees.autocategorize')}
                  checked={sel.autocategorize !== false}
                  onChange={(e) => onChange(sel.id, { autocategorize: e.target.checked })}
                />
                <Checkbox
                  label={t('accounts.payees.hideFromSuggestions')}
                  checked={!!sel.hidden}
                  onChange={(e) => onChange(sel.id, { hidden: e.target.checked })}
                />
              </div>
              <div className="pm-autohint">{t('accounts.payees.autosaveHint')}</div>

              {Object.keys(perKindMap(sel)).length > 0 && sel.txnCount > 0 && (
                <div className="pm-subaction">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() =>
                      setConfirm({
                        title: t('accounts.payees.applyDefaultsTitle'),
                        body: t('accounts.payees.applyDefaultsBody', {
                          name: sel.name,
                          category: catLabel(perKindMap(sel).expense) || '—',
                        }),
                        confirmLabel: t('accounts.payees.applyDefaultsConfirm'),
                        onConfirm: () => {
                          onApplyCategory?.(sel.id)
                          setApplyCatMsg(t('accounts.payees.applyDefaultsDone'))
                        },
                      })
                    }
                  >
                    {t('accounts.payees.applyDefaultsButton')}
                  </Button>
                  {applyCatMsg && <span className="pm-ok">{applyCatMsg}</span>}
                </div>
              )}

              <hr className="pm-divider" />

              <div className="pm-section">
                <div className="pm-sec-title">{t('accounts.payees.aliasesTitle')}</div>
                <p className="pm-sec-hint">
                  <Trans
                    k="accounts.payees.aliasesHint"
                    values={{ b: (c) => <strong>{c}</strong> }}
                  />
                </p>
                <div className="pm-chips">
                  {aliasesFor(sel).map((a) => (
                    <span className="pm-chip" key={a}>
                      {a}
                      {sel.aliases.length > 0 && (
                        <button
                          className="pm-chip-x"
                          aria-label={t('accounts.payees.removeAlias', { alias: a })}
                          onClick={() => removeAlias(a)}
                        >
                          <X size={11} aria-hidden="true" />
                        </button>
                      )}
                    </span>
                  ))}
                </div>
              </div>

              <div className="pm-section">
                <div className="pm-sec-title">{t('accounts.payees.rulesTitle')}</div>
                <p className="pm-sec-hint">{t('accounts.payees.rulesHint')}</p>
                <div className="pm-chips">
                  {rules.length === 0 ? (
                    <span className="pm-chips-empty">{t('accounts.payees.noRules')}</span>
                  ) : (
                    rules.map((r, i) => (
                      <span className="pm-chip pm-chip-rule" key={i}>
                        <span className="pm-chip-type">{r.type}</span>
                        {r.value}
                        <button
                          className="pm-chip-x"
                          aria-label={t('accounts.payees.removeRule')}
                          onClick={() => removeRule(i)}
                        >
                          <X size={11} aria-hidden="true" />
                        </button>
                      </span>
                    ))
                  )}
                </div>
                <div className="pm-ruleadd">
                  <PMSelect
                    className="pm-ruletype"
                    options={[
                      { value: 'contains', label: 'contains' },
                      { value: 'is', label: 'is' },
                      { value: 'regex', label: 'regex' },
                    ]}
                    value={ruleType}
                    onChange={(v) => setRuleType(v)}
                  />
                  <TextField
                    invalid={!!ruleErr}
                    placeholder={t('accounts.payees.patternPlaceholder')}
                    value={ruleVal}
                    onChange={(e) => {
                      setRuleVal(e.target.value)
                      setRuleErr('')
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') addRule()
                    }}
                  />
                  <Button size="sm" variant="secondary" onClick={addRule}>
                    {t('accounts.payees.add')}
                  </Button>
                </div>
                {ruleErr && <div className="pm-err">{ruleErr}</div>}
                {rules.length > 0 && (
                  <div className="pm-subaction">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() =>
                        setConfirm({
                          title: t('accounts.payees.applyRulesTitle'),
                          body: t('accounts.payees.applyRulesBody', {
                            total: totalTxns,
                            name: sel.name,
                          }),
                          confirmLabel: t('accounts.payees.applyRulesConfirm'),
                          onConfirm: () => {
                            onApplyPayeeRules?.(sel.id)
                            setApplyRulesMsg(
                              t('accounts.payees.applyRulesDone', { name: sel.name }),
                            )
                          },
                        })
                      }
                    >
                      {t('accounts.payees.applyRulesButton')}
                    </Button>
                    {applyRulesMsg && <span className="pm-ok">{applyRulesMsg}</span>}
                  </div>
                )}
              </div>

              <div className="pm-danger">
                <div className="pm-danger-head">{t('accounts.payees.dangerZone')}</div>
                <div className="pm-danger-body">
                  <div>
                    <div className="pm-danger-lbl">{t('accounts.payees.mergeLabel')}</div>
                    <p className="pm-sec-hint" style={{ margin: 0 }}>
                      {t('accounts.payees.mergeHint')}
                    </p>
                    <div className="pm-danger-row">
                      <PMSelect
                        searchable
                        options={[
                          { value: '', label: t('accounts.payees.pickTarget') },
                          ...others.map((o) => ({
                            value: o.id,
                            label: t('accounts.payees.payeeOption', {
                              name: o.name,
                              count: o.txnCount,
                            }),
                          })),
                        ]}
                        value={mergeTo}
                        onChange={(v) => setMergeTo(v)}
                      />
                      <Button
                        size="sm"
                        variant="danger"
                        disabled={!mergeTo}
                        onClick={() => {
                          const tgt = others.find((o) => o.id === mergeTo)
                          if (!tgt) return
                          setConfirm({
                            title: t('accounts.payees.mergeTitle'),
                            body: t('accounts.payees.mergeBody', {
                              name: sel.name,
                              count: sel.txnCount,
                              target: tgt.name,
                            }),
                            confirmLabel: t('accounts.payees.merge'),
                            danger: true,
                            onConfirm: () => {
                              onMerge(sel.id, mergeTo)
                              setSelId(mergeTo)
                              setMergeTo('')
                            },
                          })
                        }}
                      >
                        {t('accounts.payees.merge')}
                      </Button>
                    </div>
                  </div>
                  <div>
                    <div className="pm-danger-lbl">{t('accounts.payees.deletePayee')}</div>
                    <p className="pm-sec-hint" style={{ margin: 0 }}>
                      {!usageKnown
                        ? usageStatus === 'error'
                          ? t('accounts.payees.countFailed')
                          : t('accounts.payees.counting')
                        : sel.txnCount > 0
                          ? t('accounts.payees.hasTransactions', { count: sel.txnCount })
                          : t('accounts.payees.noTransactions')}
                    </p>
                    {!usageKnown ? (
                      <div className="pm-danger-row">
                        <Button size="sm" variant="danger" disabled>
                          {t('accounts.payees.deletePayee')}
                        </Button>
                      </div>
                    ) : sel.txnCount > 0 ? (
                      <div className="pm-danger-row">
                        <PMSelect
                          searchable
                          options={[
                            { value: '', label: t('accounts.payees.reassignTo') },
                            ...others.map((o) => ({ value: o.id, label: o.name })),
                          ]}
                          value={reassignTo}
                          onChange={(v) => setReassignTo(v)}
                        />
                        <Button
                          size="sm"
                          variant="danger"
                          disabled={!reassignTo}
                          onClick={requestDelete}
                        >
                          {t('accounts.payees.deletePayee')}
                        </Button>
                      </div>
                    ) : (
                      <div className="pm-danger-row">
                        <Button size="sm" variant="danger" onClick={requestDelete}>
                          {t('accounts.payees.deletePayee')}
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
      <PMConfirmDialog data={confirm} onClose={() => setConfirm(null)} />
    </Modal>
  )
}
