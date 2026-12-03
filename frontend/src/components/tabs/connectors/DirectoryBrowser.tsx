// Browse & add — the directory grid (spec §6). Ported VERBATIM from the `else` branch of the
// prototype's directory Modal body.
//
// ONE SCROLL LAYER, ONE FIXED HEIGHT. The previous design nested a fixed-height scrolling grid
// inside the modal's own scrolling body, so the search field and filters scrolled away while the
// results scrolled independently underneath. Here:
//
//   - search + family chips + sort are ONE sticky block pinned to the top of the modal body's
//     scroll (`position: sticky; top: -18px`, with negative margins so it spans the body's full
//     width and its own padding re-establishes the gutter);
//   - the results area holds a 480px floor, so filtering down to two results does not shrink the
//     dialog and the header/footer never move.
//
// Both are inline styles because the prototype styles them inline — connectors.css is a verbatim
// port of the prototype stylesheet and carries no rule for either.

import { useEffect, useRef, useState, type JSX } from 'react'
import { TabSkeleton } from '../../ui'
import { AddYourOwnRow } from './AddYourOwnRow'
import { DirectoryCard } from './DirectoryCard'
import { pickSuggestions } from './directoryRows'
import { Btn, Empty, Tabs } from './primitives'
import { Icons } from './icons'
import { ArrowUpDown, ListFilter } from '../../../ui/icons'
import { CONNECTOR_CATEGORIES, type ConnectorCategory } from './model'
import {
  DIRECTORY_FAMILY_CHIPS,
  filterDirectory,
  type DirectoryRow,
  type DirectoryFamilyFilter,
  type DirectorySort,
} from './catalog'
import { REST_LAUNCHER_ID } from './restApi'
import { useT, type MessageKey } from '../../../i18n'
import { categoryLabel } from './catalogText'

/** The family tabs' labels, by key — `DIRECTORY_FAMILY_CHIPS` carries the English ones. */
const FAMILY_LABEL_KEYS: Record<DirectoryFamilyFilter, MessageKey> = {
  all: 'connectors.directoryBrowser.familyAll',
  channels: 'connectors.directoryBrowser.familyChannels',
  data: 'connectors.directoryBrowser.familyData',
  web: 'connectors.directoryBrowser.familyWeb',
  mcp: 'connectors.directoryBrowser.familyMcp',
  apis: 'connectors.directoryBrowser.familyApis',
}

/** The shared floor for the results area AND every step of the MCP flow, so the dialog never
 *  jumps between them (spec §6 and §7 pin the same number). */
export const MODAL_BODY_MIN_HEIGHT = 480

/** Scroll a tapped category chip to the middle of its one-line row, so the chips past it
 *  (the ones cut off at the edge) come into view. Optional call: jsdom has no scrollIntoView. */
function revealChip(chip: HTMLElement): void {
  // Next frame, after the pick's re-render — run inline, that re-render cancelled the smooth
  // scroll mid-way (the shared tabs hit the same thing).
  requestAnimationFrame(() =>
    chip.scrollIntoView?.({ behavior: 'smooth', block: 'nearest', inline: 'center' }),
  )
}

export interface DirectoryBrowserProps {
  entries: DirectoryRow[]
  /** The connectors read hasn't landed: which entries are installed is unknown. The list waits
   *  — a guess would show Email as "add" with a +, and suggest what the user already has. */
  loading?: boolean
  family: DirectoryFamilyFilter
  onFamily: (family: DirectoryFamilyFilter) => void
  query: string
  onQuery: (query: string) => void
  sort: DirectorySort
  onSort: (sort: DirectorySort) => void
  /** One category, or every one. A card's tag picks it too. */
  category: ConnectorCategory | 'all'
  onCategory: (category: ConnectorCategory | 'all') => void
  onAdd: (entry: DirectoryRow) => void
  onPreview: (entry: DirectoryRow) => void
  onConfigure: (entry: DirectoryRow) => void
}

export function DirectoryBrowser({
  entries,
  loading = false,
  family,
  onFamily,
  query,
  onQuery,
  sort,
  onSort,
  category,
  onCategory,
  onAdd,
  onPreview,
  onConfigure,
}: DirectoryBrowserProps): JSX.Element {
  const t = useT()
  const shown = filterDirectory(entries, family, query, sort, category)
  // Only the categories something in this family actually carries — an option that can only
  // ever produce "No matches" is a dead end.
  const categories = CONNECTOR_CATEGORIES.filter((c) =>
    filterDirectory(entries, family, '', sort, c).some(() => true),
  )
  // Suggested — the same block, cards and rule as the Connectors list's (popular, not added yet,
  // never the generic slot, at most three). It replaced a "Popular" tile row that repeated
  // connectors already added and, unlike the grid, ignored Sort. A shortcut through the DEFAULT
  // view only — once the user has filtered or searched,
  // it is noise competing with the result they asked for.
  // A number describes the thing it sits on, never a combination of filters: a tab is a place,
  // so its count is that kind's total and does not move with a chip or a search; a chip
  // narrows within the current tab, so it counts there. Search changes no number — it only
  // narrows the grid (owner review, 2026-10-31: "MCP 26" dropping to 14 on a chip read as
  // connectors disappearing).
  const familyCount = (f: DirectoryFamilyFilter) =>
    filterDirectory(entries, f, '', sort, 'all').filter((d) => !d.generic).length
  const categoryCount = (c: ConnectorCategory | 'all') =>
    filterDirectory(entries, family, '', sort, c).filter((d) => !d.generic).length
  // The build-your-own slot is pinned ABOVE the grid as its own row, not left as one card
  // among thirty: buried there, people never learned they could add a server we don't list
  // (owner, 2026-10-31). It shows wherever an MCP server could be what you are looking for —
  // the All and MCP views before any category narrows them, and every empty search.
  const custom = entries.find((e) => e.generic)
  const showCustom =
    !!custom && (family === 'all' || family === 'mcp') && category === 'all' && !query.trim()
  // A REST API is the other thing the owner connects themselves, so it shares that row: on All
  // one row offers both, and the MCP and APIs tabs each offer their own. As one card among
  // forty-seven the owner could not find how to add one (2026-11-10).
  const rest = entries.find((e) => e.id === REST_LAUNCHER_ID)
  const showRest =
    !!rest && (family === 'all' || family === 'apis') && category === 'all' && !query.trim()
  const pinned = showCustom || showRest
  const grid = shown.filter((d) => !d.generic && !(showRest && d.id === REST_LAUNCHER_ID))
  const suggested = pickSuggestions(entries, 'all')
  const showSuggested =
    !query.trim() && family === 'all' && category === 'all' && suggested.length > 0

  // A soft shadow under the sticky header once the list has scrolled under it — never at the
  // top, where it would only be one more line (owner review, 2026-10-31).
  const headRef = useRef<HTMLDivElement>(null)
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => {
    const body = headRef.current?.closest('.rd-modal-body')
    if (!body) return
    const onScroll = () => setScrolled(body.scrollTop > 0)
    onScroll()
    body.addEventListener('scroll', onScroll, { passive: true })
    return () => body.removeEventListener('scroll', onScroll)
  }, [])

  // A new tab, chip or search is a new list: start it at the top. Kept scroll left the shorter
  // list a few pixels under the sticky header, and the old cards could show through the fade
  // below it for a frame (owner, 2026-11-16).
  useEffect(() => {
    const body = headRef.current?.closest('.rd-modal-body')
    if (body) body.scrollTop = 0
  }, [family, category, query])

  return (
    // Header to list is 16px, the same step as every gap inside the list — all of it OUTSIDE the
    // header. Padding inside it is solid sheet colour, which showed as a dark band between the
    // chips and the fade once the list scrolled (owner, 2026-10-31).
    <div className="cn-browser" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div
        ref={headRef}
        className={'cn-dirhead' + (scrolled ? ' scrolled' : '')}
        style={{
          position: 'sticky',
          top: -18,
          zIndex: 2,
          background: 'var(--modal-bg)',
          margin: '-18px -20px 0',
          padding: '18px 20px 0',
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
          // No bottom rule: the tabs' own baseline already separates this block, and a second
          // line under the search row boxed it in (owner, 2026-10-31). The solid background
          // still hides cards cleanly as they scroll under it.
        }}
      >
        <div className="cn-dirfilters">
          {/* The KIND of connector is a tab, like the Connectors page's own tabs; what it is
              FOR is a chip below. Two rows of identical pills read as one messy row, with a
              confusing "All" in each (owner review, 2026-10-31). */}
          <Tabs
            tabs={DIRECTORY_FAMILY_CHIPS.map(([k]) => ({
              key: k,
              label: t(FAMILY_LABEL_KEYS[k]),
              count: familyCount(k),
            }))}
            value={family}
            onChange={onFamily}
          />
        </div>
        <div className="cn-dirsearchrow">
          <span className="cn-dirsearch">
            <Icons.search />
            <input
              className="rd-input"
              type="search"
              placeholder={t('connectors.directoryBrowser.searchPlaceholder')}
              value={query}
              onChange={(e) => onQuery(e.target.value)}
              aria-label={t('connectors.directoryBrowser.searchLabel')}
            />
          </span>
          {/* Phone only: Sort as an icon beside search (the text select below is hidden there),
              so the family chips get their row to themselves. A native select laid over the
              icon keeps the platform's own picker and its accessibility. */}
          {/* Phone only, like Sort: the category filter as an icon — the chip row below is
              hidden there, so the header is one line of family chips instead of two. */}
          <label
            className={'cn-sorticon' + (category !== 'all' ? ' on' : '')}
            title={t('connectors.directoryBrowser.category')}
          >
            <ListFilter size={16} aria-hidden />
            <select
              value={category}
              onChange={(e) => onCategory(e.target.value as ConnectorCategory | 'all')}
              aria-label={t('connectors.directoryBrowser.filterByCategory')}
            >
              <option value="all">
                {t('connectors.directoryBrowser.allCategories', { count: categoryCount('all') })}
              </option>
              {categories.map((c) => (
                <option key={c} value={c}>
                  {t('connectors.directoryBrowser.categoryOption', {
                    category: categoryLabel(t, c),
                    count: categoryCount(c),
                  })}
                </option>
              ))}
            </select>
          </label>
          <label className="cn-sorticon" title={t('connectors.directoryBrowser.sort')}>
            <ArrowUpDown size={16} aria-hidden />
            <select
              value={sort}
              onChange={(e) => onSort(e.target.value as DirectorySort)}
              aria-label={t('connectors.directoryBrowser.sortLabel')}
            >
              <option value="popular">{t('connectors.directoryBrowser.popular')}</option>
              <option value="az">{t('connectors.directoryBrowser.az')}</option>
            </select>
          </label>
          <select
            className="rd-select cn-sortselect"
            style={{ width: 'auto' }}
            value={sort}
            onChange={(e) => onSort(e.target.value as DirectorySort)}
            aria-label={t('connectors.directoryBrowser.sortLabel')}
          >
            <option value="popular">{t('connectors.directoryBrowser.sortPopular')}</option>
            <option value="az">{t('connectors.directoryBrowser.sortAz')}</option>
          </select>
        </div>
        {categories.length > 1 ? (
          <div
            className="cn-catrow"
            role="group"
            aria-label={t('connectors.directoryBrowser.filterByCategory')}
          >
            {/* No "All" chip of its own: nothing picked IS all, and a picked chip clears
                when tapped again. The tab above already says "All". */}
            {categories.map((c) => (
              <button
                key={c}
                type="button"
                className={'cn-cat pick' + (category === c ? ' on' : '')}
                aria-pressed={category === c}
                onClick={(e) => {
                  revealChip(e.currentTarget)
                  onCategory(category === c ? 'all' : c)
                }}
              >
                {categoryLabel(t, c)}
                <span className="cn-chipcount" aria-hidden>
                  {categoryCount(c)}
                </span>
              </button>
            ))}
          </div>
        ) : null}
      </div>

      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 16,
          minHeight: MODAL_BODY_MIN_HEIGHT,
        }}
      >
        {loading ? (
          <TabSkeleton
            variant="connectors"
            label={t('connectors.directoryBrowser.loading')}
            header={false}
          />
        ) : (
          <>
            {pinned ? (
              <AddYourOwnRow
                onMcp={showCustom && custom ? () => onAdd(custom) : undefined}
                onRest={showRest && rest ? () => onAdd(rest) : undefined}
              />
            ) : null}

            {showSuggested && (
              <div
                className="cn-suggest"
                aria-label={t('connectors.directoryBrowser.suggestedLabel')}
              >
                <div className="cn-suggest-h">{t('connectors.directoryBrowser.suggested')}</div>
                <div className="cn-suggestgrid swipe">
                  {suggested.map((d) => (
                    <DirectoryCard
                      key={d.id}
                      d={d}
                      suggested
                      onAdd={onAdd}
                      onPreview={onPreview}
                      onConfigure={onConfigure}
                      onCategory={onCategory}
                    />
                  ))}
                </div>
              </div>
            )}

            {/* Labels the full, sortable list only when Suggested sits above it — otherwise the
                grid is the whole view and needs no heading. */}
            {showSuggested ? (
              <div className="cn-suggest-h">{t('connectors.directoryBrowser.allConnectors')}</div>
            ) : null}
            <div className="cn-dirgrid">
              {grid.map((d) => (
                <DirectoryCard
                  key={d.id}
                  d={d}
                  onAdd={onAdd}
                  onPreview={onPreview}
                  onConfigure={onConfigure}
                  onCategory={onCategory}
                />
              ))}
            </div>
            {grid.length === 0 && !pinned ? (
              <Empty
                title={t('connectors.directoryBrowser.noMatches')}
                body={
                  custom || rest
                    ? t('connectors.directoryBrowser.noMatchesBodyOwn')
                    : t('connectors.directoryBrowser.noMatchesBody')
                }
              >
                {custom ? (
                  <Btn variant="primary" onClick={() => onAdd(custom)}>
                    <Icons.plus /> {t('connectors.directoryBrowser.addCustomMcp')}
                  </Btn>
                ) : null}
                {rest ? (
                  <Btn onClick={() => onAdd(rest)}>
                    <Icons.plus /> {t('connectors.directoryBrowser.addRestApi')}
                  </Btn>
                ) : null}
              </Empty>
            ) : null}
          </>
        )}
      </div>
    </div>
  )
}
