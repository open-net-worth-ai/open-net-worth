import { useEffect, useState } from 'react'
import {
  Modal,
  FormField,
  NumberField,
  TextField,
  Select,
  Stack,
  Cluster,
  Button,
  ErrorState,
} from '../../ui'
import { closeOption } from '../../../api/options'
import { fDate } from '../../../utils/format'
import type { OptionPosition } from './useOptionsView'
import { ACCOUNTS_KEY, fetchJson } from '../../../hooks/serverState'
import { fetchCachedQuery } from '../../../state/queryCache'
import { useT } from '../../../i18n'

interface Props {
  position: OptionPosition
  onClose: () => void
  onDone: () => void
}

interface AccountLite {
  id: string
  name: string
  kind: string
  archived?: boolean
}

function toLocalISODate(): string {
  const dt = new Date()
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`
}

export function CloseOptionModal({ position, onClose, onDone }: Props) {
  const t = useT()
  const [accounts, setAccounts] = useState<AccountLite[]>([])
  const [closedAt, setClosedAt] = useState(toLocalISODate())
  const [pricePerShare, setPricePerShare] = useState('')
  const [walletId, setWalletId] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    fetchCachedQuery<AccountLite[]>(ACCOUNTS_KEY, () => fetchJson<AccountLite[]>(ACCOUNTS_KEY))
      .then((rows) => setAccounts(rows.filter((a) => a.kind === 'asset' && !a.archived)))
      .catch(() => setAccounts([]))
  }, [])

  const isShort = position.side === 'short'
  const contractLine = t('investments.closeOptionModal.contractLine', {
    sign: isShort ? '−' : '+',
    contracts: position.contracts,
    symbol: position.underlying_symbol,
    type: position.option_type,
    strike: position.strike.toLocaleString(),
    expiry: fDate(position.expiry, 'short', 'always'),
  })

  async function submit() {
    const pps = pricePerShare === '' ? undefined : Number(pricePerShare)
    if (pps !== undefined && (!Number.isFinite(pps) || pps < 0)) {
      setError(t('investments.closeOptionModal.errNegative'))
      return
    }
    if (pps !== undefined && pps > 0 && !walletId) {
      setError(t('investments.closeOptionModal.errWallet'))
      return
    }
    setSubmitting(true)
    setError(null)
    try {
      await closeOption(position.id, {
        closed_at: closedAt || undefined,
        close_premium_per_share: pps,
        premium_account_id: walletId || undefined,
      })
      onDone()
    } catch (e) {
      setError(e instanceof Error ? e.message : t('investments.closeOptionModal.closeFailed'))
      setSubmitting(false)
    }
  }

  const footer = (
    <Cluster gap="--space-3" justify="between">
      <Button variant="ghost" onClick={onClose} disabled={submitting}>
        {t('investments.closeOptionModal.cancel')}
      </Button>
      <Button variant="primary" onClick={() => void submit()} loading={submitting}>
        {t('investments.closeOptionModal.closePosition')}
      </Button>
    </Cluster>
  )

  return (
    <Modal
      open
      onClose={onClose}
      title={t('investments.closeOptionModal.title')}
      size="md"
      footer={footer}
    >
      <Stack gap="--space-4">
        <p className="opt-close-line">{contractLine}</p>

        <FormField label={t('investments.closeOptionModal.closeDate')} htmlFor="opt-close-date">
          <TextField
            id="opt-close-date"
            type="date"
            value={closedAt}
            onChange={(e) => setClosedAt(e.target.value)}
            data-autofocus
          />
        </FormField>

        <FormField
          label={
            isShort
              ? t('investments.closeOptionModal.buybackPrice')
              : t('investments.closeOptionModal.salePrice')
          }
          htmlFor="opt-close-pps"
          help={
            isShort
              ? t('investments.closeOptionModal.buybackHelp')
              : t('investments.closeOptionModal.saleHelp')
          }
        >
          <NumberField
            id="opt-close-pps"
            min={0}
            step="any"
            value={pricePerShare}
            onChange={(e) => setPricePerShare(e.target.value)}
          />
        </FormField>

        <FormField label={t('investments.closeOptionModal.bookCashLeg')} htmlFor="opt-close-wallet">
          <Select
            id="opt-close-wallet"
            value={walletId}
            onChange={(e) => setWalletId(e.target.value)}
            options={[
              { value: '', label: t('investments.closeOptionModal.noCashLeg') },
              ...accounts.map((a) => ({ value: a.id, label: a.name })),
            ]}
          />
        </FormField>

        {error && <ErrorState message={error} />}
      </Stack>
    </Modal>
  )
}
