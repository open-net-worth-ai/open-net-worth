// "Is it all yours?" — the create wizard's step 3, reused verbatim by the asset page's
// Ownership editor. Controlled: the caller owns the value, the errors and the save.
import { useId, useState } from 'react'
import type { AssetLoan } from '../../../types/assets'
import {
  Button,
  FormField,
  MoneyField,
  SegmentedControl,
  Select,
  Stack,
  Text,
  TextField,
  type SelectOption,
} from '../../ui'
import { TEXT_CAPS } from './api'
import { canHaveLoan } from './assetCategoryRules'
import {
  DEFAULT_SHARED_PCT,
  NEW_LOAN,
  type OwnershipErrors,
  type OwnershipValue,
} from './assetForms'
import { fmt, loanOptionState } from './assetsData'
import { Icons } from './icons'
import { InlineAddLoan, type LoanFormGate } from './InlineAddLoan'
import { useT, type TFunction } from '../../../i18n'

export type { OwnershipErrors, OwnershipValue } from './assetForms'

export interface OwnershipStepProps {
  category: string
  value: OwnershipValue
  /** One change as a patch — the owner merges it into its newest value with `withOwnership`
   *  (which also starts a share at 50 the moment Shared is picked). */
  onChange(patch: Partial<OwnershipValue>): void
  /** Every loan account; one held by another live asset is shown but can't be picked. */
  loans: AssetLoan[]
  /** The asset being edited, so its own loan stays selectable — null while creating. */
  assetId: string | null
  /** The currency the amount owed is typed in. */
  currency: string
  errors: OwnershipErrors
  /** A money field's text can't be read (true) or can again (false) — its owner must not save. */
  onUnreadable?(field: string, unreadable: boolean): void
  /** The open "Add a loan" form's gate (null once it closes) — the owner asks it before its
   *  primary goes, so an un-added loan is never applied or dropped silently. */
  onLoanForm?(gate: LoanFormGate | null): void
}

type Owner = 'mine' | 'shared'

function loanOptions(
  loans: AssetLoan[],
  assetId: string | null,
  value: OwnershipValue,
  t: TFunction,
) {
  const options: SelectOption[] = [{ value: '', label: t('assets.ownership.noLoan') }]
  for (const loan of loans) {
    const state = loanOptionState(loan, assetId)
    const label = `${loan.name} · ${fmt(loan.balance)}`
    if (typeof state !== 'object') options.push({ value: loan.id, label })
    // A legacy double link (RFC Q7): the loan this asset already has stays its own, even when
    // an older asset holds it too — only a loan held by ANOTHER asset is refused.
    else if (loan.id === value.loanId)
      options.push({
        value: loan.id,
        label: t('assets.ownership.alsoSecures', { label, name: state.heldBy.name }),
      })
    else
      options.push({
        value: loan.id,
        label: t('assets.ownership.secures', { label, name: state.heldBy.name }),
        disabled: true,
      })
  }
  // The linked loan is no longer an active account (archived) — show it, never "No loan".
  const current = value.loanId
  if (current && current !== NEW_LOAN && !loans.some((l) => l.id === current))
    options.push({ value: current, label: t('assets.ownership.inactiveLoan') })
  if (value.newLoan) {
    const { name, owed } = value.newLoan
    options.push({
      value: NEW_LOAN,
      label: t('assets.ownership.newLoanOption', { name, owed: fmt(owed) }),
    })
  }
  return options
}

interface SharePanelProps {
  id: string
  value: OwnershipValue
  onChange(patch: Partial<OwnershipValue>): void
  error: string | undefined
  /** A money field's text can't be read (true) or can again (false) — its owner must not save. */
  onUnreadable?(field: string, unreadable: boolean): void
}

function SharePanel({ id, value, onChange, error, onUnreadable }: SharePanelProps) {
  const t = useT()
  return (
    <div className="as-form">
      <FormField
        label={t('assets.sections.yourShare')}
        htmlFor={`${id}-share`}
        help={t('assets.ownership.shareHelp')}
        error={error}
      >
        <MoneyField
          id={`${id}-share`}
          suffix="%"
          invalid={!!error}
          value={value.sharePct ?? DEFAULT_SHARED_PCT}
          formattedValue={String(value.sharePct ?? DEFAULT_SHARED_PCT)}
          onValueChange={(sharePct) => onChange({ sharePct })}
          onInvalidChange={(bad) => onUnreadable?.('share_pct', bad)}
        />
      </FormField>
      <FormField label={t('assets.ownership.sharedWith')} htmlFor={`${id}-with`}>
        <TextField
          id={`${id}-with`}
          value={value.shareNote}
          maxLength={TEXT_CAPS.shareNote}
          placeholder={t('assets.ownership.sharedWithPlaceholder')}
          onChange={(e) => onChange({ shareNote: e.target.value })}
        />
      </FormField>
    </div>
  )
}

type LoanPickerProps = Omit<OwnershipStepProps, 'category'> & { id: string }

/** "Any loan against it?" — the loan select (or the no-loans note) and "+ Add a loan". */
function LoanPicker(props: LoanPickerProps) {
  const { id, value, onChange, loans, assetId, currency, errors, onUnreadable } = props
  const t = useT()
  const loanRefusal = errors.loan_name ?? errors.loan_owed ?? null
  const [adding, setAdding] = useState(loanRefusal != null)
  // A refused staged loan reopens its form, so the reason shows beside the field it names.
  const [seenRefusal, setSeenRefusal] = useState(loanRefusal)
  if (loanRefusal !== seenRefusal) {
    setSeenRefusal(loanRefusal)
    if (loanRefusal != null) setAdding(true)
  }
  const options = loanOptions(loans, assetId, value, t)

  return (
    <Stack gap="--space-3">
      {options.length > 1 ? (
        <FormField
          label={t('assets.ownership.anyLoan')}
          htmlFor={`${id}-loan`}
          span="full"
          error={errors.loan_account_id}
          help={value.loanId === NEW_LOAN ? t('assets.ownership.addedOnSave') : undefined}
        >
          <Select
            id={`${id}-loan`}
            invalid={!!errors.loan_account_id}
            value={value.loanId}
            options={options}
            onChange={(e) => onChange({ loanId: e.target.value })}
          />
        </FormField>
      ) : (
        <FormField label={t('assets.ownership.anyLoan')} span="full" error={errors.loan_account_id}>
          <Text size="sm" tone="muted">
            {t('assets.ownership.noLoans')}
          </Text>
        </FormField>
      )}
      {adding ? (
        <InlineAddLoan
          initial={value.newLoan}
          currency={currency}
          errors={{ name: errors.loan_name, owed: errors.loan_owed }}
          onAdd={(newLoan) => {
            onChange({ newLoan, loanId: NEW_LOAN })
            setAdding(false)
          }}
          onCancel={() => setAdding(false)}
          onGate={props.onLoanForm}
          onUnreadable={(bad) => onUnreadable?.('loan_owed', bad)}
        />
      ) : (
        <div>
          <Button
            variant="ghost"
            size="sm"
            className="as-flush-ghost"
            iconLeft={Icons.plus!({ width: 13, height: 13 })}
            onClick={() => setAdding(true)}
          >
            {value.newLoan ? t('assets.ownership.editNewLoan') : t('assets.ownership.addLoan')}
          </Button>
        </div>
      )}
    </Stack>
  )
}

export function OwnershipStep(props: OwnershipStepProps) {
  const { category, value, onChange, errors } = props
  const t = useT()
  const id = useId()
  // Only the choice itself — the owner's `withOwnership` starts a new share at 50.
  const pickOwner = (owner: Owner) => onChange({ shared: owner === 'shared' })
  // A loan an asset already has stays visible whatever its category, so it can be unlinked.
  const showLoan = canHaveLoan(category) || value.loanId !== '' || value.newLoan != null

  return (
    <Stack gap="--space-6">
      <SegmentedControl<Owner>
        ariaLabel={t('assets.ownership.question')}
        autoFocus
        options={[
          { value: 'mine', label: t('assets.ownership.allMine') },
          { value: 'shared', label: t('assets.ownership.shared') },
        ]}
        value={value.shared ? 'shared' : 'mine'}
        onChange={pickOwner}
      />
      {value.shared && (
        <SharePanel
          id={id}
          value={value}
          onChange={onChange}
          error={errors.share_pct}
          onUnreadable={props.onUnreadable}
        />
      )}
      {showLoan && <LoanPicker id={id} {...props} />}
    </Stack>
  )
}
