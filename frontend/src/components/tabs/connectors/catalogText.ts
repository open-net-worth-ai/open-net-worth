import { LOCALES, type MessageKey, type TFunction } from '../../../i18n'
import type { ConnectorCategory } from './model'
import type { DirectoryRow } from './catalog'

// catalog.ts stays English: it is projected into backend/services/connector_directory.json, and a
// drift test pins that snapshot. So its display text is translated at RENDER, by entry id. A field
// with no key — a brand name, or a native connector whose text comes from the backend — falls
// through unchanged.
const hasKey = (key: string) => Object.prototype.hasOwnProperty.call(LOCALES.en.messages, key)

export function catalogText(
  t: TFunction,
  id: string,
  field: 'name' | 'sub' | 'desc',
  fallback: string,
): string {
  const key = `connectors.catalog.${id}.${field}`
  return hasKey(key) ? t(key) : fallback
}

/** A directory row with its catalog text in the interface language — what search, sort and
 *  every card read, so a German search finds the German subtitle. */
export function localizeRow(t: TFunction, d: DirectoryRow): DirectoryRow {
  return {
    ...d,
    name: catalogText(t, d.id, 'name', d.name),
    sub: catalogText(t, d.id, 'sub', d.sub),
    desc: catalogText(t, d.id, 'desc', d.desc),
  }
}

// The category VALUES are enums the filter compares; only their display is translated.
const CATEGORY_KEYS: Record<ConnectorCategory, MessageKey> = {
  Accounting: 'connectors.catalog.category.accounting',
  Banking: 'connectors.catalog.category.banking',
  Brokerage: 'connectors.catalog.category.brokerage',
  Browsing: 'connectors.catalog.category.browsing',
  Crypto: 'connectors.catalog.category.crypto',
  'Custom API': 'connectors.catalog.category.customApi',
  'Economic data': 'connectors.catalog.category.economicData',
  Email: 'connectors.catalog.category.email',
  Expenses: 'connectors.catalog.category.expenses',
  Filings: 'connectors.catalog.category.filings',
  'Market data': 'connectors.catalog.category.marketData',
  Messaging: 'connectors.catalog.category.messaging',
  Payments: 'connectors.catalog.category.payments',
  Research: 'connectors.catalog.category.research',
  Tax: 'connectors.catalog.category.tax',
  Voice: 'connectors.catalog.category.voice',
  'Web search': 'connectors.catalog.category.webSearch',
}

/** Display label of a category chip; an unknown value shows as written. */
export function categoryLabel(t: TFunction, category: string): string {
  const key = CATEGORY_KEYS[category as ConnectorCategory]
  return key ? t(key) : category
}
