import { useEffect, useState } from 'react'
import type { Grant, Tranche, FmvPrefill, VestApply, VestResult } from '../../../types/equity'
import {
  Modal,
  FormField,
  NumberField,
  TextField,
  Select,
  Stack,
  Cluster,
  Badge,
  Button,
  Text,
  Loading,
  ErrorState,
} from '../../ui'
import { authFetch } from '../../../api/client'
import { fCurrency, fDate } from '../../../utils/format'
import { useT } from '../../../i18n'

interface Props {
  grant: Grant
  tranche: Tranche
  onClose: () => void
  onDone: () => void
}

type ModalPhase = 'form' | 'success' | 'error'

export function MarkVestModal({ grant, tranche, onClose, onDone }: Props) {
  const t = useT()
  const [units, setUnits] = useState(String(tranche.units))
  const [fmvPerUnit, setFmvPerUnit] = useState('')
  const [fmvCurrency, setFmvCurrency] = useState(grant.currency || 'SGD')
  const [vestDate, setVestDate] = useState(tranche.vest_date)
  // Price paid per unit — 0 for RSUs; non-zero for ESPP/discounted purchases.
  const [pricePaid, setPricePaid] = useState('0')
  // Only collected for grants that deliver shares after vest; optional and never guessed.
  const [expectedRelease, setExpectedRelease] = useState('')
  const [fmvPrefill, setFmvPrefill] = useState<FmvPrefill | null>(null)
  const [fmvLoading, setFmvLoading] = useState(true)

  const [submitting, setSubmitting] = useState(false)
  const [phase, setPhase] = useState<ModalPhase>('form')
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [result, setResult] = useState<VestResult | null>(null)

  // Fetch FMV prefill on modal open (§14 contract: GET /api/equity/grants/{id}/tranches/{tid}/fmv).
  useEffect(() => {
    let alive = true
    setFmvLoading(true)
    authFetch(`/api/equity/grants/${grant.id}/tranches/${tranche.id}/fmv`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((d: FmvPrefill) => {
        if (!alive) return
        setFmvPrefill(d)
        if (d.fmv_per_unit != null) setFmvPerUnit(String(d.fmv_per_unit))
        if (d.fmv_currency) setFmvCurrency(d.fmv_currency)
        setFmvLoading(false)
      })
      .catch(() => {
        if (!alive) return
        // No price found — empty editable field, broker statement wins.
        setFmvPrefill({
          fmv_per_unit: null,
          fmv_currency: grant.currency || 'SGD',
          as_of: null,
          source: 'none',
        })
        setFmvLoading(false)
      })
    return () => {
      alive = false
    }
  }, [grant.id, grant.currency, tranche.id])

  const unitsNum = parseFloat(units) || 0
  const fmvNum = parseFloat(fmvPerUnit) || 0
  const pricePaidNum = parseFloat(pricePaid) || 0
  const grossGain = unitsNum * (fmvNum - pricePaidNum)

  const isDeferred = grant.tax_event === 'deferred'
  const needsRelease = grant.release_required

  const canSubmit =
    !submitting &&
    unitsNum > 0 &&
    unitsNum <= tranche.units &&
    fmvNum > 0 &&
    vestDate.length === 10 &&
    phase === 'form'

  async function handleConfirm() {
    if (!canSubmit) return
    setSubmitting(true)
    setSubmitError(null)
    const body: VestApply & { price_paid_per_unit?: number } = {
      units: unitsNum,
      fmv_per_unit: fmvNum,
      fmv_currency: fmvCurrency,
      vest_date: vestDate,
      ...(pricePaidNum > 0 ? { price_paid_per_unit: pricePaidNum } : {}),
      ...(needsRelease && expectedRelease ? { expected_release_date: expectedRelease } : {}),
    }
    try {
      const res = await authFetch(`/api/equity/grants/${grant.id}/tranches/${tranche.id}/vest`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      if (!res.ok) {
        const detail = await res.json().catch(() => ({}))
        throw new Error((detail as { detail?: string }).detail || `HTTP ${res.status}`)
      }
      const r: VestResult = await res.json()
      setResult(r)
      setPhase('success')
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : t('equity.markVest.failed'))
      setSubmitting(false)
    }
  }

  const title = t('equity.markVest.title', {
    symbol: grant.symbol,
    date: fDate(tranche.vest_date, 'short', 'always'),
  })

  const fmvCaption =
    fmvPrefill?.source === 'price_history' && fmvPrefill.as_of
      ? t('equity.markVest.fmvPrefilled', { date: fDate(fmvPrefill.as_of, 'short', 'always') })
      : t('equity.markVest.fmvMissing')

  // ── Success body ──────────────────────────────────────────────────────────────

  if (phase === 'success' && result) {
    return (
      <Modal
        open
        onClose={onDone}
        title={title}
        size="lg"
        closeOnBackdrop={false}
        dragToDismiss
        footer={
          <Button variant="primary" onClick={onDone}>
            {t('equity.vest.done')}
          </Button>
        }
      >
        <Stack gap="--space-5">
          <Text as="p" size="base" tone="faint">
            {t('equity.markVest.recorded')}
          </Text>
          <Text as="p" size="base">
            {needsRelease
              ? t('equity.markVest.awaitingRelease', { units: unitsNum.toLocaleString() })
              : t('equity.markVest.lotCreated', {
                  currency: fmvCurrency,
                  price: fmvNum.toFixed(2),
                  units: unitsNum.toLocaleString(),
                })}
          </Text>
          {needsRelease && (
            <Text as="p" size="sm" tone="faint">
              {t('equity.markVest.markReleasedLater')}
            </Text>
          )}
          <Text as="p" size="sm" tone="faint">
            {t('equity.markVest.undoHint')}
          </Text>
        </Stack>
      </Modal>
    )
  }

  // ── Form body ─────────────────────────────────────────────────────────────────

  const footer = (
    <Cluster gap="--space-3" justify="between">
      <Button variant="secondary" onClick={onClose} disabled={submitting}>
        {t('equity.grantForm.cancel')}
      </Button>
      <Button variant="primary" onClick={handleConfirm} disabled={!canSubmit}>
        {submitting ? t('equity.grantForm.saving') : t('equity.markVest.confirm')}
      </Button>
    </Cluster>
  )

  return (
    <Modal
      open
      onClose={onClose}
      title={title}
      size="lg"
      closeOnBackdrop={false}
      dragToDismiss
      footer={footer}
    >
      <Stack gap="--space-5">
        <FormField
          label={t('equity.markVest.units')}
          htmlFor="vest-units"
          help={t('equity.markVest.maxAvailable', { units: tranche.units.toLocaleString() })}
        >
          <NumberField
            id="vest-units"
            value={units}
            min={0.01}
            max={tranche.units}
            step={1}
            onChange={(e) => setUnits(e.target.value)}
          />
        </FormField>

        <FormField
          label={t('equity.markVest.fmv')}
          htmlFor="vest-fmv"
          help={fmvLoading ? undefined : fmvCaption}
        >
          {fmvLoading ? (
            <Loading label={t('equity.markVest.loadingPrice')} />
          ) : (
            <NumberField
              id="vest-fmv"
              value={fmvPerUnit}
              min={0}
              step={0.01}
              onChange={(e) => setFmvPerUnit(e.target.value)}
            />
          )}
        </FormField>

        <FormField
          label={t('equity.markVest.pricePaid')}
          htmlFor="vest-price-paid"
          help={t('equity.markVest.pricePaidHelp')}
        >
          <NumberField
            id="vest-price-paid"
            value={pricePaid}
            min={0}
            step={0.01}
            onChange={(e) => setPricePaid(e.target.value)}
          />
        </FormField>

        <FormField label={t('equity.markVest.currency')} htmlFor="vest-currency">
          <Select
            id="vest-currency"
            value={fmvCurrency}
            onChange={(e) => setFmvCurrency(e.target.value)}
            options={[
              { value: 'SGD', label: 'SGD' },
              { value: 'USD', label: 'USD' },
              { value: 'EUR', label: 'EUR' },
              { value: 'HKD', label: 'HKD' },
              { value: 'GBP', label: 'GBP' },
              { value: fmvCurrency, label: fmvCurrency },
            ].filter((o, i, arr) => arr.findIndex((x) => x.value === o.value) === i)}
          />
        </FormField>

        <FormField label={t('equity.grantForm.vestDate')} htmlFor="vest-date">
          <TextField
            id="vest-date"
            type="date"
            value={vestDate}
            onChange={(e) => setVestDate(e.target.value)}
          />
        </FormField>

        {needsRelease && (
          <FormField
            label={t('equity.markVest.expectedRelease')}
            htmlFor="vest-expected-release"
            help={t('equity.markVest.expectedReleaseHelp')}
          >
            <TextField
              id="vest-expected-release"
              type="date"
              value={expectedRelease}
              onChange={(e) => setExpectedRelease(e.target.value)}
            />
          </FormField>
        )}

        {/* Preview block — read-only */}
        {!fmvLoading && fmvNum > 0 && unitsNum > 0 && (
          <div className="equity-vest-preview">
            <Text as="p" size="sm" weight={600} className="equity-vest-preview__heading">
              {t('equity.grantForm.preview')}
            </Text>
            <div className="equity-vest-preview__grid">
              <span className="equity-vest-preview__label">{t('equity.markVest.grossGain')}</span>
              <span className="equity-vest-preview__value">
                <Text as="span" size="md" weight={600}>
                  {fCurrency(grossGain, fmvCurrency)}
                </Text>{' '}
                <Text as="span" size="sm" tone="faint">
                  {unitsNum.toLocaleString()} × ({fmvNum.toFixed(2)} − {pricePaidNum.toFixed(2)})
                </Text>
              </span>
              <span className="equity-vest-preview__label">{t('equity.markVest.lot')}</span>
              <span className="equity-vest-preview__value">
                <Text as="span" size="sm">
                  {t('equity.markVest.lotLine', {
                    units: unitsNum.toLocaleString(),
                    currency: fmvCurrency,
                    price: fmvNum.toFixed(2),
                    date: fDate(vestDate, 'short', 'always'),
                  })}
                  {needsRelease && t('equity.markVest.createdWhenReleased')}
                </Text>
              </span>
              <span className="equity-vest-preview__label">{t('equity.markVest.units')}</span>
              <span className="equity-vest-preview__value">
                <Text as="span" size="sm">
                  {unitsNum.toLocaleString()}{' '}
                  {needsRelease
                    ? t('equity.markVest.lockedToAwaiting')
                    : t('equity.markVest.lockedToLiquid')}
                </Text>
              </span>
            </div>
            <div className="equity-vest-preview__badge-row">
              {isDeferred ? (
                <Badge tone="warn">{t('equity.markVest.taxDeferred')}</Badge>
              ) : (
                <Badge tone="neutral">{t('equity.markVest.taxedAtVest')}</Badge>
              )}
              {needsRelease && <Badge tone="warn">{t('equity.markVest.notSellable')}</Badge>}
            </div>
          </div>
        )}

        {submitError && <ErrorState message={submitError} />}
      </Stack>
    </Modal>
  )
}
