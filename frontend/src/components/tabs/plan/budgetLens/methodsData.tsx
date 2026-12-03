// budgetLens/methodsData.tsx — the budgeting methods Plan › Budget offers, ported from the
// Budget Onboarding (cards) design (budget_onboarding/diagrams.jsx, owner 2026-09-25). Every
// string is one line on purpose: the diagram IS the comparison. There are exactly two — in the
// design's own order.
export type MethodId = 'proportional' | 'zero_based'
export type FitId = 'shape' | 'every'

export interface MethodMeta {
  id: MethodId
  /** English name — what the server's engine list and non-translated callers match on. */
  name: string
  /** Catalog keys, translated where they render (never at module load). */
  nameKey: string
  /** A `<b>…</b>` message, rendered through `Trans`. */
  hookKey: string
  effort: 1 | 2 | 3
  /** What happens when you overspend: reported at month end, or it must be covered. */
  stops: 'reports' | 'must-resolve'
  /** Does leftover money stay put? `null` — the method doesn't track it at all. */
  carry: boolean | null
  fit: FitId
  forWhomKey: string
  costKey: string
}

export const METHODS: MethodMeta[] = [
  {
    id: 'proportional',
    name: '50/30/20', // i18n-ignore
    nameKey: 'plan.lens.method.proportional.name',
    hookKey: 'plan.lens.method.proportional.hook',
    effort: 1,
    stops: 'reports',
    carry: null,
    fit: 'shape',
    forWhomKey: 'plan.lens.method.proportional.forWhom',
    costKey: 'plan.lens.method.proportional.cost',
  },
  {
    id: 'zero_based',
    name: 'Zero-Based', // i18n-ignore
    nameKey: 'plan.lens.method.zeroBased.name',
    hookKey: 'plan.lens.method.zeroBased.hook',
    effort: 3,
    stops: 'must-resolve',
    carry: true,
    fit: 'every',
    forWhomKey: 'plan.lens.method.zeroBased.forWhom',
    costKey: 'plan.lens.method.zeroBased.cost',
  },
]

export const FITS: { id: FitId; labelKey: string; color: string }[] = [
  { id: 'shape', labelKey: 'plan.lens.fit.shape', color: '#3b86dd' },
  { id: 'every', labelKey: 'plan.lens.fit.every', color: '#34b08a' },
]

export const methodById = (id: string | null | undefined): MethodMeta | undefined =>
  METHODS.find((m) => m.id === id)

/** A method's name in the interface language; an engine this file has no card for keeps the
 *  name the server gave it. */
export const methodName = (t: (key: string) => string, id: string, fallback: string): string => {
  const m = methodById(id)
  return m ? t(m.nameKey) : fallback
}

export const fitColor = (fit: FitId): string =>
  FITS.find((f) => f.id === fit)?.color ?? 'var(--primary)'
