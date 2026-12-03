// Copy for "the list has nothing to show" — pure, no React.
//
// This is the one deliberate ADDITION to the prototype's list (which renders a single
// generic `Empty`), and it exists because three real defects were found in the outgoing
// Connectors tab, all of them here:
//
//   1. A family whose rows were all filtered out rendered a BLANK section with no
//      explanation. Spec §1: selecting a family tab with nothing in it shows the standard
//      empty state with a Browse & add action, "not a bare page". Every input combination
//      below resolves to real copy, so there is no path to a blank list.
//   2. The copy was templated off the raw segment key, rendering literally "No mcp
//      connectors". Nothing here ever reads a key — only `FamilySection.title`.
//   3. The CTA opened the UNFILTERED directory, dumping a user who had explicitly
//      filtered to one family into the full catalog. `actionFamily` is always the family
//      they are already looking at.

import { t as moduleT, type TFunction } from '../../../i18n'
import { FAMILY_SECTIONS, type FamilyKey, type FamilyTab, type StatusFilter } from './model'

/** What each family is for — one line, shared by the empty state and an empty tab's picks.
 *  Message keys: render through `t`. */
export const FAMILY_BLURB: Record<FamilyKey, string> = {
  channels: 'connectors.emptyState.blurbChannels',
  data: 'connectors.emptyState.blurbData',
  web: 'connectors.emptyState.blurbWeb',
  mcp: 'connectors.emptyState.blurbMcp',
  apis: 'connectors.emptyState.blurbApis',
}

/** The family's human-readable title, or null on the All tab. NEVER the raw key. */
export function familyTitle(tab: FamilyTab, t: TFunction = moduleT): string | null {
  if (tab === 'all') return null
  const section = FAMILY_SECTIONS.find((s) => s.key === tab)
  return section ? t(section.titleKey) : null
}

export interface EmptyStateCopy {
  title: string
  body: string
  actionLabel: string
  /** The family the Browse & add action opens the directory ON — never widened to `all`. */
  actionFamily: FamilyTab
}

export interface EmptyStateInput {
  /** The masthead search box, raw — trimmed here. */
  query: string
  tab: FamilyTab
  statusFilter: StatusFilter
}

/**
 * Why the list is empty, and the way out. Total over its inputs: every combination
 * returns copy plus a pre-scoped action, so an empty list is always explained.
 * `t` is the caller's (a component's `useT()`); the default serves the tests.
 */
export function emptyStateFor(
  { query, tab, statusFilter }: EmptyStateInput,
  t: TFunction = moduleT,
): EmptyStateCopy {
  const q = query.trim()
  const family = familyTitle(tab, t)
  const action = { actionLabel: t('connectors.emptyState.browseAdd'), actionFamily: tab }

  if (q) {
    return {
      ...action,
      title: t('connectors.emptyState.noMatchTitle', { query: q }),
      body: t('connectors.emptyState.noMatchBody'),
    }
  }

  if (statusFilter === 'attention') {
    return {
      ...action,
      title: family
        ? t('connectors.emptyState.attentionTitleIn', { family })
        : t('connectors.emptyState.attentionTitle'),
      body: t('connectors.emptyState.attentionBody'),
    }
  }

  if (statusFilter === 'connected') {
    return {
      ...action,
      title: family
        ? t('connectors.emptyState.connectedTitleIn', { family })
        : t('connectors.emptyState.connectedTitle'),
      body: t('connectors.emptyState.connectedBody'),
    }
  }

  if (family) {
    return {
      ...action,
      title: t('connectors.emptyState.familyEmptyTitle', { family }),
      body: t('connectors.emptyState.familyEmptyBody', {
        blurb: t(FAMILY_BLURB[tab as FamilyKey]),
      }),
    }
  }

  return {
    ...action,
    title: t('connectors.emptyState.noConnectorsTitle'),
    body: t('connectors.emptyState.noConnectorsBody'),
  }
}
