import { LuciusMark } from '../../../ui/LuciusMark'
import { useEffect, useState } from 'react'
import type {
  GrantCreate,
  GrantType,
  TaxEvent,
  TrancheInput,
  TrancheKind,
} from '../../../types/equity'
import {
  Modal,
  FormField,
  NumberField,
  TextField,
  Select,
  Stack,
  Cluster,
  Button,
  Text,
  ErrorState,
  SegmentedControl,
} from '../../ui'
import { authFetch } from '../../../api/client'
import { fDate } from '../../../utils/format'
import { eqLuciusParse, eqGenSchedule, countParsedFields } from './scheduleGen'
import type { Frequency, GeneratedTranche } from './scheduleGen'
import { ACCOUNTS_KEY, fetchJson } from '../../../hooks/serverState'
import { fetchCachedQuery } from '../../../state/queryCache'
import { X, Plus, ChevronDown, ChevronRight } from '../../../ui/icons'
import { useT } from '../../../i18n'

interface Props {
  onClose: () => void
  onDone: () => void
}

interface AccountLite {
  id: string
  name: string
  kind: string
}

interface InstrumentLite {
  id: string
  symbol: string
  quote_currency?: string
}

interface TrancheRow extends TrancheInput {
  _key: number
}

function toLocalISODate(): string {
  const dt = new Date()
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`
}

let _key = 0
function nextKey() {
  return ++_key
}

function emptyTranche(): TrancheRow {
  return { _key: nextKey(), vest_date: '', units: 0, kind: 'time' }
}

// ESOW is functionally an RSU-equivalent on the backend schema (both are kind="rsu").
// We surface "ESOW" as a display-only label and send "rsu" to the API.
function grantTypeApiValue(uiValue: string): GrantType {
  if (uiValue === 'ltip') return 'ltip'
  return 'rsu' // 'rsu' and 'esow' both map to 'rsu'
}

const NEW_ACCOUNT_SENTINEL = '__new__'

type Mode = 'schedule' | 'manual'

export function AddGrantModal({ onClose, onDone }: Props) {
  const tr = useT()
  const [symbol, setSymbol] = useState('')
  const [instrumentId, setInstrumentId] = useState<string | null>(null)
  const [symbolError, setSymbolError] = useState<string | null>(null)
  const [grantDate, setGrantDate] = useState(toLocalISODate())
  const [grantPricePerUnit, setGrantPricePerUnit] = useState<number | null>(null)
  const [grantTypeUi, setGrantTypeUi] = useState('rsu')
  const [taxEvent, setTaxEvent] = useState<TaxEvent>('at_vest')
  // Opt-in: most plans deliver shares the moment they vest, so this defaults off.
  const [releaseRequired, setReleaseRequired] = useState(false)
  // '' = no selection (required), NEW_ACCOUNT_SENTINEL = user wants to type a new name
  const [accountId, setAccountId] = useState('')
  const [newAccountName, setNewAccountName] = useState('')
  const [tranches, setTranches] = useState<TrancheRow[]>([emptyTranche()])

  // Grant text paste-box state
  const [pasteText, setPasteText] = useState('')
  const [parsedNote, setParsedNote] = useState<{ text: string; failed: boolean } | null>(null)

  // Mode: schedule generator vs manual entry
  const [mode, setMode] = useState<Mode>('schedule')

  // Schedule generator inputs
  const [schedTotalUnits, setSchedTotalUnits] = useState('')
  const [schedFreq, setSchedFreq] = useState<Frequency>('quarterly')
  const [schedYears, setSchedYears] = useState('')
  const [schedFirstVest, setSchedFirstVest] = useState('')
  const [schedPreviewOpen, setSchedPreviewOpen] = useState(false)

  // Advanced disclosure
  const [advancedOpen, setAdvancedOpen] = useState(false)

  const [accounts, setAccounts] = useState<AccountLite[]>([])
  const [instruments, setInstruments] = useState<InstrumentLite[]>([])
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Fetch accounts and instruments for selectors.
  useEffect(() => {
    let alive = true
    fetchCachedQuery<AccountLite[]>(ACCOUNTS_KEY, () => fetchJson<AccountLite[]>(ACCOUNTS_KEY))
      .then((data) => {
        if (!alive) return
        setAccounts(data.filter((a) => a.kind === 'asset'))
      })
      .catch(() => {})
    authFetch('/api/instruments')
      .then((r) => (r.ok ? r.json() : Promise.resolve([])))
      .then((data: InstrumentLite[]) => {
        if (!alive) return
        setInstruments(Array.isArray(data) ? data : [])
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [])

  function resolveSymbol(raw: string) {
    const upper = raw.trim().toUpperCase()
    if (!upper) {
      setInstrumentId(null)
      setSymbolError(null)
      return
    }
    const match = instruments.find((i) => i.symbol.toUpperCase() === upper)
    if (match) {
      setInstrumentId(match.id)
      setSymbolError(null)
    } else {
      setInstrumentId(null)
      setSymbolError(tr('equity.addGrant.unknownInstrument'))
    }
  }

  function handleFillFromText() {
    const parsed = eqLuciusParse(pasteText)
    const count = countParsedFields(parsed)
    if (count === 0) {
      setParsedNote({ text: tr('equity.addGrant.parseNone'), failed: true })
      return
    }
    if (parsed.symbol) {
      setSymbol(parsed.symbol)
      resolveSymbol(parsed.symbol)
    }
    if (parsed.totalUnits) setSchedTotalUnits(parsed.totalUnits)
    if (parsed.freq) setSchedFreq(parsed.freq)
    if (parsed.years) setSchedYears(parsed.years)
    if (parsed.firstVest) setSchedFirstVest(parsed.firstVest)
    setParsedNote({ text: tr('equity.addGrant.parsedCount', { count }), failed: false })
  }

  function updateTranche(key: number, patch: Partial<TrancheRow>) {
    setTranches((prev) => prev.map((t) => (t._key === key ? { ...t, ...patch } : t)))
  }

  function addTranche() {
    setTranches((prev) => [...prev, emptyTranche()])
  }

  function removeTranche(key: number) {
    setTranches((prev) => prev.filter((t) => t._key !== key))
  }

  // Generated schedule (live-computed from generator inputs)
  const generatedTranches: GeneratedTranche[] = (() => {
    const total = parseFloat(schedTotalUnits)
    const years = parseFloat(schedYears)
    if (!total || !years || !schedFirstVest) return []
    return eqGenSchedule(total, schedFreq, years, schedFirstVest)
  })()

  const schedSummary =
    generatedTranches.length > 0
      ? tr('equity.addGrant.schedSummary', {
          count: generatedTranches.length,
          min: generatedTranches[0]!.units,
          max: generatedTranches[generatedTranches.length - 1]!.units,
          from: fDate(generatedTranches[0]!.vest_date, 'short', 'always'),
          to: fDate(generatedTranches[generatedTranches.length - 1]!.vest_date, 'short', 'always'),
        })
      : null

  function handleEditManually() {
    if (generatedTranches.length > 0) {
      setTranches(
        generatedTranches.map((t) => ({ ...t, _key: nextKey(), kind: 'time' as TrancheKind })),
      )
    }
    setMode('manual')
  }

  // Which tranche list to use for submission
  const effectiveTranches: TrancheInput[] =
    mode === 'schedule'
      ? generatedTranches.map((t) => ({
          vest_date: t.vest_date,
          units: t.units,
          kind: 'time' as TrancheKind,
        }))
      : tranches.map(({ vest_date, units, kind, condition_note }) => ({
          vest_date,
          units,
          kind,
          condition_note,
        }))

  const totalUnits =
    mode === 'schedule'
      ? generatedTranches.reduce((s, t) => s + t.units, 0)
      : tranches.reduce((sum, t) => sum + (t.units || 0), 0)

  // Account is valid when an existing account is selected OR a new name has been typed.
  const accountChosen =
    (accountId !== '' && accountId !== NEW_ACCOUNT_SENTINEL) ||
    (accountId === NEW_ACCOUNT_SENTINEL && newAccountName.trim().length > 0)

  const scheduleReady =
    mode === 'schedule'
      ? generatedTranches.length > 0
      : tranches.length > 0 &&
        totalUnits > 0 &&
        tranches.every((t) => t.vest_date.length === 10 && t.units > 0)

  const isValid =
    symbol.trim().length > 0 &&
    instrumentId != null &&
    grantDate.length === 10 &&
    scheduleReady &&
    accountChosen

  async function handleSave() {
    if (!isValid || submitting) return
    setSubmitting(true)
    setError(null)

    const accountField: { account_id?: string; account_name?: string } =
      accountId === NEW_ACCOUNT_SENTINEL
        ? { account_name: newAccountName.trim() }
        : { account_id: accountId }

    const body: GrantCreate = {
      instrument_id: instrumentId!,
      total_units: totalUnits,
      grant_date: grantDate,
      type: grantTypeApiValue(grantTypeUi),
      tax_event: taxEvent,
      release_required: releaseRequired,
      tranches: effectiveTranches,
      ...accountField,
      ...(grantPricePerUnit != null ? { grant_price_per_unit: grantPricePerUnit } : {}),
    }

    try {
      const res = await authFetch('/api/equity/grants', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      if (!res.ok) {
        const detail = await res.json().catch(() => ({}))
        throw new Error((detail as { detail?: string }).detail || `HTTP ${res.status}`)
      }
      onDone()
    } catch (err) {
      setError(err instanceof Error ? err.message : tr('equity.editGrant.saveFailed'))
      setSubmitting(false)
    }
  }

  const footer = (
    <Cluster gap="--space-3" justify="between">
      <Button variant="secondary" onClick={onClose} disabled={submitting}>
        {tr('equity.grantForm.cancel')}
      </Button>
      <Button variant="primary" onClick={handleSave} disabled={!isValid || submitting}>
        {submitting ? tr('equity.grantForm.saving') : tr('equity.addGrant.save')}
      </Button>
    </Cluster>
  )

  return (
    <Modal open onClose={onClose} title={tr('equity.addGrant.title')} size="lg" footer={footer}>
      <Stack gap="--space-5">
        {/* ── Grant text paste-box ── */}
        <div className="equity-add-paste">
          <div className="lx-mark lx-mark--sm equity-add-paste__icon" aria-hidden>
            <LuciusMark size="1em" aria-hidden="true" />
          </div>
          <p className="equity-add-paste__heading">{tr('equity.addGrant.pasteHeading')}</p>
          <textarea
            className="equity-add-paste__box"
            placeholder={tr('equity.addGrant.pastePlaceholder')}
            rows={3}
            value={pasteText}
            onChange={(e) => setPasteText(e.target.value)}
            aria-label={tr('equity.addGrant.pasteLabel')}
          />
          <div className="equity-add-paste__foot">
            <Button
              variant="ghost"
              size="sm"
              onClick={handleFillFromText}
              disabled={!pasteText.trim()}
            >
              {tr('equity.addGrant.fillFromText')}
            </Button>
            {parsedNote && (
              <Text as="span" size="sm" tone={parsedNote.failed ? 'faint' : undefined}>
                {parsedNote.text}
              </Text>
            )}
          </div>
        </div>

        <div className="equity-add-or" aria-hidden>
          {tr('equity.addGrant.orManual')}
        </div>

        <FormField
          label={tr('equity.addGrant.instrument')}
          htmlFor="grant-symbol"
          required
          error={symbolError ?? undefined}
        >
          <TextField
            id="grant-symbol"
            placeholder={tr('equity.addGrant.instrumentPlaceholder')}
            value={symbol}
            onChange={(e) => {
              setSymbol(e.target.value)
              setInstrumentId(null)
              setSymbolError(null)
            }}
            onBlur={(e) => resolveSymbol(e.target.value)}
          />
        </FormField>

        {/* ── Mode segmented control ── */}
        <div>
          <Text as="p" size="sm" weight={600} style={{ marginBottom: 'var(--space-2)' }}>
            {tr('equity.addGrant.schedule')}
          </Text>
          <SegmentedControl
            ariaLabel={tr('equity.addGrant.scheduleMode')}
            options={[
              { value: 'schedule', label: tr('equity.addGrant.scheduleGenerator') },
              { value: 'manual', label: tr('equity.addGrant.manualTranches') },
            ]}
            value={mode}
            onChange={(v) => setMode(v as Mode)}
          />
        </div>

        {/* ── Schedule generator ── */}
        {mode === 'schedule' && (
          <div className="equity-sched">
            <Cluster gap="--space-3" align="end" wrap>
              <FormField label={tr('equity.addGrant.totalUnits')} htmlFor="sched-total">
                <NumberField
                  id="sched-total"
                  value={schedTotalUnits}
                  min={1}
                  step={1}
                  onChange={(e) => setSchedTotalUnits(e.target.value)}
                />
              </FormField>
              <FormField label={tr('equity.addGrant.frequency')} htmlFor="sched-freq">
                <Select
                  id="sched-freq"
                  value={schedFreq}
                  onChange={(e) => setSchedFreq(e.target.value as Frequency)}
                  options={[
                    { value: 'monthly', label: tr('equity.addGrant.monthly') },
                    { value: 'quarterly', label: tr('equity.addGrant.quarterly') },
                    { value: 'annual', label: tr('equity.addGrant.annual') },
                  ]}
                />
              </FormField>
              <FormField label={tr('equity.addGrant.overYears')} htmlFor="sched-years">
                <NumberField
                  id="sched-years"
                  value={schedYears}
                  min={1}
                  max={20}
                  step={1}
                  onChange={(e) => setSchedYears(e.target.value)}
                />
              </FormField>
              <FormField label={tr('equity.addGrant.firstVest')} htmlFor="sched-first-vest">
                <TextField
                  id="sched-first-vest"
                  type="date"
                  value={schedFirstVest}
                  onChange={(e) => setSchedFirstVest(e.target.value)}
                />
              </FormField>
            </Cluster>

            {schedSummary && (
              <div className="equity-sched__summary">
                <Text as="span" size="sm" tone="faint">
                  →{' '}
                </Text>
                <Text as="span" size="sm">
                  {schedSummary}
                </Text>
                <Button variant="ghost" size="sm" onClick={() => setSchedPreviewOpen((o) => !o)}>
                  {schedPreviewOpen
                    ? tr('equity.addGrant.hidePreview')
                    : tr('equity.grantForm.preview')}
                </Button>
                <Button variant="ghost" size="sm" onClick={handleEditManually}>
                  {tr('equity.addGrant.editManually')}
                </Button>
              </div>
            )}

            {schedPreviewOpen && generatedTranches.length > 0 && (
              <div className="equity-sched__preview">
                {generatedTranches.map((t, i) => (
                  <div key={i} className="equity-sched__row">
                    <Text as="span" size="sm">
                      {fDate(t.vest_date, 'short', 'always')}
                    </Text>
                    <Text as="span" size="sm" tone="faint">
                      {tr('equity.addGrant.unitsCount', { units: t.units.toLocaleString() })}
                    </Text>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ── Manual tranche editor ── */}
        {mode === 'manual' && (
          <div className="equity-tranches">
            <Text as="h3" size="sm" weight={600} className="equity-tranches__heading">
              {tr('equity.addGrant.tranches')}
            </Text>
            <Stack gap="--space-3">
              {tranches.map((t) => (
                <Cluster key={t._key} gap="--space-2" align="end">
                  <FormField
                    label={tr('equity.grantForm.vestDate')}
                    htmlFor={`tranche-date-${t._key}`}
                  >
                    <TextField
                      id={`tranche-date-${t._key}`}
                      type="date"
                      value={t.vest_date}
                      onChange={(e) => updateTranche(t._key, { vest_date: e.target.value })}
                    />
                  </FormField>
                  <FormField
                    label={tr('equity.markVest.units')}
                    htmlFor={`tranche-units-${t._key}`}
                  >
                    <NumberField
                      id={`tranche-units-${t._key}`}
                      value={t.units || ''}
                      min={1}
                      step={1}
                      onChange={(e) =>
                        updateTranche(t._key, { units: parseFloat(e.target.value) || 0 })
                      }
                    />
                  </FormField>
                  <FormField label={tr('equity.addGrant.kind')} htmlFor={`tranche-kind-${t._key}`}>
                    <Select
                      id={`tranche-kind-${t._key}`}
                      value={t.kind}
                      onChange={(e) =>
                        updateTranche(t._key, { kind: e.target.value as TrancheKind })
                      }
                      options={[
                        { value: 'time', label: tr('equity.addGrant.kindStandard') },
                        { value: 'performance', label: tr('equity.addGrant.kindPerformance') },
                      ]}
                    />
                  </FormField>
                  {tranches.length > 1 && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => removeTranche(t._key)}
                      aria-label={tr('equity.addGrant.removeTranche')}
                    >
                      <X size={14} aria-hidden="true" />
                    </Button>
                  )}
                </Cluster>
              ))}
            </Stack>
            <Button
              variant="ghost"
              size="sm"
              iconLeft={<Plus size={14} aria-hidden="true" />}
              onClick={addTranche}
              className="equity-tranches__add"
            >
              {tr('equity.addGrant.addTranche')}
            </Button>
          </div>
        )}

        {/* ── Advanced disclosure ── */}
        <div className="equity-add-advanced">
          <button
            type="button"
            className="equity-add-advanced__toggle"
            onClick={() => setAdvancedOpen((o) => !o)}
            aria-expanded={advancedOpen}
          >
            <span className="equity-add-advanced__chevron" aria-hidden>
              {advancedOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
            </span>
            {tr('equity.addGrant.advanced')}
          </button>

          {advancedOpen && (
            <Stack gap="--space-4" className="equity-add-advanced__body">
              <FormField label={tr('equity.grantForm.grantDate')} htmlFor="grant-date" required>
                <TextField
                  id="grant-date"
                  type="date"
                  value={grantDate}
                  onChange={(e) => setGrantDate(e.target.value)}
                />
              </FormField>

              <FormField
                label={tr('equity.grantForm.grantPrice')}
                htmlFor="grant-price-per-unit"
                help={tr('equity.grantForm.grantPriceHelp')}
              >
                <TextField
                  id="grant-price-per-unit"
                  type="number"
                  value={grantPricePerUnit ?? ''}
                  min={0}
                  step="any"
                  onChange={(e) => {
                    const v = parseFloat(e.target.value)
                    setGrantPricePerUnit(isNaN(v) ? null : v)
                  }}
                />
              </FormField>

              <FormField label={tr('equity.addGrant.grantType')} htmlFor="grant-type" required>
                <Select
                  id="grant-type"
                  value={grantTypeUi}
                  onChange={(e) => setGrantTypeUi(e.target.value)}
                  options={[
                    { value: 'rsu', label: 'RSU' },
                    { value: 'esow', label: 'ESOW' },
                    { value: 'ltip', label: tr('equity.addGrant.ltip') },
                  ]}
                />
              </FormField>

              <FormField label={tr('equity.grantForm.taxEvent')} htmlFor="grant-tax-event" required>
                <Select
                  id="grant-tax-event"
                  value={taxEvent}
                  onChange={(e) => setTaxEvent(e.target.value as TaxEvent)}
                  options={[
                    { value: 'at_vest', label: tr('equity.grantForm.taxAtVest') },
                    { value: 'deferred', label: tr('equity.grantForm.taxDeferred') },
                  ]}
                />
              </FormField>

              <FormField
                label={tr('equity.grantForm.shareDelivery')}
                htmlFor="grant-release-required"
                help={tr('equity.addGrant.shareDeliveryHelp')}
              >
                <Select
                  id="grant-release-required"
                  value={releaseRequired ? 'delayed' : 'at_vest'}
                  onChange={(e) => setReleaseRequired(e.target.value === 'delayed')}
                  options={[
                    { value: 'at_vest', label: tr('equity.grantForm.sellableAtVest') },
                    { value: 'delayed', label: tr('equity.grantForm.deliveredLater') },
                  ]}
                />
              </FormField>
            </Stack>
          )}
        </div>

        <FormField
          label={tr('equity.grantForm.account')}
          htmlFor="grant-account"
          required
          help={tr('equity.grantForm.accountHelp')}
        >
          <Select
            id="grant-account"
            value={accountId}
            onChange={(e) => {
              setAccountId(e.target.value)
              if (e.target.value !== NEW_ACCOUNT_SENTINEL) setNewAccountName('')
            }}
            options={[
              { value: '', label: tr('equity.grantForm.selectAccount') },
              ...accounts.map((a) => ({ value: a.id, label: a.name })),
              { value: NEW_ACCOUNT_SENTINEL, label: tr('equity.grantForm.newAccount') },
            ]}
          />
          {accountId === NEW_ACCOUNT_SENTINEL && (
            <TextField
              id="grant-new-account-name"
              placeholder={tr('equity.grantForm.newAccountPlaceholder')}
              value={newAccountName}
              onChange={(e) => setNewAccountName(e.target.value)}
              style={{ marginTop: 'var(--space-2)' }}
            />
          )}
        </FormField>

        {error && <ErrorState message={error} />}
      </Stack>
    </Modal>
  )
}
