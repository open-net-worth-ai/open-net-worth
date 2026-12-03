import type { TFunction } from '../../../i18n'
import type { BudgetAppInfo } from '../automations/datasync/budgetApps'

// An app's word for what it holds ("plan" in YNAB, "budget" in Actual), in the interface language.
// `planWord` itself stays English: it is the app's data, and a key here per word it can be.

const ONE: Record<string, string> = {
  plan: 'imports.planWord.plan',
  budget: 'imports.planWord.budget',
}
const MANY: Record<string, string> = {
  plan: 'imports.planWords.plan',
  budget: 'imports.planWords.budget',
}

export const planNoun = (t: TFunction, app: BudgetAppInfo) =>
  ONE[app.planWord] ? t(ONE[app.planWord]!) : app.planWord

export const planNouns = (t: TFunction, app: BudgetAppInfo) =>
  MANY[app.planWord] ? t(MANY[app.planWord]!) : `${app.planWord}s`
