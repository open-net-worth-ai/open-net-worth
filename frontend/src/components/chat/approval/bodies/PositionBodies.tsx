import type { PositionDisplay, ProposedChange } from '../../../../types/chat'
import { fAmountNative, fCurrency, fDate, fQty } from '../../../../utils/format'
import {
  ApprovalChange,
  ApprovalFact,
  ApprovalFacts,
  ApprovalLead,
  ApprovalMeta,
} from '../ApprovalCard'
import { useT, type TFunction } from '../../../../i18n'

/** The position / lot / income confirm card bodies, on the approval-card primitives
 * (docs/APPROVAL_CARDS.md). The card header already names the symbol and venue, so a lead
 * says what the write does and a fact never repeats the header. */

// Fields the backend puts on these cards' `display` beyond the shared PositionDisplay type.
type CardDisplay = PositionDisplay & {
  funding_account_id?: string | null
  funding_account_name?: string | null
  remaining_qty?: number | null
  account_from?: string | null
  account_to?: string | null
  account_to_is_new?: boolean
}

const displayOf = (change: ProposedChange) => (change.display || {}) as CardDisplay

/** A currency-less amount (a lot whose basis currency is unknown) still formats, just
 * without a symbol — never the base currency's, which could be a different unit. */
const money = (n: number, ccy?: string | null) => (ccy ? fCurrency(n, ccy) : fAmountNative(n))

const words = (s: string) => s.replace(/_/g, ' ')
const sentence = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

// Position fields an update can change, as the user reads them: [field, label key, in-sentence
// name key] (the lead lists them lower-case in English; other languages have their own form).
const UPDATE_LABELS: Array<[string, string, string]> = [
  ['quantity', 'chat.approval.position.field.quantity', 'chat.approval.position.name.quantity'],
  ['cost_basis', 'chat.approval.position.field.costBasis', 'chat.approval.position.name.costBasis'],
  [
    'cost_currency',
    'chat.approval.position.field.costCurrency',
    'chat.approval.position.name.costCurrency',
  ],
  ['vesting_state', 'chat.approval.position.field.vesting', 'chat.approval.position.name.vesting'],
  ['note', 'chat.approval.position.field.note', 'chat.approval.position.name.note'],
]

// Lot kinds and income kinds the backend sends, as words; anything else shows its humanized id.
const LOT_KIND_NAME: Record<string, string> = {
  buy: 'chat.approval.lot.kind.buy',
  drp: 'chat.approval.lot.kind.drp',
  transfer_in: 'chat.approval.lot.kind.transferIn',
  grant: 'chat.approval.lot.kind.grant',
  opening: 'chat.approval.lot.kind.opening',
}
const INCOME_KIND_NAME: Record<string, string> = {
  dividend: 'chat.approval.income.kind.dividend',
  interest: 'chat.approval.income.kind.interest',
  distribution: 'chat.approval.income.kind.distribution',
}
const named = (t: TFunction, map: Record<string, string>, id: string, fallback: string) =>
  map[id] ? t(map[id]) : fallback

function fieldValue(
  field: string,
  side: Record<string, unknown>,
  other: Record<string, unknown>,
): string {
  const v = side[field]
  if (v == null || v === '') return '—'
  if (field === 'quantity') return fQty(v as number)
  if (field === 'cost_basis') {
    return money(Number(v), (side.cost_currency ?? other.cost_currency) as string | undefined)
  }
  return words(String(v))
}

export function PositionUpdateBody({ change }: { change: ProposedChange }) {
  const t = useT()
  const d = displayOf(change)
  const before = (d.before || {}) as Record<string, unknown>
  const after = (d.after || {}) as Record<string, unknown>
  const edits = UPDATE_LABELS.filter(([f]) => String(before[f] ?? '') !== String(after[f] ?? ''))
  const moves = d.account_to && d.account_to !== d.account_from
  if (edits.length === 0 && !moves)
    return <ApprovalLead tone="muted">{t('chat.approval.position.noFieldsChange')}</ApprovalLead>
  const names = [
    ...(moves ? [t('chat.approval.position.name.account')] : []),
    ...edits.map(([, , name]) => t(name)),
  ]
  return (
    <>
      <ApprovalLead>
        {t('chat.approval.position.changeLead', { fields: names.join(', ') })}
      </ApprovalLead>
      <ApprovalFacts>
        {moves && (
          <ApprovalChange
            label={t('chat.approval.position.field.account')}
            before={d.account_from || '—'}
            after={
              d.account_to_is_new
                ? t('chat.approval.position.newAccount', { account: d.account_to })
                : d.account_to
            }
          />
        )}
        {edits.map(([field, label]) => (
          <ApprovalChange
            key={field}
            label={t(label)}
            before={fieldValue(field, before, after)}
            after={fieldValue(field, after, before)}
          />
        ))}
      </ApprovalFacts>
    </>
  )
}

export function PositionAddBody({ change }: { change: ProposedChange }) {
  const t = useT()
  const d = displayOf(change)
  const ccy = d.cost_currency || d.currency
  const hasBasis = d.cost_basis != null && d.cost_basis !== ''
  const fees = Number(d.fees) || 0
  return (
    <>
      <ApprovalLead>
        {t('chat.approval.position.addLead', {
          quantity: fQty(d.quantity),
          name: String(d.symbol || d.name || ''),
        })}
      </ApprovalLead>
      <ApprovalMeta
        items={[
          d.symbol && d.name,
          d.asset_class,
          d.acquired_at && fDate(d.acquired_at, 'short', 'always'),
          fees > 0 && t('chat.approval.position.fees', { amount: money(fees, ccy) }),
        ]}
      />
      <ApprovalFacts>
        <ApprovalFact
          label={t('chat.approval.position.field.costBasis')}
          tone={hasBasis ? undefined : 'muted'}
          title={hasBasis ? undefined : t('chat.approval.position.noBasisTitle')}
        >
          {hasBasis ? money(Number(d.cost_basis), ccy) : t('chat.approval.position.unknown')}
        </ApprovalFact>
      </ApprovalFacts>
    </>
  )
}

export function PositionRemoveBody({ change }: { change: ProposedChange }) {
  const t = useT()
  const d = displayOf(change)
  return (
    <ApprovalLead
      figure={
        d.quantity != null
          ? t('chat.approval.position.units', { quantity: fQty(d.quantity) })
          : undefined
      }
    >
      {t('chat.approval.position.removeLead', { name: String(d.name || d.symbol || '') })}
    </ApprovalLead>
  )
}

const ACQUIRE_VERB: Record<string, string> = {
  buy: 'chat.approval.lot.verb.buy',
  drp: 'chat.approval.lot.verb.drp',
  transfer_in: 'chat.approval.lot.verb.transferIn',
  grant: 'chat.approval.lot.verb.grant',
  opening: 'chat.approval.lot.verb.opening',
}

export function LotAcquireBody({ change }: { change: ProposedChange }) {
  const t = useT()
  const d = displayOf(change)
  const kind = d.kind || 'buy'
  const qty = Number(d.quantity)
  const costKnown = d.unit_cost != null
  const fees = Number(d.fees) || 0
  const funded = Boolean(d.funding_account_id)
  return (
    <>
      <ApprovalLead
        figure={costKnown ? money(qty * Number(d.unit_cost), d.cost_currency) : undefined}
      >
        {named(t, ACQUIRE_VERB, kind, words(kind))} {fQty(d.quantity)} {d.symbol || d.name}
        {costKnown && ` @ ${money(Number(d.unit_cost), d.cost_currency)}`}
      </ApprovalLead>
      <ApprovalMeta
        items={[
          d.acquired_at && fDate(d.acquired_at, 'short', 'always'),
          fees > 0 && t('chat.approval.position.fees', { amount: money(fees, d.cost_currency) }),
        ]}
      />
      {(!costKnown || kind === 'buy') && (
        <ApprovalFacts>
          {!costKnown && (
            <ApprovalFact
              label={t('chat.approval.position.field.costBasis')}
              tone="muted"
              title={t('chat.approval.lot.noBasisTitle')}
            >
              {t('chat.approval.position.unknown')}
            </ApprovalFact>
          )}
          {kind === 'buy' && (
            <ApprovalFact
              label={t('chat.approval.lot.cash')}
              tone={funded && costKnown ? undefined : 'warn'}
              title={funded && costKnown ? undefined : t('chat.approval.lot.noCashTitle')}
            >
              {funded
                ? costKnown
                  ? t('chat.approval.lot.debitedFrom', {
                      account: d.funding_account_name || t('chat.approval.lot.fundingAccount'),
                    })
                  : t('chat.approval.lot.notDebited')
                : t('chat.approval.lot.notBooked')}
            </ApprovalFact>
          )}
        </ApprovalFacts>
      )}
    </>
  )
}

export function LotDeleteBody({ change }: { change: ProposedChange }) {
  const t = useT()
  const d = displayOf(change)
  const costKnown = d.unit_cost != null
  const qty = Number(d.remaining_qty)
  // The lot's own currency when the card carries it; an older card without one stays a bare
  // number rather than borrowing the base currency's symbol.
  const money = (n: number) => (d.cost_currency ? fCurrency(n, d.cost_currency) : fAmountNative(n))
  return (
    <>
      <ApprovalLead figure={costKnown ? money(qty * Number(d.unit_cost)) : undefined}>
        {t('chat.approval.lot.deleteLead', {
          quantity: fQty(d.remaining_qty),
          name: String(d.symbol || d.name || ''),
        })}
      </ApprovalLead>
      <ApprovalMeta
        items={[
          d.acquired_at &&
            t('chat.approval.lot.acquired', { date: fDate(d.acquired_at, 'short', 'always') }),
          d.kind && named(t, LOT_KIND_NAME, d.kind, words(d.kind)),
          costKnown && t('chat.approval.lot.perUnit', { amount: money(Number(d.unit_cost)) }),
        ]}
      />
      {!costKnown && (
        <ApprovalFacts>
          <ApprovalFact label={t('chat.approval.position.field.costBasis')} tone="muted">
            {t('chat.approval.position.unknown')}
          </ApprovalFact>
        </ApprovalFacts>
      )}
    </>
  )
}

export function IncomeBody({ change }: { change: ProposedChange }) {
  const t = useT()
  const d = displayOf(change)
  const ccy = d.currency || undefined
  const tax = Number(d.tax_withheld) || 0
  const showBase =
    d.base_amount != null && d.base_currency && d.base_currency !== (ccy || d.base_currency)
  const kindId = d.income_kind || 'dividend'
  const kind = named(t, INCOME_KIND_NAME, kindId, sentence(words(kindId)))
  return (
    <>
      <ApprovalLead figure={money(Number(d.net_amount ?? 0), ccy)}>
        {d.is_drp
          ? t('chat.approval.income.reinvested', { kind })
          : t('chat.approval.income.received', { kind })}
      </ApprovalLead>
      <ApprovalMeta items={[d.paid_at && fDate(d.paid_at, 'short', 'always')]} />
      {(tax > 0 || showBase) && (
        <ApprovalFacts>
          {tax > 0 && (
            <ApprovalFact label={t('chat.approval.income.gross')}>
              {money(Number(d.gross_amount ?? 0), ccy)}
            </ApprovalFact>
          )}
          {tax > 0 && (
            <ApprovalFact label={t('chat.approval.income.taxWithheld')}>
              {money(tax, ccy)}
            </ApprovalFact>
          )}
          {showBase && (
            <ApprovalFact
              label={t('chat.approval.income.inCurrency', { currency: String(d.base_currency) })}
            >
              {money(Number(d.base_amount), d.base_currency)}
            </ApprovalFact>
          )}
        </ApprovalFacts>
      )}
    </>
  )
}
