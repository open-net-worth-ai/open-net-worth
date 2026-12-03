// A category's kinds and the names the app shows for them — shared by the Add category dialog
// and the dashboard's report filter, so both say the same thing in the same order.

import { t } from '../../../i18n'

export type CatKind = 'income' | 'expense' | 'transfer' | 'investment'

export const KIND_ORDER: CatKind[] = ['expense', 'income', 'transfer', 'investment']
/** Translated on every read, so the dashboard and the dialog follow the interface language. */
export const KIND_LABEL = {} as Record<CatKind, string>
for (const kind of KIND_ORDER) {
  Object.defineProperty(KIND_LABEL, kind, {
    enumerable: true,
    get: () => t(`accounts.categoryKinds.${kind}`),
  })
}
