import type { ProposedChange } from '../../../types/chat'
import {
  budgetOpLabel,
  budgetOperationHeaderLabel,
  isBudgetChange,
  isBudgetOperationGrant,
  isDestructive,
  isTxnChange,
  permissionSubject,
  permissionTitle,
  stagedTitle,
  txnHeaderLabel,
} from './cardTypes'
import { useT } from '../../../i18n'
import { HANDLED_TYPES_V2, isCodeRunGrant } from './cardTypesV2'

/** The card's title line — what kind of write, and on what — shared by the live card and the
 * read-only diff so the two can never name a change differently. It names the action and its
 * subject ONCE; a body's lead adds only what this can't say (docs/APPROVAL_CARDS.md). A
 * destructive write is toned here, so its lead doesn't need a second red line. */
export function CardHeaderV2({ change }: { change: ProposedChange }) {
  const t = useT()
  const d = change.display || {}
  return (
    <div
      className={`change-preview-header${isDestructive(change) ? ' change-preview-header--danger' : ''}`}
    >
      {change.type === 'update' && t('chat.approval.header.updatePosition')}
      {change.type === 'add' && t('chat.approval.header.addPosition')}
      {change.type === 'remove' && t('chat.approval.header.removePosition')}
      {change.type === 'skill_create' && t('chat.approval.header.createSkill')}
      {change.type === 'skill_update' && t('chat.approval.header.updateSkill')}
      {change.type === 'skill_delete' && t('chat.approval.header.deleteSkill')}
      {change.type === 'lot_acquire' && t('chat.approval.header.recordAcquisition')}
      {change.type === 'lot_delete' && t('chat.approval.header.deleteLot')}
      {change.type === 'lot_dispose' &&
        (d.is_taxable !== false
          ? t('chat.approval.header.recordSale')
          : d.transfer_to_account_name || d.transfer_to_account_id
            ? t('chat.approval.header.recordTransfer')
            : t('chat.approval.header.recordTransferOut'))}
      {change.type === 'record_income' &&
        (d.is_drp ? t('chat.approval.header.recordDrp') : t('chat.approval.header.recordIncome'))}
      {change.type === 'agent_create' && t('chat.approval.header.createAgent')}
      {change.type === 'agent_update' && t('chat.approval.header.updateAgent')}
      {isCodeRunGrant(change) && t('chat.approval.header.runScript')}
      {change.type === 'code_skill_create' && t('chat.approval.header.saveScriptSkill')}
      {change.type === 'external_mcp_call' && (
        <>
          <span className="change-preview-tool">
            {String(d.name || change.tool || t('chat.approval.header.toolCall'))}
          </span>
          {(d.server || change.server_id) && (
            <span className="change-preview-label">{String(d.server || change.server_id)}</span>
          )}
        </>
      )}
      {isBudgetChange(change) && budgetOpLabel(change)}
      {isBudgetOperationGrant(change) && budgetOperationHeaderLabel(change)}
      {isTxnChange(change) && txnHeaderLabel(change)}
      {!HANDLED_TYPES_V2.includes(change.type) &&
        !isBudgetOperationGrant(change) &&
        !isCodeRunGrant(change) &&
        (stagedTitle(change) ?? permissionTitle(change))}
      {permissionSubject(change) && (
        <span className="change-preview-label">{permissionSubject(change)}</span>
      )}
      {(d.symbol || d.name) && !isBudgetChange(change) && change.type !== 'external_mcp_call' && (
        <span className="change-preview-label">
          {d.symbol || d.name}
          {d.venue && ` • ${d.venue}`}
        </span>
      )}
    </div>
  )
}
