// A transaction trigger's conditions — the shape stored in `when.conditions` and the editor's
// reading of it. Kept apart from the component so fast refresh sees a components-only file.
import { translate, type TFunction } from '../../../i18n'

/** The sentence's words come from the catalog; with no `t` given they are ENGLISH, because a
 *  Rule stores `transactionLabel` as its `instructions` (ruleModel.describeRule). The trigger
 *  summary passes the interface's `t`. */
const english: TFunction = (key, vars) => translate('en', key, vars)

export type ConditionField =
  | 'account'
  | 'kind'
  | 'amount'
  | 'payee'
  | 'category'
  | 'tags'
  | 'description'
  | 'memo'
export interface TxnCondition {
  field: ConditionField
  op: string
  /** `between` stores `[low, high]` (either may be '' while it is being typed). */
  value: string | number | string[] | Array<number | ''>
}

/** Option lists pair a stored value with the KEY of its label, translated where it renders. */
export const CONDITION_FIELDS: ReadonlyArray<readonly [ConditionField, string]> = [
  ['account', 'automations.condition.field.account'],
  ['kind', 'automations.condition.field.kind'],
  ['amount', 'automations.condition.field.amount'],
  ['payee', 'automations.condition.field.payee'],
  ['category', 'automations.condition.field.category'],
  ['tags', 'automations.condition.field.tags'],
  ['description', 'automations.condition.field.description'],
  ['memo', 'automations.condition.field.memo'],
]
const IS_OPS = [
  ['is', 'automations.condition.op.is'],
  ['is_not', 'automations.condition.op.is_not'],
] as const
const IS_ANY_OPS = [
  ['is', 'automations.condition.op.isAny'],
  ['is_not', 'automations.condition.op.isNone'],
] as const
// Payee by its exact entry, or by its name's text.
const PAYEE_TEXT_OPS = [
  ['contains', 'automations.condition.op.contains'],
  ['not_contains', 'automations.condition.op.not_contains'],
] as const
const TAG_OPS = [
  ['is', 'automations.condition.op.has'],
  ['is_not', 'automations.condition.op.hasNot'],
] as const
const TAG_ANY_OPS = [
  ['is', 'automations.condition.op.hasAny'],
  ['is_not', 'automations.condition.op.hasNone'],
] as const
/** "Category is Uncategorized" — no category at all. */
export const UNCATEGORIZED = 'uncategorized'
const AMOUNT_OPS = [
  ['over', 'automations.condition.op.over'],
  ['under', 'automations.condition.op.under'],
  ['is', 'automations.condition.op.is'],
  ['between', 'automations.condition.op.between'],
  ['approx', 'automations.condition.op.approx'],
] as const
const TEXT_OPS = [
  ['contains', 'automations.condition.op.contains'],
  ['not_contains', 'automations.condition.op.not_contains'],
  ['starts_with', 'automations.condition.op.starts_with'],
  ['regex', 'automations.condition.op.regex'],
] as const
const KINDS = [
  'expense',
  'income',
  'transfer',
  'investment',
  'investment_buy',
  'investment_sale',
  'adjustment',
] as const
export const KIND_OPTIONS: ReadonlyArray<readonly [string, string]> = KINDS.map(
  (kind) => [kind, `automations.condition.kind.${kind}`] as const,
)

/** `several`: the condition holds more than one value, so "is" reads as "is any of". */
export function opsFor(
  field: ConditionField,
  several = false,
): ReadonlyArray<readonly [string, string]> {
  if (field === 'amount') return AMOUNT_OPS
  if (field === 'description' || field === 'memo') return TEXT_OPS
  if (field === 'tags') return several ? TAG_ANY_OPS : TAG_OPS
  if (field === 'payee') return [...(several ? IS_ANY_OPS : IS_OPS), ...PAYEE_TEXT_OPS]
  return several ? IS_ANY_OPS : IS_OPS
}

/** Account, Kind and Payee "is" / "is not" take several values: any of / none of them. */
export function takesSeveral(condition: TxnCondition): boolean {
  return (
    ['account', 'kind', 'payee', 'category', 'tags'].includes(condition.field) &&
    (condition.op === 'is' || condition.op === 'is_not')
  )
}

/** The picked values of an is / is-not condition — one stored plainly, several as a list. */
export function conditionValues(value: TxnCondition['value']): string[] {
  const items = Array.isArray(value) ? value : [value]
  return items.map((item) => String(item ?? '')).filter(Boolean)
}

/** The stored shape: nothing → '', one → the value, several → the list. */
export function storedValues(values: string[]): TxnCondition['value'] {
  if (values.length === 0) return ''
  return values.length === 1 ? values[0]! : values
}

/** op → the KEY of its label in a sentence ("payee is Grab"). */
export const CONDITION_OP_LABEL: Record<string, string> = Object.fromEntries([
  ...IS_OPS,
  ...AMOUNT_OPS,
  ...TEXT_OPS,
])

export function newCondition(field: ConditionField): TxnCondition {
  return { field, op: opsFor(field)[0]?.[0] ?? 'is', value: '' }
}

/** Keys an older trigger used for what are now conditions. The editor shows them as conditions
 *  and, on any edit, writes conditions in their place. */
export const FLAT_FILTER_KEYS = [
  'account',
  'account_id',
  'kind',
  'over',
  'max_amount',
  'contains',
] as const

/** Every condition the trigger applies: its older flat keys first (an account, a kind, an
 *  amount, the old free-text box read as "Description contains" — the only field it ever really
 *  matched), then the stored conditions. */
export function readConditions(when: Record<string, unknown>): TxnCondition[] {
  const out: TxnCondition[] = []
  const account = when.account ?? when.account_id
  if (account) out.push({ field: 'account', op: 'is', value: String(account) })
  if (typeof when.kind === 'string' && when.kind) {
    out.push({ field: 'kind', op: 'is', value: when.kind })
  }
  if (when.over !== undefined && when.over !== null && when.over !== '') {
    out.push({ field: 'amount', op: 'over', value: Number(when.over) })
  }
  if (when.max_amount !== undefined && when.max_amount !== null && when.max_amount !== '') {
    out.push({ field: 'amount', op: 'under', value: Number(when.max_amount) })
  }
  if (typeof when.contains === 'string' && when.contains.trim()) {
    out.push({ field: 'description', op: 'contains', value: when.contains })
  }
  const stored = Array.isArray(when.conditions) ? when.conditions : []
  for (const item of stored) {
    if (item && typeof item === 'object') out.push(item as TxnCondition)
  }
  return out
}

export function conditionValueText(value: TxnCondition['value']): string {
  return Array.isArray(value) ? value.join(', ') : String(value ?? '')
}

/** A `between` amount's `[low, high]`, '' for a bound not typed yet. */
export function betweenBounds(value: TxnCondition['value']): [number | '', number | ''] {
  const [low, high] = Array.isArray(value) ? value : []
  return [
    low === undefined ? '' : (low as number | ''),
    high === undefined ? '' : (high as number | ''),
  ]
}

export function conditionIsComplete(condition: TxnCondition): boolean {
  if (condition.op === 'between') return betweenBounds(condition.value).every((n) => n !== '')
  return conditionValueText(condition.value).trim() !== ''
}

/** The account an amount is measured on: the one "Account is" names, when it names exactly
 *  one. Several (any of them, or a transfer between two) share no currency but the base. */
export function conditionAccount(conditions: TxnCondition[]): string | null {
  const named = new Set(
    conditions
      .filter((c) => c.field === 'account' && c.op === 'is')
      .flatMap((c) => conditionValues(c.value)),
  )
  return named.size === 1 ? [...named][0]! : null
}

/** "Grab", "Grab or Uber", "Grab, Uber or Gojek". */
export function joinOr(items: string[], t: TFunction = english): string {
  if (items.length < 2) return items[0] ?? ''
  return t('automations.txn.or', { items: items.slice(0, -1).join(', '), last: items.at(-1)! })
}

const KNOWN_KINDS = new Set<string>(KINDS)

interface LabelOptions {
  accounts: Array<{ id: string; label: string; currency?: string }>
  payees?: Array<{ id: string; label: string }>
  categories?: Array<{ id: string; label: string }>
  base_currency?: string
}

function nameOf(list: Array<{ id: string; label: string }>, id: unknown, fallback: string) {
  return list.find((item) => item.id === String(id))?.label ?? fallback
}

function namesOf(
  list: Array<{ id: string; label: string }>,
  value: TxnCondition['value'],
  fallback: string,
  t: TFunction,
) {
  const values = conditionValues(value)
  return values.length
    ? joinOr(
        values.map((id) => nameOf(list, id, fallback)),
        t,
      )
    : fallback
}

function kindName(kind: string, t: TFunction) {
  return KNOWN_KINDS.has(kind) ? t(`automations.txn.kindName.${kind}`) : kind
}

const money = (currency: string, value: unknown) =>
  currency ? `${currency} ${Number(value).toLocaleString()}` : Number(value).toLocaleString()

function amountPhrase(c: TxnCondition, currency: string, t: TFunction): string {
  if (c.op === 'between') {
    const [low, high] = betweenBounds(c.value)
    return t('automations.txn.amount.between', {
      low: money(currency, low),
      high: money(currency, high),
    })
  }
  const amount = money(currency, c.value)
  if (c.op === 'is') return t('automations.txn.amount.is', { amount })
  if (c.op === 'approx') return t('automations.txn.amount.approx', { amount })
  if (c.op === 'over') return t('automations.txn.amount.over', { amount })
  if (c.op === 'under') return t('automations.txn.amount.under', { amount })
  return `${c.op} ${amount}`
}

const NOUN_KEYS: Record<string, string> = {
  payee: 'automations.txn.noun.payee',
  category: 'automations.txn.noun.category',
  kind: 'automations.txn.noun.kind',
  description: 'automations.txn.noun.description',
  memo: 'automations.txn.noun.memo',
  account: 'automations.txn.noun.account',
  amount: 'automations.txn.noun.amount',
  tags: 'automations.txn.noun.tags',
}

/** "When an expense over USD 500 posts on USD card, payee is Grab or Uber". Amounts carry the
 *  currency they are compared in: the one "Account is" account's, else the base currency. */
export function transactionLabel(
  conditions: TxnCondition[],
  options: LabelOptions,
  t: TFunction = english,
): string {
  const account = conditionAccount(conditions)
  const currency =
    (account ? options.accounts.find((a) => a.id === account)?.currency : options.base_currency) ??
    ''
  const kind = conditions.find((c) => c.field === 'kind' && c.op === 'is')
  const subjects = conditionValues(kind?.value ?? '').map((k) =>
    KNOWN_KINDS.has(k) ? t(`automations.txn.subject.${k}`) : kindName(k, t),
  )
  const subject = [
    subjects.length ? joinOr(subjects, t) : t('automations.txn.aTransaction'),
    ...conditions.filter((c) => c.field === 'amount').map((c) => amountPhrase(c, currency, t)),
  ].join(' ')
  const where: string[] = []
  const rest: string[] = []
  for (const c of conditions) {
    if (c === kind || c.field === 'amount') continue
    if (c.field === 'account') {
      const accounts = namesOf(options.accounts, c.value, t('automations.txn.anAccount'), t)
      where.push(
        c.op === 'is'
          ? t('automations.txn.onAccounts', { accounts })
          : t('automations.txn.notOnAccounts', { accounts }),
      )
      continue
    }
    if (c.field === 'tags') {
      const tags = joinOr(conditionValues(c.value), t)
      rest.push(
        c.op === 'is'
          ? t('automations.txn.tagged', { tags })
          : t('automations.txn.notTagged', { tags }),
      )
      continue
    }
    rest.push(clause(c, options, t))
  }
  const label = where.length
    ? t('automations.txn.whenPostsWhere', { subject, where: where.join(' ') })
    : t('automations.txn.whenPosts', { subject })
  return rest.length ? `${label}, ${rest.join(', ')}` : label
}

/** "payee is Grab or Uber", "description contains “coffee”". */
function clause(c: TxnCondition, options: LabelOptions, t: TFunction): string {
  const named = c.op === 'is' || c.op === 'is_not'
  const value =
    c.field === 'payee' && named
      ? namesOf(options.payees ?? [], c.value, t('automations.txn.aPayee'), t)
      : c.field === 'category'
        ? joinOr(
            conditionValues(c.value).map((v) =>
              v === UNCATEGORIZED
                ? t('automations.condition.uncategorized')
                : ((options.categories ?? []).find((o) => o.id === v)?.label ?? v),
            ),
            t,
          )
        : c.field === 'kind'
          ? joinOr(
              conditionValues(c.value).map((k) => kindName(k, t)),
              t,
            )
          : t('automations.txn.quoted', { text: conditionValueText(c.value) })
  const nounKey =
    c.field === 'payee' && !named ? 'automations.txn.noun.payeeName' : NOUN_KEYS[c.field]
  const opKey = CONDITION_OP_LABEL[c.op]
  return t('automations.txn.clause', {
    field: nounKey ? t(nounKey) : c.field,
    op: opKey ? t(opKey) : c.op,
    value,
  })
}
