// One provider account in the connector "Accounts" list: what it is (type icon, name, last four,
// balance) and its next step — Add it as a new account or Link it to an existing one, or, once
// linked, show where it lands with a quiet Unlink.
import { Plus } from 'lucide-react'
import { useState } from 'react'
import { useT } from '../../../i18n'
import { Button } from '../../ui'
import { AccIcon } from '../accounts/ds'
import { AddAccountSelect } from '../accounts/pickers'
import type { Account } from '../accounts/types'
import { fCur } from '../accounts/format'
import { TYPE_COLOR, TYPE_ICON } from '../accounts/categories'
import { isOwed, shownBalance, type ProviderAccountRow } from './accountRows'

/** " · Enable Banking" for an account already linked through another connector. */
function linkedElsewhere(a: Account): string | null {
  const labels = (a.externalIds ?? []).map((e) => e.providerLabel || e.source)
  return labels.length ? `· ${labels.join(', ')}` : null
}

interface Props {
  row: ProviderAccountRow
  linkedName: string
  // The app's own accounts, for Link — the same searchable, type-grouped picker as the ledger.
  accounts: Account[]
  // False when the connector isn't answering — a linked row is then a leftover, shown muted.
  live?: boolean
  busy: boolean
  onAdd: () => void
  onLink: (accountId: string) => void
  onUnlink: () => void
}

export function ConnectorAccountRow({
  row,
  linkedName,
  accounts,
  live = true,
  busy,
  onAdd,
  onLink,
  onUnlink,
}: Props) {
  const t = useT()
  const [picking, setPicking] = useState(false)
  const type = row.account_type
  const linked = !!row.linked_account_id
  // One book account may hold one account per connector, so one linked elsewhere is offered —
  // after the free ones and named for its connector, so a pick is never a blind one. A bank
  // account only goes into a book account of its own currency.
  const options = accounts.filter(
    (a) => !row.currency || !a.currency || a.currency.toUpperCase() === row.currency.toUpperCase(),
  )

  return (
    <div className={`conn-acct-row${linked ? ' conn-acct-row--linked' : ''}`}>
      <span
        className="conn-acct-ico"
        style={type ? { color: TYPE_COLOR[type] } : undefined}
        aria-hidden="true"
      >
        <AccIcon name={type ? TYPE_ICON[type] : 'banknote'} size={16} />
      </span>
      <div className="conn-acct-main">
        <div className="conn-acct-name">{row.name}</div>
        <div className="conn-acct-sub">
          {[row.mask ? `•${row.mask}` : '', row.institution || ''].filter(Boolean).join(' · ')}
          {linked && (row.mask || row.institution) ? ' · ' : ''}
          {linked && (
            <span className={live ? 'conn-acct-linked' : 'conn-acct-linked conn-acct-linked--off'}>
              {t('connectors.connectorAccountRow.linkedTo', { name: linkedName })}
            </span>
          )}
        </div>
      </div>
      {shownBalance(row) != null && (
        <div className="conn-acct-bal">
          {fCur(shownBalance(row) as number, row.currency, { cents: true })}
          {isOwed(row) && (
            <span className="conn-acct-owed"> {t('connectors.connectorAccountRow.owed')}</span>
          )}
        </div>
      )}
      <div className="conn-acct-actions">
        {linked ? (
          <Button
            size="sm"
            variant="ghost"
            className="conn-acct-unlink"
            loading={busy}
            onClick={onUnlink}
          >
            {t('connectors.connectorAccountRow.unlink')}
          </Button>
        ) : picking ? (
          <>
            <div
              className="conn-acct-pick"
              role="group"
              aria-label={t('connectors.connectorAccountRow.pickLabel', { name: row.name })}
            >
              <AddAccountSelect
                accounts={options}
                value=""
                note={linkedElsewhere}
                autoOpen
                advance={() => {}}
                onChange={(id) => {
                  setPicking(false)
                  onLink(id)
                }}
              />
            </div>
            <Button size="sm" variant="ghost" onClick={() => setPicking(false)}>
              {t('connectors.common.cancel')}
            </Button>
          </>
        ) : (
          <>
            <Button
              size="sm"
              className="conn-acct-add"
              iconLeft={<Plus size={13} aria-hidden="true" />}
              loading={busy}
              onClick={onAdd}
            >
              {t('connectors.connectorAccountRow.add')}
            </Button>
            {options.length > 0 && (
              <Button
                size="sm"
                variant="ghost"
                className="conn-acct-link"
                aria-label={t('connectors.connectorAccountRow.linkLabel', { name: row.name })}
                onClick={() => setPicking(true)}
              >
                {t('connectors.connectorAccountRow.link')}
              </Button>
            )}
          </>
        )}
      </div>
    </div>
  )
}
