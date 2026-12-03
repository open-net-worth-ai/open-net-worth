// Catalog keys for the commitment enums this screen shows. The enum values themselves stay
// English (they are compared in code and sent to the server); only the shown label translates.
import type { MessageKey, TFunction } from '../../../i18n'

const KIND_KEYS: Record<string, MessageKey> = {
  purchase: 'commitments.kind.purchase',
  loan_repayment: 'commitments.kind.loanRepayment',
  auto_pay: 'commitments.kind.autoPay',
  goal: 'commitments.kind.goal',
}

const STATUS_KEYS: Record<string, MessageKey> = {
  active: 'commitments.status.active',
  completed: 'commitments.status.completed',
  cancelled: 'commitments.status.cancelled',
}

/** The kind's shown label; a kind this screen does not know shows raw. */
export function kindLabel(t: TFunction, kind: string): string {
  const key = KIND_KEYS[kind]
  return key ? t(key) : kind
}

const FUNDING_KEYS: Record<string, MessageKey> = {
  cash: 'commitments.funding.type.cash',
  income: 'commitments.funding.type.income',
  asset_sale: 'commitments.funding.type.assetSale',
  loan: 'commitments.funding.type.loan',
  windfall: 'commitments.funding.type.windfall',
}

export function fundingTypeLabel(t: TFunction, type: string): string {
  const key = FUNDING_KEYS[type]
  return key ? t(key) : type
}

export function statusLabel(t: TFunction, status: string): string {
  const key = STATUS_KEYS[status]
  return key ? t(key) : status
}
