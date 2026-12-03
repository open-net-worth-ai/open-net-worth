import { useEffect, useMemo, useState } from 'react'
import {
  Modal,
  FormField,
  NumberField,
  TextField,
  TextArea,
  Select,
  Stack,
  Cluster,
  Button,
  ErrorState,
  SegmentedControl,
} from '../../ui'
import { authFetch } from '../../../api/client'
import { openOption, DuplicateOptionError } from '../../../api/options'
import {
  STRATEGY_PRESETS,
  deriveFromPreset,
  totalPremium,
  cspCollateral,
  validateDraft,
  draftToPayload,
  type StrategyPreset,
  type OpenOptionDraft,
} from './optionForm'
import { ACCOUNTS_KEY, fetchJson } from '../../../hooks/serverState'
import { fetchCachedQuery } from '../../../state/queryCache'
import { useT } from '../../../i18n'

interface Props {
  onClose: () => void
  onDone: () => void
}

interface AccountLite {
  id: string
  name: string
  kind: string
  archived?: boolean
}

interface InstrumentLite {
  id: string
  symbol: string
  name?: string
  quote_currency?: string
}

function toLocalISODate(): string {
  const dt = new Date()
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`
}

export function RecordOptionModal({ onClose, onDone }: Props) {
  const t = useT()
  const [accounts, setAccounts] = useState<AccountLite[]>([])
  const [instruments, setInstruments] = useState<InstrumentLite[]>([])
  const [preset, setPreset] = useState<StrategyPreset>('covered_call')
  const [optionType, setOptionType] = useState<'call' | 'put'>('call')
  const [side, setSide] = useState<'long' | 'short'>('short')
  const [underlyingId, setUnderlyingId] = useState('')
  const [accountId, setAccountId] = useState('')
  const [strike, setStrike] = useState('')
  const [expiry, setExpiry] = useState('')
  const [contracts, setContracts] = useState('1')
  const [multiplier, setMultiplier] = useState('100')
  const [premiumPerShare, setPremiumPerShare] = useState('')
  const [premiumCurrency, setPremiumCurrency] = useState('')
  const [openDate, setOpenDate] = useState(toLocalISODate())
  const [premiumAccountId, setPremiumAccountId] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [duplicate, setDuplicate] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    fetchCachedQuery<AccountLite[]>(ACCOUNTS_KEY, () => fetchJson<AccountLite[]>(ACCOUNTS_KEY))
      .then((rows) => setAccounts(rows.filter((a) => a.kind === 'asset' && !a.archived)))
      .catch(() => setAccounts([]))
    authFetch('/api/instruments')
      .then((r) => (r.ok ? r.json() : []))
      .then((rows: InstrumentLite[]) => setInstruments(rows))
      .catch(() => setInstruments([]))
  }, [])

  const derived = deriveFromPreset(preset)
  const effType = derived?.option_type ?? optionType
  const effSide = derived?.side ?? side
  const selectedInstrument = useMemo(
    () => instruments.find((i) => i.id === underlyingId),
    [instruments, underlyingId],
  )
  const effCurrency = premiumCurrency || selectedInstrument?.quote_currency || 'USD'

  const draft: OpenOptionDraft = {
    underlying_instrument_id: underlyingId,
    account_id: accountId,
    option_type: effType,
    side: effSide,
    strike,
    expiry,
    contracts,
    multiplier,
    premium_per_share: premiumPerShare,
    premium_currency: effCurrency,
    open_date: openDate,
    strategy_tag: derived?.strategy_tag ?? 'custom',
    premium_account_id: premiumAccountId,
    note,
  }

  const premiumTotal = totalPremium(
    Number(contracts) || 0,
    Number(multiplier) || 0,
    Number(premiumPerShare) || 0,
  )
  const collateral =
    preset === 'csp'
      ? cspCollateral(Number(strike) || 0, Number(contracts) || 0, Number(multiplier) || 0)
      : null

  async function submit(allowDuplicate: boolean) {
    const validation = validateDraft(draft)
    if (validation) {
      setError(validation)
      return
    }
    setSubmitting(true)
    setError(null)
    setDuplicate(false)
    try {
      await openOption(draftToPayload({ ...draft, allow_duplicate: allowDuplicate }))
      onDone()
    } catch (e) {
      setDuplicate(e instanceof DuplicateOptionError)
      setError(e instanceof Error ? e.message : t('investments.recordOptionModal.recordFailed'))
      setSubmitting(false)
    }
  }

  const footer = (
    <Cluster gap="--space-3" justify="between">
      <Button variant="ghost" onClick={onClose} disabled={submitting}>
        {t('investments.recordOptionModal.cancel')}
      </Button>
      <Cluster gap="--space-2">
        {duplicate && (
          <Button variant="secondary" onClick={() => void submit(true)} disabled={submitting}>
            {t('investments.recordOptionModal.recordAnyway')}
          </Button>
        )}
        <Button variant="primary" onClick={() => void submit(false)} loading={submitting}>
          {t('investments.recordOptionModal.recordOption')}
        </Button>
      </Cluster>
    </Cluster>
  )

  return (
    <Modal
      open
      onClose={onClose}
      title={t('investments.recordOptionModal.recordOption')}
      size="lg"
      footer={footer}
    >
      <Stack gap="--space-4">
        <FormField label={t('investments.recordOptionModal.strategy')} htmlFor="opt-preset">
          <Select
            id="opt-preset"
            value={preset}
            onChange={(e) => setPreset(e.target.value as StrategyPreset)}
            options={STRATEGY_PRESETS.map((p) => ({ value: p.value, label: t(p.labelKey) }))}
            data-autofocus
          />
        </FormField>

        {preset === 'custom' && (
          <Cluster gap="--space-4">
            <FormField label={t('investments.recordOptionModal.type')}>
              <SegmentedControl
                ariaLabel={t('investments.recordOptionModal.optionType')}
                options={[
                  { value: 'call', label: t('investments.recordOptionModal.call') },
                  { value: 'put', label: t('investments.recordOptionModal.put') },
                ]}
                value={optionType}
                onChange={setOptionType}
              />
            </FormField>
            <FormField
              label={t('investments.recordOptionModal.side')}
              help={t('investments.recordOptionModal.sideHelp')}
            >
              <SegmentedControl
                ariaLabel={t('investments.recordOptionModal.side')}
                options={[
                  { value: 'long', label: t('investments.recordOptionModal.long') },
                  { value: 'short', label: t('investments.recordOptionModal.short') },
                ]}
                value={side}
                onChange={setSide}
              />
            </FormField>
          </Cluster>
        )}

        <FormField
          label={t('investments.recordOptionModal.underlying')}
          htmlFor="opt-underlying"
          required
        >
          <Select
            id="opt-underlying"
            value={underlyingId}
            onChange={(e) => setUnderlyingId(e.target.value)}
            options={[
              { value: '', label: t('investments.recordOptionModal.selectInstrument') },
              ...instruments.map((i) => ({
                value: i.id,
                label: i.name ? `${i.symbol} — ${i.name}` : i.symbol,
              })),
            ]}
          />
        </FormField>

        <FormField
          label={t('investments.recordOptionModal.account')}
          htmlFor="opt-account"
          required
          help={t('investments.recordOptionModal.accountHelp')}
        >
          <Select
            id="opt-account"
            value={accountId}
            onChange={(e) => setAccountId(e.target.value)}
            options={[
              { value: '', label: t('investments.recordOptionModal.selectAccount') },
              ...accounts.map((a) => ({ value: a.id, label: a.name })),
            ]}
          />
        </FormField>

        <Cluster gap="--space-4">
          <FormField
            label={t('investments.recordOptionModal.strike')}
            htmlFor="opt-strike"
            required
          >
            <NumberField
              id="opt-strike"
              min={0}
              step="any"
              value={strike}
              onChange={(e) => setStrike(e.target.value)}
            />
          </FormField>
          <FormField
            label={t('investments.recordOptionModal.expiry')}
            htmlFor="opt-expiry"
            required
          >
            <TextField
              id="opt-expiry"
              type="date"
              value={expiry}
              onChange={(e) => setExpiry(e.target.value)}
            />
          </FormField>
          <FormField
            label={t('investments.recordOptionModal.contracts')}
            htmlFor="opt-contracts"
            required
          >
            <NumberField
              id="opt-contracts"
              min={0}
              step="any"
              value={contracts}
              onChange={(e) => setContracts(e.target.value)}
            />
          </FormField>
          <FormField
            label={t('investments.recordOptionModal.multiplier')}
            htmlFor="opt-multiplier"
            help={t('investments.recordOptionModal.multiplierHelp')}
          >
            <NumberField
              id="opt-multiplier"
              min={1}
              step={1}
              value={multiplier}
              onChange={(e) => setMultiplier(e.target.value)}
            />
          </FormField>
        </Cluster>

        <Cluster gap="--space-4">
          <FormField
            label={t('investments.recordOptionModal.premiumPerShare')}
            htmlFor="opt-premium"
            help={t('investments.recordOptionModal.premiumHelp')}
          >
            <NumberField
              id="opt-premium"
              min={0}
              step="any"
              value={premiumPerShare}
              onChange={(e) => setPremiumPerShare(e.target.value)}
            />
          </FormField>
          <FormField label={t('investments.recordOptionModal.currency')} htmlFor="opt-ccy">
            <TextField
              id="opt-ccy"
              value={effCurrency}
              onChange={(e) => setPremiumCurrency(e.target.value.toUpperCase())}
            />
          </FormField>
          <FormField label={t('investments.recordOptionModal.openDate')} htmlFor="opt-open-date">
            <TextField
              id="opt-open-date"
              type="date"
              value={openDate}
              onChange={(e) => setOpenDate(e.target.value)}
            />
          </FormField>
        </Cluster>

        <FormField
          label={t('investments.recordOptionModal.bookCashLeg')}
          htmlFor="opt-premium-account"
          help={
            effSide === 'short'
              ? t('investments.recordOptionModal.cashLegShortHelp')
              : t('investments.recordOptionModal.cashLegLongHelp')
          }
        >
          <Select
            id="opt-premium-account"
            value={premiumAccountId}
            onChange={(e) => setPremiumAccountId(e.target.value)}
            options={[
              { value: '', label: t('investments.recordOptionModal.noCashLeg') },
              ...accounts.map((a) => ({ value: a.id, label: a.name })),
            ]}
          />
        </FormField>

        <FormField label={t('investments.recordOptionModal.note')} htmlFor="opt-note">
          <TextArea id="opt-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
        </FormField>

        <p className="opt-form-preview">
          {t('investments.recordOptionModal.totalPremium')}{' '}
          <b>
            {premiumTotal.toLocaleString()} {effCurrency}
          </b>
          {collateral != null && collateral > 0 && (
            <>
              {' • '}
              {t('investments.recordOptionModal.cspCollateral')}{' '}
              <b>
                {collateral.toLocaleString()} {effCurrency}
              </b>
            </>
          )}
        </p>

        {error && <ErrorState message={error} />}
      </Stack>
    </Modal>
  )
}
