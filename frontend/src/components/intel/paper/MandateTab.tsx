import { Button, EmptyState } from '../../ui'
import type { MandateStatus } from '../../../api/paperTrading'
import { useT } from '../../../i18n'

/** A paper portfolio's mandate against the book as it stands: its goal, then each limit, kept
 *  or not. Prices move, so a limit no trade broke can still be broken now. */
export function MandateTab({
  status,
  onEdit,
}: {
  status: MandateStatus | null
  onEdit?: () => void
}) {
  const t = useT()
  if (!status)
    return (
      <EmptyState
        title={t('intel.paper.mandate.emptyTitle')}
        body={t('intel.paper.mandate.emptyBody')}
        action={
          onEdit && (
            <Button size="sm" variant="primary" onClick={onEdit}>
              {t('intel.paper.mandate.set')}
            </Button>
          )
        }
      />
    )
  return (
    <div className="fol-sec paper-mandate">
      {status.goal && <p className="paper-mandate-goal">{status.goal}</p>}
      {status.rules.length > 0 && (
        <table className="lots-table" aria-label={t('intel.paper.mandate.limitsLabel')}>
          <thead>
            <tr>
              <th>{t('intel.paper.mandate.colLimit')}</th>
              <th>{t('intel.paper.mandate.colSetTo')}</th>
              <th>{t('intel.paper.mandate.colNow')}</th>
            </tr>
          </thead>
          <tbody>
            {status.rules.map((r) => (
              <tr key={r.rule}>
                <td>{r.label}</td>
                <td>{r.limit}</td>
                <td className={r.ok ? 'paper-mandate-ok' : 'paper-mandate-broken'}>
                  {r.ok ? t('intel.paper.mandate.kept') : r.detail}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {onEdit && (
        <div>
          <Button size="sm" variant="secondary" onClick={onEdit}>
            {t('intel.paper.mandate.edit')}
          </Button>
        </div>
      )}
    </div>
  )
}
