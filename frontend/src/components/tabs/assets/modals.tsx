// Assets tab modals — Sell or dispose, and the delete confirmation. Adding an asset is
// AssetWizard.tsx; recording, correcting and removing values are ValueDialogs.tsx and
// ValueHistory.tsx; each section of the asset page has its own editor. Both dialogs here wait
// for the server and keep what was typed, with the server's reason, when it refuses.
import { useId, useState } from 'react'
import type { CashAccountOption, OwnedAsset } from '../../../types/assets'
import { fNum, getBaseCurrency, getCurrencySymbol, localIso } from '../../../utils/format'
import {
  ConfirmDialog,
  DateField,
  FormField,
  Modal,
  MoneyField,
  Select,
  Stack,
  Text,
} from '../../ui'
import * as api from './api'
import { fmt, sharePct } from './assetsData'
import { EditorFooter, SaveError, useEditorSave } from './editorKit'
import { Icons } from './icons'
import { Trans } from '../../../i18n/Trans'
import { useT } from '../../../i18n'

const FIELDS = ['proceeds', 'date', 'account_id'] as const

interface GainHintProps {
  asset: OwnedAsset
  share: number
  proceeds: number
}

/** A co-owner's proceeds are their share, so the gain is against their share of the price. */
function GainHint({ asset, share, proceeds }: GainHintProps) {
  if (asset.cost == null) return null
  const cost = share < 100 ? Math.round(asset.cost * share) / 100 : asset.cost
  const gain = proceeds - cost
  const tone = gain >= 0 ? 'var(--good)' : 'var(--bad)'
  return (
    <div className="as-hint">
      {Icons.check!({ width: 14, height: 14, style: { color: tone } })}
      <span>
        <Trans
          k={share < 100 ? 'assets.dispose.gainShare' : 'assets.dispose.gainWhole'}
          values={{
            b: (c) => <b style={{ color: tone }}>{c}</b>,
            gain: (gain >= 0 ? '+' : '−') + fmt(Math.abs(gain)),
            pct: sharePct(share),
            cost: fmt(cost),
          }}
        />
      </span>
    </div>
  )
}

interface Sale {
  proceeds: number
  date: string
  account: string
}

interface SaleFieldsProps {
  asset: OwnedAsset
  /** The user's percentage of the asset — what they sell is that share of it. */
  share: number
  cashAccounts: CashAccountOption[]
  sale: Sale
  onSale(patch: Partial<Sale>): void
  today: string
  errors: Partial<Record<'proceeds' | 'date' | 'account_id', string>>
  /** A money field's text can't be read (true) or can again (false) — its owner must not save. */
  onUnreadable?(field: string, unreadable: boolean): void
}

/** Sold for (a co-owner's share of the sale) · Sold on (today at most, never before the
 *  purchase) · Proceeds into. */
function SaleFields(props: SaleFieldsProps) {
  const { asset, share, cashAccounts, sale, onSale, today, errors } = props
  const t = useT()
  const id = useId()
  const partial = share < 100
  // Only a cash account in the base currency can take the proceeds (the server's rule); with
  // none, say so rather than leave Record disposal silently off.
  const accountError =
    errors.account_id ??
    (cashAccounts.length === 0
      ? t('assets.dispose.pickCashAccount', { currency: getBaseCurrency() })
      : undefined)
  return (
    <div className="as-form">
      <FormField
        label={partial ? t('assets.dispose.yourShareOfSale') : t('assets.dispose.soldFor')}
        htmlFor={`${id}-proceeds`}
        help={partial ? t('assets.dispose.shareHelp', { pct: sharePct(share) }) : undefined}
        error={errors.proceeds}
      >
        <MoneyField
          id={`${id}-proceeds`}
          invalid={!!errors.proceeds}
          prefix={getCurrencySymbol(asset.currency)}
          value={sale.proceeds}
          formattedValue={fNum(sale.proceeds)}
          onValueChange={(proceeds) => onSale({ proceeds })}
          onInvalidChange={(bad) => props.onUnreadable?.('proceeds', bad)}
        />
      </FormField>
      <FormField label={t('assets.dispose.soldOn')} htmlFor={`${id}-date`} error={errors.date}>
        <DateField
          id={`${id}-date`}
          invalid={!!errors.date}
          max={today}
          min={asset.cost_date ?? undefined}
          value={sale.date}
          onChange={(e) => onSale({ date: e.target.value })}
        />
      </FormField>
      <FormField
        label={t('assets.dispose.proceedsInto')}
        htmlFor={`${id}-account`}
        span="full"
        help={t('assets.dispose.postsTransaction')}
        error={accountError}
      >
        <Select
          id={`${id}-account`}
          invalid={!!accountError}
          value={sale.account}
          onChange={(e) => onSale({ account: e.target.value })}
          options={cashAccounts.map((a) => ({
            value: a.id,
            label: `${a.name} · ${fmt(a.balance_base)}`,
          }))}
        />
      </FormField>
    </div>
  )
}

export interface DisposeModalProps {
  asset: OwnedAsset
  cashAccounts: CashAccountOption[]
  onClose(): void
  /** The sale is recorded — the asset is archived. */
  onDisposed(): void
}

export function DisposeModal({ asset, cashAccounts, onClose, onDisposed }: DisposeModalProps) {
  const t = useT()
  const today = localIso()
  const share = asset.share_pct ?? 100
  // The proceeds post to cash verbatim, while net worth only ever counted the user's share —
  // so the prefill is that share (the server's `share_value`), never the whole asset's value.
  const [sale, setSale] = useState<Sale>(() => ({
    proceeds: asset.share_value ?? 0,
    date: today,
    account: cashAccounts[0]?.id ?? '',
  }))
  const { saving, save, check, errorFor, edited, unreadable, dialogError } = useEditorSave()

  async function onSave() {
    if (!check({ date: sale.date > today ? t('assets.forms.notFuture') : undefined })) return
    const { proceeds, date, account } = sale
    const body = { proceeds, account_id: account, ...(date ? { date } : {}) }
    if (await save(() => api.disposeAsset(asset.id, body))) onDisposed()
  }

  return (
    <Modal
      className="as-modal"
      open
      onClose={onClose}
      title={t('assets.detail.sellOrDispose')}
      subtitle={asset.name}
      size="sm"
      footer={
        <EditorFooter
          saving={saving}
          label={t('assets.dispose.record')}
          onCancel={onClose}
          onSave={onSave}
          disabled={!sale.account}
        />
      }
    >
      <Stack gap="--space-6">
        <SaleFields
          asset={asset}
          share={share}
          cashAccounts={cashAccounts}
          sale={sale}
          onSale={(patch) => {
            setSale((s) => ({ ...s, ...patch }))
            // Editing a field clears whatever was said beside it.
            edited(...Object.keys(patch).map((k) => (k === 'account' ? 'account_id' : k)))
          }}
          today={today}
          errors={{
            proceeds: errorFor('proceeds'),
            date: errorFor('date'),
            account_id: errorFor('account_id'),
          }}
          onUnreadable={unreadable}
        />
        <GainHint asset={asset} share={share} proceeds={sale.proceeds} />
        <Text as="p" size="xs" tone="muted">
          {t('assets.dispose.archivedNote')}
        </Text>
        <SaveError message={dialogError(FIELDS)} />
      </Stack>
    </Modal>
  )
}

export interface DeleteAssetConfirmProps {
  asset: OwnedAsset
  onClose(): void
  /** The asset and its history are gone. */
  onDeleted(): void
}

export function DeleteAssetConfirm({ asset, onClose, onDeleted }: DeleteAssetConfirmProps) {
  const t = useT()
  const { saving, save, dialogError } = useEditorSave()
  async function confirm() {
    if (await save(() => api.deleteAsset(asset.id))) onDeleted()
  }
  return (
    <ConfirmDialog
      data={{
        title: t('assets.delete.title'),
        body: (
          <>
            <Trans k="assets.delete.body" values={{ b: (c) => <b>{c}</b>, name: asset.name }} />
            <SaveError message={dialogError([])} />
          </>
        ),
        confirmLabel: saving ? t('assets.delete.deleting') : t('assets.delete.confirm'),
        danger: true,
        confirmDisabled: saving,
      }}
      onConfirm={() => void confirm()}
      onCancel={onClose}
    />
  )
}
