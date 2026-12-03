import { useT } from '../../../../i18n'
import { Panel } from '../ds'

type ServiceCostRow = [label: string, cost: number, calls: number]

export function SearchFetchCostPanel({
  rows,
  formatCost,
  periodLabel,
}: {
  rows: ServiceCostRow[]
  formatCost: (value: number) => string
  periodLabel: string
}) {
  const t = useT()
  const total = rows.reduce((sum, [, cost]) => sum + cost, 0)

  return (
    <Panel
      title={t('settings.searchCost.title')}
      sub={t('settings.searchCost.sub')}
      actions={
        <div className="rd-service-cost-total">
          <span>{t('settings.searchCost.total', { period: periodLabel })}</span>
          <strong>{formatCost(total)}</strong>
        </div>
      }
    >
      {rows.length ? (
        <div className="rd-service-cost-table-wrap">
          <table className="rd-service-cost-table">
            <thead>
              <tr>
                <th scope="col">{t('settings.searchCost.provider')}</th>
                <th scope="col">{t('settings.searchCost.cost')}</th>
                <th scope="col">{t('settings.searchCost.calls')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(([label, cost, calls]) => (
                <tr key={label}>
                  <td>{label}</td>
                  <td>{formatCost(cost)}</td>
                  <td>
                    {t('settings.searchCost.callCount', {
                      count: calls,
                      n: calls.toLocaleString(),
                    })}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="rd-service-cost-empty">{t('settings.searchCost.empty')}</div>
      )}
    </Panel>
  )
}
