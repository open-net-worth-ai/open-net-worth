// AccountModal.tsx — compact account creation + essentials-first account editing
//
// The opening balance is a real "Starting Balance" ledger row. Quick create records it today;
// later corrections happen by editing that transaction in the register.
import { useState, useEffect, useRef } from 'react'
import { useRouter } from '@tanstack/react-router'
import { LinkBankAccountDialog } from './LinkBankAccountDialog'
import { AccIcon, InstitutionPicker, CurrencyPicker } from './ds'
import type { InstitutionOption } from './ds'
import { InstitutionManager } from './InstitutionManager'
import type { InstitutionDeleteResult } from './InstitutionManager'
import {
  Modal,
  Button,
  FormField,
  TextField,
  DateField,
  NumberField,
  Stack,
  Text,
  RadioGroup,
} from '../../ui'
import { fCur } from './format'
import { authFetch } from '../../../api/client'
import { fDate, getBaseCurrency } from '../../../utils/format'
import { useFlag } from '../../../hooks/useFlag'
import { isWaiting } from './valuation'
import type {
  Account,
  AccountCreate,
  AccountUpdate,
  AccountPrefill,
  ExternalId,
  ValueSource,
} from './types'
import {
  ACCOUNT_TYPES,
  TYPE_LABELS,
  TYPE_MEANING,
  TYPE_ICON,
  TYPE_COLOR,
  LIABILITY_TYPES,
} from './categories'
import type { AccountType } from './categories'
import { ChevronRight, Link2 } from '../../../ui/icons'
import { useT } from '../../../i18n'

export interface AccountModalProps {
  open: boolean
  mode: 'add' | 'edit'
  account?: Account | null
  institutions: InstitutionOption[] | string[]
  onRenameInstitution?: (id: string, name: string) => Promise<InstitutionOption>
  onDeleteInstitution?: (id: string) => Promise<InstitutionDeleteResult>
  onClose: (action?: string) => void
  onSave: (form: AccountCreate | AccountUpdate, id?: string) => Promise<Account> | void
  // Jump to this account's Starting Balance transaction in the register. Absent = the account
  // has no opening at all (no tracking start), so the line renders without a link.
  onEditOpening?: () => void
  /** Connector-specific seed for quick create. */
  prefill?: AccountPrefill
}

// Liabilities are stored raw-NEGATIVE (db/account_store.py: "signed; liabilities raw-negative")
// and the AI surface already passes them that way. The form speaks "amount you owe" — a plain
// positive number — so the sign is applied here, at the one boundary between the two.
function signedOpening(raw: string, isAsset: boolean): number {
  const v = parseFloat(raw) || 0
  return isAsset ? v : -Math.abs(v)
}
function displayOpening(value: number, isAsset: boolean): string {
  return String(isAsset ? value : Math.abs(value))
}

// Seven-type vocab (ADR 2026-09-07-seven-account-types-one-axis) — one row per type, in
// TYPE_ORDER; the label + meaning are the shared, final copy from categories.ts.
const ICON = TYPE_ICON
const TYPE_ROWS = ACCOUNT_TYPES.map((t) => ({
  t,
  ic: ICON[t],
  lbl: TYPE_LABELS[t],
  meaning: TYPE_MEANING[t],
}))
// Search-only synonyms — the row's own label/meaning already carries the primary vocabulary.
const TYPE_ALIASES: Partial<Record<AccountType, string>> = {
  fixed_deposit: 'fd time deposit',
  retirement: 'cpf srs epf 401k pension',
  credit: 'card bnpl line of credit',
  loan: 'mortgage car student personal margin',
  investment: 'brokerage exchange crypto ibkr binance',
  cash: 'bank checking savings ewallet wallet',
}
interface AccountForm {
  name: string
  type: AccountType
  institution: string
  currency: string
  initial: string
  asOf: string
  lastFour: string
  note: string
  closeDay: string
  dueDay: string
  creditLimit: string
  apr: string
  principal: string
  payoffDate: string
  minPayment: string
  apy: string
}
function blankForm(): AccountForm {
  return {
    name: '',
    type: 'cash',
    institution: '',
    currency: getBaseCurrency(),
    initial: '0',
    asOf: '',
    lastFour: '',
    note: '',
    closeDay: '',
    dueDay: '',
    creditLimit: '',
    apr: '',
    principal: '',
    payoffDate: '',
    minPayment: '',
    apy: '',
  }
}

export default function AccountModal({
  open,
  mode,
  account,
  institutions,
  onRenameInstitution,
  onDeleteInstitution,
  onClose,
  onSave,
  onEditOpening,
  prefill,
}: AccountModalProps) {
  const t = useT()
  const [step, setStep] = useState<'quick' | 'type' | 'details'>(
    mode === 'edit' ? 'details' : 'quick',
  )
  const [form, setForm] = useState<AccountForm>(blankForm)
  const [typeQ, setTypeQ] = useState('')
  // Name validates on BLUR, not on first keystroke — an empty field the user
  // hasn't reached yet is not an error, it's just empty.
  const [nameTouched, setNameTouched] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveErr, setSaveErr] = useState('')
  const [manageInstitutions, setManageInstitutions] = useState(false)
  // The "Linked to" list — seeded from `account.externalIds`, kept as its own state so an
  // Unlink click can update it in place without waiting on the parent's full save/close cycle
  // (`onSave` here would close the whole modal and toast "Saved …", which Unlink must not).
  const [externalIds, setExternalIds] = useState<ExternalId[]>([])
  const [linkingBank, setLinkingBank] = useState(false)
  // Optional: the modal also renders outside the router (tests).
  const router = useRouter({ warn: false }) as ReturnType<typeof useRouter> | undefined
  const [unlinkingIdx, setUnlinkingIdx] = useState<number | null>(null)
  const [confirmUnlink, setConfirmUnlink] = useState<number | null>(null)
  const [unlinkErr, setUnlinkErr] = useState<string | null>(null)
  const [scrollbarActive, setScrollbarActive] = useState(false)
  const scrollbarIdleTimer = useRef<number | null>(null)
  // How an investment/retirement account is valued (ADR 2026-11-10) — edit mode only; a new
  // account starts as Brokerage total, which the server decides.
  const valuation = mode === 'edit' ? (account?.valuation ?? null) : null
  const valueFlag = useFlag('allow_brokerage_total_valuation') === true
  const [valueSource, setValueSource] = useState<ValueSource>('total')
  const [switchPreview, setSwitchPreview] = useState<SwitchPreview | null>(null)
  const [keepAsCash, setKeepAsCash] = useState<boolean | null>(null)
  const money = (n: number) => fCur(n, form.currency, { cents: true })
  const institutionOptions: InstitutionOption[] = institutions.map((institution) =>
    typeof institution === 'string'
      ? { id: institution.toLowerCase(), name: institution, accountCount: 0 }
      : institution,
  )

  useEffect(
    () => () => {
      if (scrollbarIdleTimer.current !== null) {
        window.clearTimeout(scrollbarIdleTimer.current)
        scrollbarIdleTimer.current = null
      }
    },
    [],
  )

  function revealEditScrollbar() {
    setScrollbarActive(true)
    if (scrollbarIdleTimer.current !== null) window.clearTimeout(scrollbarIdleTimer.current)
    scrollbarIdleTimer.current = window.setTimeout(() => {
      scrollbarIdleTimer.current = null
      setScrollbarActive(false)
    }, 700)
  }

  // Which opening the form was filled for (mode + account). The form fills when the dialog
  // opens, or opens on another account — never because a caller re-rendered: every write
  // refreshes open screens, and a rebuilt `prefill` or re-read `account` wiped a name being
  // typed (2026-11-13).
  const filledFor = useRef<string | null>(null)

  useEffect(() => {
    const opening = open ? `${mode}:${account?.id ?? ''}` : null
    if (opening !== null && opening === filledFor.current) return
    filledFor.current = opening
    if (scrollbarIdleTimer.current !== null) {
      window.clearTimeout(scrollbarIdleTimer.current)
      scrollbarIdleTimer.current = null
    }
    // A newly opened modal is a new editing session; discard transient state from the last one.
    setScrollbarActive(false)
    if (!open) return
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setNameTouched(false)
    setSaving(false)
    setSaveErr('')
    setUnlinkErr(null)
    setConfirmUnlink(null)
    if (mode === 'edit' && account) {
      setStep('details')
      setExternalIds(account.externalIds ?? [])
      if (account.valuation) setValueSource(account.valuation.source)
      setSwitchPreview(null)
      setKeepAsCash(null)
      const type = (ACCOUNT_TYPES as readonly string[]).includes(account.type)
        ? (account.type as AccountType)
        : 'cash'
      setForm({
        name: account.name,
        type,
        institution: account.institution ?? '',
        currency: account.currency,
        initial: displayOpening(account.initialBalance, !LIABILITY_TYPES.has(type)),
        asOf: account.initialBalanceDate ?? '',
        lastFour: account.lastFour ?? '',
        note: account.note ?? '',
        closeDay: account.statementCloseDay != null ? String(account.statementCloseDay) : '',
        dueDay: account.paymentDueDay != null ? String(account.paymentDueDay) : '',
        creditLimit: account.creditLimit != null ? String(account.creditLimit) : '',
        apr: account.apr != null ? String(account.apr) : '',
        principal: account.principal != null ? String(account.principal) : '',
        payoffDate: account.payoffDate ?? '',
        minPayment: account.minPayment != null ? String(account.minPayment) : '',
        apy: account.apy != null ? String(account.apy) : '',
      })
    } else {
      setExternalIds([])
      if (prefill) {
        setStep('quick')
        setForm({
          ...blankForm(),
          type: prefill.type ?? 'cash',
          name: prefill.name ?? '',
          currency: prefill.currency ?? getBaseCurrency(),
          lastFour: prefill.lastFour ?? '',
          institution: prefill.institution ?? '',
          initial: prefill.initial ?? '0',
        })
      } else {
        setStep('quick')
        setForm(blankForm())
      }
    }
  }, [open, mode, account, prefill])

  async function unlink(index: number) {
    if (!account) return
    const next = externalIds.filter((_, i) => i !== index)
    setUnlinkingIdx(index)
    setUnlinkErr(null)
    try {
      const res = await authFetch(`/api/accounts/${account.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          external_ids: next.map(({ source, ref, name, mask, linkedAt }) => ({
            source,
            ref,
            name,
            mask,
            linked_at: linkedAt,
          })),
        }),
      })
      if (!res.ok) throw new Error()
      setExternalIds(next)
    } catch {
      setUnlinkErr(t('accounts.accountModal.unlinkFailed'))
    } finally {
      setUnlinkingIdx(null)
    }
  }

  function set<K extends keyof AccountForm>(k: K, v: AccountForm[K]) {
    setForm((f) => ({ ...f, [k]: v }))
  }
  function pickType(t: AccountType) {
    setForm((f) => ({ ...f, type: t }))
    setTypeQ('')
    setStep(mode === 'add' ? 'quick' : 'details')
  }
  async function submit() {
    if (saving) return
    if (!form.name.trim()) {
      setNameTouched(true)
      return
    }
    const parsedOpening = Number(form.initial)
    if (!Number.isFinite(parsedOpening)) {
      setSaveErr(t('accounts.accountModal.invalidBalance'))
      return
    }
    const switching = mode === 'edit' && !!valuation && valueSource !== valuation.source
    if (switching && switchPreview?.needs_choice && keepAsCash === null) {
      setSaveErr(t('accounts.accountModal.needsChoice'))
      return
    }
    setSaving(true)
    setSaveErr('')
    if (mode === 'add') {
      const payload: AccountCreate = {
        name: form.name.trim(),
        type: form.type,
        currency: form.currency,
        initial_balance: signedOpening(form.initial, isAsset),
        ...(form.institution ? { institution: form.institution } : {}),
        ...(form.lastFour ? { last_four: form.lastFour } : {}),
      }
      try {
        await onSave(payload)
      } catch (err) {
        setSaveErr(serverReason(err) ?? t('accounts.accountModal.addFailed'))
      } finally {
        setSaving(false)
      }
      return
    }
    const payload: AccountCreate = {
      name: form.name.trim(),
      type: form.type,
      institution: form.institution,
      currency: form.currency,
      initial_balance: signedOpening(form.initial, isAsset),
      initial_balance_date: form.asOf || null,
      credit_limit: form.creditLimit ? parseFloat(form.creditLimit) || null : null,
      statement_close_day: form.closeDay ? parseInt(form.closeDay) || null : null,
      payment_due_day: form.dueDay ? parseInt(form.dueDay) || null : null,
      apr: form.apr ? parseFloat(form.apr) || null : null,
      principal: form.principal ? parseFloat(form.principal) || null : null,
      payoff_date: form.payoffDate || null,
      min_payment: form.minPayment ? parseFloat(form.minPayment) || null : null,
      apy: form.apy ? parseFloat(form.apy) || null : null,
      last_four: form.lastFour || null,
      note: form.note,
    }
    if (mode === 'edit' && account?.id) {
      // The opening is the Starting Balance TRANSACTION's business now — edit mode shows it
      // read-only, so it must not ride along on an unrelated rename/colour save and quietly
      // re-book the row (or drag the tracking-start cutoff with it).
      const {
        type: _type,
        currency: _currency,
        initial_balance: _initialBalance,
        initial_balance_date: _initialBalanceDate,
        ...rest
      }: AccountCreate = payload
      const update: AccountUpdate = { ...(rest as AccountUpdate) }
      if (valuation && valueSource !== valuation.source) {
        update.value_source = valueSource
        if (switchPreview?.needs_choice && keepAsCash !== null)
          update.keep_untracked_as_cash = keepAsCash
      }
      try {
        await onSave(update, account.id)
      } catch (err) {
        setSaveErr(serverReason(err) ?? t('accounts.accountModal.saveFailed'))
      } finally {
        setSaving(false)
      }
    }
  }

  const isCredit = form.type === 'credit'
  const isLoan = form.type === 'loan'
  const isYield = form.type === 'cash' || form.type === 'fixed_deposit'
  const isAsset = !LIABILITY_TYPES.has(form.type)
  // An investment account's typed balance is its total, holdings included (ADR 2026-11-10).
  const isInvestment = valueFlag && (form.type === 'investment' || form.type === 'retirement')
  const apyProjection = (() => {
    const bal = parseFloat(form.initial.replace(/[^0-9.-]/g, '')),
      rate = parseFloat(form.apy)
    if (!isYield || !bal || !rate) return ''
    const yearly = (bal * rate) / 100,
      fmt = (n: number) => form.currency + ' ' + Math.round(n).toLocaleString('en-US')
    return t('accounts.accountModal.apyProjection', {
      monthly: fmt(yearly / 12),
      yearly: fmt(yearly),
    })
  })()
  const nameInvalid = nameTouched && !form.name.trim()
  const titleEl =
    mode === 'edit' ? (
      t('accounts.accountModal.editTitle')
    ) : step === 'type' ? (
      <button
        type="button"
        className="acct-modal-back"
        onClick={() => setStep(mode === 'add' ? 'quick' : 'details')}
      >
        <span className="acct-modal-back-ic">
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M15 6l-6 6 6 6" />
          </svg>
        </span>
        {t('accounts.accountModal.typeTitle')}
      </button>
    ) : (
      t('accounts.accountModal.addTitle')
    )
  const footer =
    step === 'quick' ? (
      <>
        <Button size="sm" variant="ghost" onClick={() => onClose()} disabled={saving}>
          {t('accounts.accountModal.cancel')}
        </Button>
        <Button
          size="sm"
          variant="primary"
          onClick={() => void submit()}
          disabled={!form.name.trim() || saving}
        >
          {saving ? t('accounts.accountModal.adding') : t('accounts.accountModal.addTitle')}
        </Button>
      </>
    ) : step === 'details' ? (
      <>
        <span />
        <Button
          size="sm"
          variant="primary"
          onClick={() => void submit()}
          disabled={!form.name.trim() || saving}
        >
          {saving ? t('accounts.accountModal.saving') : t('accounts.accountModal.saveChanges')}
        </Button>
      </>
    ) : undefined

  return (
    <>
      <Modal
        open={open}
        onClose={() => {
          if (!saving) onClose()
        }}
        size={step === 'quick' ? 'md' : 'xl'}
        title={titleEl}
        footer={footer}
        className={step === 'details' ? 'acct-account-modal--edit' : undefined}
      >
        <div
          className={
            step === 'quick'
              ? undefined
              : `acct-wizard${step === 'details' ? ` acct-wizard--edit${scrollbarActive ? ' is-scrolling' : ''}` : ''}`
          }
          onScroll={step === 'details' ? revealEditScrollbar : undefined}
        >
          {step === 'quick' && (
            <div className="acct-quick">
              <FormField
                label={t('accounts.accountModal.name')}
                htmlFor="f-name"
                required
                error={nameInvalid ? t('accounts.accountModal.nameRequired') : undefined}
                reserveMessageSpace
              >
                <TextField
                  id="f-name"
                  autoFocus
                  value={form.name}
                  placeholder={t('accounts.accountModal.namePlaceholderQuick')}
                  onChange={(e) => set('name', e.target.value)}
                  onBlur={() => setNameTouched(true)}
                />
              </FormField>
              <FormField
                label={t('accounts.accountModal.accountType')}
                required
                reserveMessageSpace
              >
                <button
                  type="button"
                  className="acct-type-chosen"
                  onClick={() => {
                    setTypeQ('')
                    setStep('type')
                  }}
                  aria-label={t('accounts.accountModal.typeChangeAria', {
                    type: TYPE_LABELS[form.type],
                  })}
                >
                  <span className="ti">
                    <AccIcon name={ICON[form.type]} size={18} />
                  </span>
                  <span className="acct-type-chosen-l">
                    <span className="acct-type-chosen-lbl">{TYPE_LABELS[form.type]}</span>
                    <span className="acct-type-chosen-grp">{TYPE_MEANING[form.type]}</span>
                  </span>
                  <span className="acct-type-chosen-change">
                    <ChevronRight size={16} aria-hidden="true" />
                  </span>
                </button>
              </FormField>
              <FormField
                label={t('accounts.accountModal.currency')}
                htmlFor="f-ccy"
                required
                reserveMessageSpace
              >
                <CurrencyPicker value={form.currency} onChange={(c) => set('currency', c)} />
              </FormField>
              <FormField
                label={
                  isInvestment
                    ? t('accounts.accountModal.totalValue')
                    : isAsset
                      ? t('accounts.accountModal.currentBalance')
                      : t('accounts.accountModal.amountOwed')
                }
                htmlFor="f-balance"
                required
                help={
                  isInvestment
                    ? t('accounts.accountModal.totalValueHelp')
                    : t('accounts.accountModal.balanceHelp')
                }
              >
                <div className="acct-balance-inline">
                  <NumberField
                    id="f-balance"
                    aria-describedby="f-balance-help"
                    value={form.initial}
                    step="any"
                    placeholder="0"
                    onChange={(e) => set('initial', e.target.value)}
                  />
                </div>
              </FormField>
              {saveErr && (
                <div role="alert">
                  <Text size="xs" tone="bad">
                    {saveErr}
                  </Text>
                </div>
              )}
            </div>
          )}
          {/* Account type REPLACES the form, with a back arrow in the title — same dialog, same
          frame (see `.acct-wizard`), so choosing a type never resizes the window. */}
          {step === 'type' && (
            <div className="acct-form">
              <div className="full">
                <div className="acct-typesearch">
                  <svg
                    className="acct-typesearch-ic"
                    width="15"
                    height="15"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                  >
                    <circle cx="11" cy="11" r="7" />
                    <path d="M21 21l-4-4" />
                  </svg>
                  <input
                    className="acct-typesearch-in"
                    autoFocus
                    placeholder={t('accounts.accountModal.typeSearchPlaceholder')}
                    value={typeQ}
                    onChange={(e) => setTypeQ(e.target.value)}
                  />
                </div>
                <div className="acct-typepick">
                  {(() => {
                    const q = typeQ.trim().toLowerCase()
                    const rows = TYPE_ROWS.filter(
                      ({ t, lbl, meaning }) =>
                        !q ||
                        lbl.toLowerCase().includes(q) ||
                        meaning.toLowerCase().includes(q) ||
                        (TYPE_ALIASES[t] ?? '').includes(q),
                    )
                    if (!rows.length)
                      return (
                        <div className="acct-typesearch-empty">
                          {t('accounts.accountModal.typeNoMatch', { query: typeQ })}
                        </div>
                      )
                    return rows.map(({ t, ic, lbl, meaning }) => (
                      <button
                        key={t}
                        type="button"
                        className={`acct-type${form.type === t ? ' on' : ''}`}
                        onClick={() => pickType(t)}
                      >
                        <span className="ti">
                          <AccIcon name={ic} size={18} />
                        </span>
                        <span className="acct-type-txt">
                          <span className="acct-type-lbl">{lbl}</span>
                          <span className="acct-type-meaning">{meaning}</span>
                        </span>
                      </button>
                    ))
                  })()}
                </div>
              </div>
            </div>
          )}
          {step === 'details' && (
            <div className="acct-form2">
              <div className="acct-layout">
                <div className="acct-identity-header">
                  <div className="acct-avatar-row">
                    <div
                      className="acct-avatar"
                      style={{
                        color: TYPE_COLOR[form.type],
                        background: `color-mix(in srgb, ${TYPE_COLOR[form.type]} 12%, var(--surface))`,
                        borderColor: `color-mix(in srgb, ${TYPE_COLOR[form.type]} 30%, var(--line))`,
                      }}
                    >
                      <AccIcon name={ICON[form.type]} size={24} />
                    </div>
                    <div
                      className="acct-identity-meta"
                      aria-label={t('accounts.accountModal.identityAria', {
                        type: TYPE_LABELS[form.type],
                        currency: form.currency,
                      })}
                    >
                      <span>{TYPE_LABELS[form.type]}</span>
                      <span>{form.currency}</span>
                    </div>
                  </div>
                  <div className="acct-identity-fields">
                    <FormField
                      label={t('accounts.accountModal.name')}
                      htmlFor="f-name"
                      required
                      error={nameInvalid ? t('accounts.accountModal.nameRequired') : undefined}
                      reserveMessageSpace
                    >
                      <TextField
                        id="f-name"
                        autoFocus={mode !== 'edit'}
                        value={form.name}
                        placeholder={t('accounts.accountModal.namePlaceholder')}
                        onChange={(e) => set('name', e.target.value)}
                        onBlur={() => setNameTouched(true)}
                      />
                    </FormField>
                    {saveErr && (
                      <div role="alert">
                        <Text size="xs" tone="bad">
                          {saveErr}
                        </Text>
                      </div>
                    )}
                  </div>
                </div>

                <div className="acct-form-main">
                  <section>
                    <div className="acct-grid">
                      <FormField
                        label={t('accounts.accountModal.institution')}
                        help={t('accounts.accountModal.institutionHelp')}
                        htmlFor="f-inst"
                      >
                        <InstitutionPicker
                          id="f-inst"
                          value={form.institution}
                          onChange={(v) => set('institution', v)}
                          options={institutionOptions}
                          onManage={
                            onRenameInstitution && onDeleteInstitution
                              ? () => setManageInstitutions(true)
                              : undefined
                          }
                        />
                      </FormField>
                    </div>
                  </section>
                  <section>
                    <FormField
                      label={t('accounts.accountModal.note')}
                      htmlFor="f-note"
                      help={t('accounts.accountModal.noteHelp')}
                    >
                      <textarea
                        id="f-note"
                        className="ui-textarea acct-note-area"
                        rows={3}
                        value={form.note}
                        placeholder={t('accounts.accountModal.notePlaceholder')}
                        onChange={(e) => set('note', e.target.value)}
                      />
                    </FormField>
                  </section>
                  <section>
                    <div className="acct-section-label">
                      {t('accounts.accountModal.accountDetails')}
                    </div>
                    <FormField
                      label={t('accounts.accountModal.lastFour')}
                      help={t('accounts.accountModal.lastFourHelp')}
                      htmlFor="f-l4"
                    >
                      <TextField
                        id="f-l4"
                        value={form.lastFour}
                        placeholder="1234"
                        maxLength={4}
                        onChange={(e) => set('lastFour', e.target.value.replace(/\D/g, ''))}
                      />
                    </FormField>
                  </section>
                  {/* The opening lives on the Starting Balance transaction, so it is REPORTED
                  here, not edited here — one number, one place to change it. Create asks for
                  it on its own step instead. */}
                  {isCredit && (
                    <section>
                      <div className="acct-section-label">
                        {t('accounts.accountModal.creditDetails')}
                      </div>
                      <div className="acct-grid acct-grid--2">
                        <FormField label={t('accounts.accountModal.apr')} htmlFor="f-apr">
                          <TextField
                            id="f-apr"
                            inputMode="decimal"
                            value={form.apr}
                            placeholder="3.5"
                            onChange={(e) => set('apr', e.target.value)}
                          />
                        </FormField>
                        <FormField
                          label={t('accounts.accountModal.creditLimit')}
                          htmlFor="f-limit"
                          help={t('accounts.accountModal.creditLimitHelp')}
                        >
                          <TextField
                            id="f-limit"
                            inputMode="decimal"
                            value={form.creditLimit}
                            placeholder="10,000"
                            onChange={(e) => set('creditLimit', e.target.value)}
                          />
                        </FormField>
                        <FormField
                          label={t('accounts.accountModal.closeDay')}
                          htmlFor="f-close"
                          help={t('accounts.accountModal.closeDayHelp')}
                        >
                          <NumberField
                            id="f-close"
                            value={form.closeDay}
                            min={1}
                            max={31}
                            placeholder="25"
                            onChange={(e) => set('closeDay', e.target.value)}
                          />
                        </FormField>
                        <FormField
                          label={t('accounts.accountModal.dueDay')}
                          htmlFor="f-due"
                          help={t('accounts.accountModal.dueDayHelp')}
                        >
                          <NumberField
                            id="f-due"
                            value={form.dueDay}
                            min={1}
                            max={31}
                            placeholder="15"
                            onChange={(e) => set('dueDay', e.target.value)}
                          />
                        </FormField>
                      </div>
                    </section>
                  )}

                  {isLoan && (
                    <section>
                      <div className="acct-section-label">
                        {t('accounts.accountModal.loanDetails')}
                      </div>
                      <div className="acct-grid acct-grid--2">
                        <FormField label={t('accounts.accountModal.apr')} htmlFor="f-apr">
                          <TextField
                            id="f-apr"
                            inputMode="decimal"
                            value={form.apr}
                            placeholder="3.5"
                            onChange={(e) => set('apr', e.target.value)}
                          />
                        </FormField>
                        <FormField
                          label={t('accounts.accountModal.principal')}
                          htmlFor="f-principal"
                          help={t('accounts.accountModal.principalHelp')}
                        >
                          <TextField
                            id="f-principal"
                            inputMode="decimal"
                            value={form.principal}
                            placeholder="650,000"
                            onChange={(e) => set('principal', e.target.value)}
                          />
                        </FormField>
                        <FormField
                          label={t('accounts.accountModal.payoffDate')}
                          htmlFor="f-payoff"
                          help={t('accounts.accountModal.payoffDateHelp')}
                        >
                          <DateField
                            id="f-payoff"
                            className="acct-date-input"
                            value={form.payoffDate}
                            onChange={(e) => set('payoffDate', e.target.value)}
                          />
                        </FormField>
                        <FormField
                          label={t('accounts.accountModal.minPayment')}
                          htmlFor="f-minpay"
                          help={t('accounts.accountModal.minPaymentHelp')}
                        >
                          <TextField
                            id="f-minpay"
                            inputMode="decimal"
                            value={form.minPayment}
                            placeholder="2,400"
                            onChange={(e) => set('minPayment', e.target.value)}
                          />
                        </FormField>
                      </div>
                    </section>
                  )}

                  {isYield && (
                    <section>
                      <div className="acct-grid acct-grid--2">
                        <FormField label={t('accounts.accountModal.apy')} htmlFor="f-apy">
                          <TextField
                            id="f-apy"
                            inputMode="decimal"
                            value={form.apy}
                            placeholder="3.5"
                            onChange={(e) => set('apy', e.target.value)}
                          />
                          {apyProjection && (
                            <div className="acct-resolved good">{apyProjection}</div>
                          )}
                        </FormField>
                      </div>
                    </section>
                  )}

                  {mode === 'edit' && account && (
                    <section>
                      <div className="acct-section-label">
                        {t('accounts.accountModal.linkedTo')}
                      </div>
                      <Stack gap="--space-2">
                        {externalIds.map((entry, i) => (
                          <div key={`${entry.source}:${entry.ref}`} className="acct-link-row">
                            <Link2 size={16} strokeWidth={1.75} aria-hidden="true" />
                            <div className="acct-link-main">
                              <div className="acct-link-name">
                                {entry.name}
                                {entry.mask ? ` ••${entry.mask}` : ''}
                              </div>
                              <div className="acct-link-sub">
                                {confirmUnlink === i
                                  ? t(
                                      valuation?.source === 'total'
                                        ? 'accounts.accountModal.unlinkConfirmTotal'
                                        : 'accounts.accountModal.unlinkConfirm',
                                      { provider: entry.providerLabel ?? '' },
                                    )
                                  : entry.linkedAt
                                    ? t('accounts.accountModal.throughLinked', {
                                        provider: entry.providerLabel ?? '',
                                        date: fDate(new Date(entry.linkedAt)),
                                      })
                                    : t('accounts.accountModal.through', {
                                        provider: entry.providerLabel ?? '',
                                      })}
                              </div>
                            </div>
                            {confirmUnlink === i ? (
                              <>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => setConfirmUnlink(null)}
                                >
                                  {t('accounts.accountModal.cancel')}
                                </Button>
                                <Button
                                  size="sm"
                                  variant="danger"
                                  loading={unlinkingIdx === i}
                                  onClick={() => {
                                    setConfirmUnlink(null)
                                    void unlink(i)
                                  }}
                                >
                                  {t('accounts.accountModal.unlink')}
                                </Button>
                              </>
                            ) : (
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => setConfirmUnlink(i)}
                              >
                                {t('accounts.accountModal.unlink')}
                              </Button>
                            )}
                          </div>
                        ))}
                        {unlinkErr && (
                          <Text size="xs" tone="bad">
                            {unlinkErr}
                          </Text>
                        )}
                        <div>
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => setLinkingBank(true)}
                          >
                            {externalIds.length
                              ? t('accounts.accountModal.linkAnother')
                              : t('accounts.accountModal.linkFirst')}
                          </Button>
                        </div>
                      </Stack>
                      {linkingBank && (
                        <LinkBankAccountDialog
                          account={{ ...account, externalIds }}
                          onClose={() => setLinkingBank(false)}
                          onLinked={(link) => setExternalIds((ids) => [...ids, link])}
                          onConnectBank={() => {
                            setLinkingBank(false)
                            if (router) void router.navigate({ to: '/connectors' as never })
                            else window.location.assign('/connectors')
                          }}
                        />
                      )}
                    </section>
                  )}
                  {valuation && account && (
                    <ValueSourceSection
                      account={account}
                      valuation={valuation}
                      value={valueSource}
                      preview={switchPreview}
                      keepAsCash={keepAsCash}
                      onKeepAsCash={setKeepAsCash}
                      money={money}
                      onChange={(next) => {
                        setValueSource(next)
                        setSwitchPreview(null)
                        setKeepAsCash(null)
                        if (next !== valuation.source)
                          void fetchSwitchPreview(account.id, next).then(setSwitchPreview)
                      }}
                    />
                  )}
                  {mode === 'edit' && (
                    <div className="acct-opening-compact">
                      <span className="acct-opening-label">
                        {t('accounts.accountModal.startingBalance')}
                      </span>
                      <span className="acct-opening-amt">
                        {form.currency}{' '}
                        {Math.abs(account?.initialBalance ?? 0).toLocaleString('en-US', {
                          maximumFractionDigits: 2,
                        })}
                        {!isAsset && (account?.initialBalance ?? 0) !== 0
                          ? ` ${t('accounts.accountModal.owed')}`
                          : ''}
                      </span>
                      <span className="acct-opening-meta">
                        {form.asOf
                          ? t('accounts.accountModal.asOf', {
                              date: fDate(form.asOf, 'short', 'always'),
                            })
                          : t('accounts.accountModal.trackedFromFirst')}
                      </span>
                      {onEditOpening && (
                        <button type="button" className="acct-opening-link" onClick={onEditOpening}>
                          {t('accounts.accountModal.open')}
                        </button>
                      )}
                      <span className="acct-opening-explanation">
                        {t('accounts.accountModal.startingExplanation')}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </Modal>
      {onRenameInstitution && onDeleteInstitution && (
        <InstitutionManager
          open={manageInstitutions}
          institutions={institutionOptions}
          onClose={() => setManageInstitutions(false)}
          onRename={onRenameInstitution}
          onDelete={onDeleteInstitution}
          onRenamed={(previous, renamed) => {
            if (form.institution.trim().toLowerCase() === previous.name.toLowerCase()) {
              set('institution', renamed.name)
            }
          }}
          onDeleted={(result) => {
            const deleted = institutionOptions.find((institution) => institution.id === result.id)
            if (deleted && form.institution.trim().toLowerCase() === deleted.name.toLowerCase()) {
              set('institution', '')
            }
          }}
        />
      )}
    </>
  )
}

interface SwitchPreview {
  holdings: number
  untracked: number
  total: number
  /** The balance is big enough that only the owner can say whether it is cash. */
  needs_choice?: boolean
  /** What clearing it would book — until the owner says it is cash. */
  adjustment: number
  value_after: number
}

/** What switching the value source would do — the server's figures, nothing written. */
async function fetchSwitchPreview(id: string, to: ValueSource): Promise<SwitchPreview | null> {
  try {
    const res = await authFetch(`/api/accounts/${id}/value-switch?to=${to}`)
    return res.ok ? ((await res.json()) as SwitchPreview) : null
  } catch {
    return null
  }
}

interface ValueSourceSectionProps {
  account: Account
  valuation: NonNullable<Account['valuation']>
  value: ValueSource
  preview: SwitchPreview | null
  keepAsCash: boolean | null
  onKeepAsCash: (next: boolean) => void
  money: (n: number) => string
  onChange: (next: ValueSource) => void
}

/** "Value this account by": Brokerage total or Live holdings (ADR 2026-11-10). */
function ValueSourceSection({
  account,
  valuation,
  value,
  preview,
  keepAsCash,
  onKeepAsCash,
  money,
  onChange,
}: ValueSourceSectionProps) {
  const t = useT()
  const syncing = !!valuation.sync && valuation.linkStatus === 'connected'
  const waiting = isWaiting(valuation)
  const siblings = valuation.siblings
  return (
    <section>
      <div className="acct-section-label">{t('accounts.accountModal.valueBy')}</div>
      <Stack gap="--space-2">
        <RadioGroup
          name={`acct-src-${account.id}`}
          ariaLabel={t('accounts.accountModal.valueBy')}
          value={value}
          onChange={(next) => onChange(next as ValueSource)}
          disabled={waiting}
          options={[
            {
              value: 'total',
              label: t('accounts.accountModal.brokerageTotal'),
              description: syncing
                ? t('accounts.accountModal.brokerageTotalSynced', { provider: valuation.provider })
                : t('accounts.accountModal.brokerageTotalHelp'),
            },
            {
              value: 'holdings',
              label: t('accounts.accountModal.liveHoldings'),
              description: t('accounts.accountModal.liveHoldingsHelp'),
            },
          ]}
        />
        {valuation.sync && siblings.length > 0 && value === 'total' && (
          <Text size="xs" tone="bad">
            {t('accounts.accountModal.countedTwice', {
              what:
                siblings.length === 1
                  ? (siblings[0] ?? '')
                  : t('accounts.accountModal.otherAccounts', { count: siblings.length }),
            })}
          </Text>
        )}
        {waiting && (
          <Text size="xs" tone="faint">
            {t('accounts.accountModal.chooseLater')}
          </Text>
        )}
        {value !== valuation.source && preview && !preview.needs_choice && (
          <Text size="xs" tone="faint">
            {value === 'total'
              ? syncing
                ? t('accounts.accountModal.switchToTotalSynced', {
                    amount: money(preview.total),
                    provider: valuation.provider,
                  })
                : t('accounts.accountModal.switchToTotal', { amount: money(preview.total) })
              : preview.untracked !== 0
                ? t('accounts.accountModal.untrackedAsCash', { amount: money(preview.untracked) })
                : t('accounts.accountModal.valueStays', { amount: money(preview.total) })}
          </Text>
        )}
        {value === 'holdings' && value !== valuation.source && preview?.needs_choice && (
          <Stack gap="--space-1">
            <Text size="xs">
              {t('accounts.accountModal.untrackedQuestion', { amount: money(preview.untracked) })}
            </Text>
            <RadioGroup
              name={`acct-keep-${account.id}`}
              ariaLabel={t('accounts.accountModal.untrackedAria')}
              value={keepAsCash === null ? '' : keepAsCash ? 'cash' : 'clear'}
              onChange={(next) => onKeepAsCash(next === 'cash')}
              options={[
                {
                  value: 'cash',
                  label: t('accounts.accountModal.cash'),
                  description: t('accounts.accountModal.cashHelp', {
                    amount: money(preview.total),
                  }),
                },
                {
                  value: 'clear',
                  label: t('accounts.accountModal.notAddedYet'),
                  description: t('accounts.accountModal.notAddedYetHelp', {
                    amount: money(preview.value_after),
                  }),
                },
              ]}
            />
          </Stack>
        )}
      </Stack>
    </section>
  )
}

/** The server's own reason for refusing a save — callers throw the response body, whose
 *  `detail` says what was wrong (an exchange rate it can't get, a name already taken). A
 *  generic "check the details" hid it while the details were fine. */
function serverReason(err: unknown): string | null {
  const text = err instanceof Error ? err.message : ''
  try {
    const detail = (JSON.parse(text) as { detail?: unknown }).detail
    if (typeof detail === 'string' && detail.trim()) return detail.trim()
    const message = (detail as { message?: unknown } | null)?.message
    if (typeof message === 'string' && message.trim()) return message.trim()
  } catch {
    // not a JSON body
  }
  return null
}
