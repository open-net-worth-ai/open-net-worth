// What each asset category asks, and how its steps and sections are worded. Shared by the
// create wizard and the asset page's section editors, so a create step and the editor built
// from it can never disagree about a category.
import { t } from '../../../i18n'

/** A guided detail: its label (also the saved fact's label), a stable key, a placeholder. */
export type FactPrompt = [label: string, key: string, placeholder: string]

export const COMMON_FACTS: FactPrompt[] = [
  ['Where it’s kept', 'kept', 'Home safe / bank vault / on the wall'],
]

// Per-category prompts. Each saves as a fact on the asset. The last two rows are the ones an
// insurer or executor asks first, so every category gets them.
export const CATEGORY_FACTS: Record<string, FactPrompt[]> = {
  property: [
    ['Address or unit', 'address', '#14-02, 88 Marina Rise'],
    ['Tenure', 'tenure', 'Freehold / 99-yr'],
    ['Floor area', 'area', '1,184 sqft'],
    ['Tenanted', 'tenant', 'No / S$3,800 pm'],
  ],
  vehicle: [
    ['Plate number', 'plate', 'SLA 4417 X'],
    ['COE expires', 'coe', 'Feb 2032'],
    ['Mileage', 'odo', '41,200 km'],
  ],
  watch: [
    ...COMMON_FACTS,
    ['Brand & reference', 'ref', 'Rolex 124060'],
    ['Serial number', 'serial', 'optional'],
    ['Box & papers', 'papers', 'Yes / No'],
  ],
  art: [
    ...COMMON_FACTS,
    ['Artist', 'artist', 'Tan Swie Hian'],
    ['Medium & year', 'medium', 'Ink on paper, 1998'],
    ['Provenance', 'prov', 'Gallery invoice 2021'],
  ],
  metal: [
    ...COMMON_FACTS,
    ['Weight', 'weight', '300 g'],
    ['Purity', 'purity', '999.9'],
    ['Form & serial', 'form', '3 × 100g PAMP bars'],
  ],
  policy: [
    ['Insurer', 'insurer', 'Great Eastern'],
    ['Policy number', 'polno', 'GE-4471-2093'],
    ['Sum assured', 'sumass', 'S$60,000'],
    ['Premium', 'premium', 'S$3,600 / yr'],
  ],
  other: [...COMMON_FACTS, ['Detail', 'detail', 'optional']],
}

/** A prompt's label and placeholder as shown — the saved label stays the English one above (it
 *  is how a saved fact is matched back to its prompt), the screen shows it in the reader's
 *  language. */
export function factLabel(prompt: FactPrompt): string {
  return t(`assets.fact.${prompt[1]}`)
}

export function factPlaceholder(prompt: FactPrompt): string {
  return t(`assets.fact.${prompt[1]}Placeholder`)
}

/** A category's guided detail prompts — its own, else just where it's kept. */
export function guidedFactsFor(category: string | null): FactPrompt[] {
  return category ? (CATEGORY_FACTS[category] ?? COMMON_FACTS) : COMMON_FACTS
}

const NAME_PLACEHOLDERS = new Set([
  'property',
  'vehicle',
  'watch',
  'art',
  'metal',
  'policy',
  'other',
])

export function namePlaceholder(category: string): string {
  return NAME_PLACEHOLDERS.has(category)
    ? t(`assets.rules.namePlaceholder.${category}`)
    : t('assets.rules.namePlaceholderDefault')
}

function isCustom(category: string): boolean {
  return category.startsWith('c_')
}

/** Portable things get a "Where it's kept" — never a building, a car or a policy. */
export function canHaveStorageLocation(category: string): boolean {
  return ['watch', 'art', 'metal', 'other'].includes(category) || isCustom(category)
}

/** Only things a loan is typically secured against ask "Any loan against it?". */
export function canHaveLoan(category: string): boolean {
  return category === 'property' || category === 'vehicle' || isCustom(category)
}

/** "Is this insured" means nothing for a policy — it IS the insurance. */
export function showsInsured(category: string): boolean {
  return category !== 'policy'
}

export function valueLabel(category: string): string {
  return category === 'policy' ? t('assets.rules.cashValueToday') : t('assets.rules.worthToday')
}

export function valueHelp(category: string): string {
  return category === 'policy' ? t('assets.rules.cashValueHelp') : t('assets.rules.worthHelp')
}

// A value's note is usually where the figure came from — the usual source, by category.
const NOTE_PLACEHOLDERS = new Set(['property', 'vehicle', 'watch', 'art', 'metal', 'policy'])

export function notePlaceholder(category: string): string {
  return NOTE_PLACEHOLDERS.has(category)
    ? t(`assets.rules.notePlaceholder.${category}`)
    : t('assets.rules.notePlaceholderDefault')
}

// An asset's attachments are the paperwork that goes with it — not evidence for its value.
const ATTACHMENT_HINTS = new Set(['property', 'vehicle', 'watch', 'art', 'metal', 'policy'])

/** The empty Documents tab's line: the documents this kind of asset usually comes with. */
export function attachmentsHint(category: string): string {
  return ATTACHMENT_HINTS.has(category)
    ? t(`assets.rules.attachmentsHint.${category}`)
    : t('assets.rules.attachmentsHintDefault')
}

export interface PurchaseCopy {
  /** The purchase step's question — its subtitle reads "Step 4 of 4 · {question}". */
  question: string
  intro: string
  costLabel: string
  dateLabel: string
  /** The asset page's Purchase group: its title, and its "+" chip while nothing is recorded. */
  cardTitle: string
  chipLabel: string
  /** The step's intro when an existing asset's Purchase is edited — no "Optional". */
  editIntro: string
  /** The value chart's dashed line at `cost`. */
  chartLabel: string
}

const COPY_FIELDS: (keyof PurchaseCopy)[] = [
  'question',
  'intro',
  'costLabel',
  'dateLabel',
  'cardTitle',
  'chipLabel',
  'editIntro',
  'chartLabel',
]

// A policy's `cost` is premiums paid so far and its `cost_date` the day it started — there is
// no purchase point, so none of its copy (assets.premiums.*) mentions one.
export function purchaseCopy(category: string): PurchaseCopy {
  const group = category === 'policy' ? 'premiums' : 'purchase'
  return Object.fromEntries(
    COPY_FIELDS.map((f) => [f, t(`assets.${group}.${f}`)]),
  ) as unknown as PurchaseCopy
}

/** Drops blank rows (both sides trimmed empty) — a free-typed label/value editor accumulates
 *  cruft (an added-then-abandoned row) that shouldn't reach the wire. */
export function sanitizeFacts(facts: [string, string][]): [string, string][] {
  return facts.map(([k, v]) => [k.trim(), v.trim()] as [string, string]).filter(([k, v]) => k && v)
}
