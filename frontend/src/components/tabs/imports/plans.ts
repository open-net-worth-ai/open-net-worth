import { authFetch } from '../../../api/client'
import { t } from '../../../i18n'
import { useQueryCache } from '../../../state/queryCache'
import type { BudgetAppInfo } from '../automations/datasync/budgetApps'
import { planNouns } from './planWord'
import { detailOf } from './runs'

export interface Plan {
  id: string
  name: string
  currency: string | null
  encrypted?: boolean
}

/** The plans a saved sign-in can see. */
export function usePlans(app: BudgetAppInfo, enabled: boolean) {
  return useQueryCache<Plan[]>(
    `${app.apiPrefix}/budgets`,
    async () => {
      const r = await authFetch(`${app.apiPrefix}/budgets`)
      if (!r.ok)
        throw new Error(
          await detailOf(
            r,
            t('imports.ynab.listAppPlansFailed', { name: app.name, plans: planNouns(t, app) }),
          ),
        )
      return ((await r.json()) as { budgets: Plan[] }).budgets
    },
    { enabled },
  )
}
