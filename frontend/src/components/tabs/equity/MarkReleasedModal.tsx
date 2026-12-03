import { useState } from 'react'
import type { PendingReleaseItem, ReleaseResult } from '../../../types/equity'
import { Modal, FormField, TextField, Stack, Cluster, Button, Text, ErrorState } from '../../ui'
import { authFetch } from '../../../api/client'
import { fCurrency, fDate, localIso } from '../../../utils/format'
import { useT } from '../../../i18n'

interface Props {
  item: PendingReleaseItem
  onClose: () => void
  onDone: () => void
}

type ModalPhase = 'form' | 'success'

/** Confirms that a pending vest's shares have actually been DELIVERED.
 *  Deliberately asks for one thing — the date they landed. It moves shares only: no
 *  transaction is written and the lot keeps the vest-date basis, so there is nothing
 *  else for the operator to get wrong here. */
export function MarkReleasedModal({ item, onClose, onDone }: Props) {
  const t = useT()
  const recordsLegacyDateOnly = item.release_mode === 'record_only'
  const today = localIso()
  const [releaseDate, setReleaseDate] = useState(
    item.expected_release_date && item.expected_release_date <= today
      ? item.expected_release_date
      : today,
  )
  const [submitting, setSubmitting] = useState(false)
  const [phase, setPhase] = useState<ModalPhase>('form')
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [result, setResult] = useState<ReleaseResult | null>(null)

  // The vest date is the floor: shares cannot be delivered before they vest.
  const canSubmit =
    !submitting && releaseDate.length === 10 && releaseDate >= item.vest_date && phase === 'form'

  async function handleConfirm() {
    if (!canSubmit) return
    setSubmitting(true)
    setSubmitError(null)
    try {
      const res = await authFetch(`/api/equity/vest-events/${item.vest_event_id}/release`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ release_date: releaseDate }),
      })
      if (!res.ok) {
        const detail = await res.json().catch(() => ({}))
        throw new Error((detail as { detail?: string }).detail || `HTTP ${res.status}`)
      }
      setResult(await res.json())
      setPhase('success')
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : t('equity.markReleased.failed'))
      setSubmitting(false)
    }
  }

  const vestDate = fDate(item.vest_date, 'short', 'always')
  const units = item.units.toLocaleString()
  const price = fCurrency(item.fmv_per_unit, item.fmv_currency)
  const title = t('equity.markReleased.title', { symbol: item.symbol, date: vestDate })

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
            {recordsLegacyDateOnly
              ? t('equity.markReleased.recorded')
              : t('equity.markReleased.delivered')}
          </Text>
          <Text as="p" size="base">
            {recordsLegacyDateOnly
              ? t('equity.markReleased.legacyDone', { units })
              : t('equity.markReleased.done', { units, price, date: vestDate })}
          </Text>
          <Text as="p" size="sm" tone="faint">
            {recordsLegacyDateOnly
              ? t('equity.markReleased.legacyNoMoney')
              : t('equity.markReleased.noCash')}
          </Text>
        </Stack>
      </Modal>
    )
  }

  const footer = (
    <Cluster gap="--space-3" justify="between">
      <Button variant="secondary" onClick={onClose} disabled={submitting}>
        {t('equity.grantForm.cancel')}
      </Button>
      <Button variant="primary" onClick={handleConfirm} disabled={!canSubmit}>
        {submitting ? t('equity.grantForm.saving') : t('equity.markReleased.confirm')}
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
        <Text as="p" size="sm" tone="faint">
          {item.expected_release_date
            ? t('equity.markReleased.vestedOnExpected', {
                units,
                date: vestDate,
                expected: fDate(item.expected_release_date, 'short', 'always'),
              })
            : t('equity.markReleased.vestedOn', { units, date: vestDate })}{' '}
          {recordsLegacyDateOnly
            ? t('equity.markReleased.legacyExplain')
            : t('equity.markReleased.explain', { price })}
        </Text>

        <FormField
          label={t('equity.markReleased.releaseDate')}
          htmlFor="release-date"
          help={t('equity.markReleased.releaseDateHelp', { date: vestDate })}
        >
          <TextField
            id="release-date"
            type="date"
            min={item.vest_date}
            value={releaseDate}
            onChange={(e) => setReleaseDate(e.target.value)}
          />
        </FormField>

        {releaseDate.length === 10 && releaseDate < item.vest_date && (
          <Text as="p" size="sm" tone="bad">
            {t('equity.markReleased.beforeVest')}
          </Text>
        )}

        {submitError && <ErrorState message={submitError} />}
      </Stack>
    </Modal>
  )
}
