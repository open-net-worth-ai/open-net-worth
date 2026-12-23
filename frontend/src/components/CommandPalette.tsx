import { LuciusMark } from '../ui/LuciusMark'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Modal, TextField } from './ui'
import { Badge } from './ui/Badge'
import { authFetch } from '../api/client'
import { fetchCachedQuery } from '../state/queryCache'
import { ACCOUNTS_KEY, CATEGORIES_KEY, fetchJson } from '../hooks/serverState'
import type { ComputedRow } from '../types/portfolio'
import { gateAndRankLocalIds, orderGroups } from './cmdkAssemble'
import { translate, useT, type MessageKey } from '../i18n'
import { useFlag } from '../hooks/useFlag'
import { setYearWrapOpen } from '../state/yearWrapOpen'

// Every sidebar destination the palette can jump to. Kept here (not imported from
// App) so the palette stays a self-contained leaf — the labels mirror App.TAB_LABELS.
type PaletteTab =
  | 'lucius'
  | 'dashboard'
  | 'inbox'
  | 'investments'
  | 'accounts'
  | 'assets'
  | 'commitments'
  | 'plan'
  | 'intel'
  | 'skills'
  | 'automations'
  | 'build'
  | 'profile'
  | 'connectors'
  | 'settings'

const TAB_DESTINATIONS: { tab: PaletteTab; labelKey: MessageKey; hintKey: MessageKey }[] = [
  {
    tab: 'lucius',
    labelKey: 'shell.palette.tab.lucius',
    hintKey: 'shell.palette.tab.luciusHint',
  },
  {
    tab: 'dashboard',
    labelKey: 'shell.palette.tab.dashboard',
    hintKey: 'shell.palette.tab.dashboardHint',
  },
  {
    tab: 'investments',
    labelKey: 'shell.palette.tab.investments',
    hintKey: 'shell.palette.tab.investmentsHint',
  },
  {
    tab: 'accounts',
    labelKey: 'shell.palette.tab.accounts',
    hintKey: 'shell.palette.tab.accountsHint',
  },
  {
    tab: 'assets',
    labelKey: 'shell.palette.tab.assets',
    hintKey: 'shell.palette.tab.assetsHint',
  },
  {
    tab: 'plan',
    labelKey: 'shell.palette.tab.plan',
    hintKey: 'shell.palette.tab.planHint',
  },
  {
    tab: 'commitments',
    labelKey: 'shell.palette.tab.commitments',
    hintKey: 'shell.palette.tab.commitmentsHint',
  },
  {
    tab: 'intel',
    labelKey: 'shell.palette.tab.intel',
    hintKey: 'shell.palette.tab.intelHint',
  },
  {
    tab: 'skills',
    labelKey: 'shell.palette.tab.skills',
    hintKey: 'shell.palette.tab.skillsHint',
  },
  {
    tab: 'automations',
    labelKey: 'shell.palette.tab.automations',
    hintKey: 'shell.palette.tab.automationsHint',
  },
  {
    tab: 'profile',
    labelKey: 'shell.palette.tab.profile',
    hintKey: 'shell.palette.tab.profileHint',
  },
  {
    tab: 'connectors',
    labelKey: 'shell.palette.tab.connectors',
    hintKey: 'shell.palette.tab.connectorsHint',
  },
  {
    tab: 'settings',
    labelKey: 'shell.palette.tab.settings',
    hintKey: 'shell.palette.tab.settingsHint',
  },
]

interface AccountLite {
  id: string
  name: string
  type: string
  currency: string
}

interface CategoryLite {
  id: string
  label: string
}

interface MarketResult {
  symbol: string
  name: string
  asset_class: 'equity' | 'crypto' | 'commodity'
  exchange: string
  price_source: 'yahoo' | 'coingecko'
  price_source_id: string
}

// A single actionable command. `group` clusters it in the rendered list; `keywords`
// (lowercased haystack) is what the fuzzy matcher scores against; `run` performs it.
interface Command {
  id: string
  group:
    | 'Quick actions'
    | 'Tabs'
    | 'Accounts'
    | 'Holdings'
    | 'Categories'
    | 'Markets'
    | 'Ask Lucius'
  label: string
  hint?: string
  keywords: string
  run: () => void
  // Market-specific rendering extras
  _market?: MarketResult
  // Ask-Lucius marker
  _isAskLucius?: boolean
}

const GROUP_ORDER: Command['group'][] = [
  'Quick actions',
  'Tabs',
  'Accounts',
  'Holdings',
  'Categories',
  'Markets',
  'Ask Lucius',
]

// Sentinel id for the synthetic Ask Lucius row (never a real Command.id — those are all
// prefixed qa-/tab-/acct-/hold-/cat-/mkt-). The active selection is tracked by this stable
// id, not a bare index, so an async `flat` rebuild (e.g. market results landing mid-nav)
// can't silently retarget the highlight onto an unrelated row (I8 review).
const ASK_LUCIUS_ID = '__ask-lucius__'

// Ask Lucius takes the default Enter highlight when looksLikeQuestion or !hasStrongMatch.

// First words that suggest a natural-language question rather than a symbol/name lookup.
const QUESTION_STARTERS = new Set([
  'how',
  'what',
  'why',
  'when',
  'where',
  'who',
  'should',
  'can',
  'did',
  'do',
  'is',
  'are',
  'show',
  'list',
  'find',
  'compare',
  'explain',
])

export interface CommandPaletteProps {
  open: boolean
  onClose: () => void
  onNavigate: (tab: PaletteTab) => void
  onOpenChat: (query?: string, opts?: { fresh?: boolean }) => void
  // Portfolio rows already loaded by App (holdings + account rows). We read only
  // labels/tickers here — never amounts — so privacy mode is respected by design.
  rows: ComputedRow[]
  // Deep-link the Accounts register to a category for the current month (mirrors
  // the Planning Activity → Accounts deep-link via App's cashFilter).
  onCategoryFilter: (category: string, month: string) => void
  // Open a holding's per-asset detail (App's openAssetDetail — ADR 0007). Used by
  // the Holdings results so a ticker jumps straight to its detail, not the tab.
  onOpenAsset: (row: {
    instrument_id?: string
    label?: string
    ticker?: string
    assetClass?: string
    priceSource?: string
    priceSourceId?: string
  }) => void
}

function looksLikeQuestion(query: string): boolean {
  const trimmed = query.trim()
  if (trimmed.endsWith('?')) return true
  const words = trimmed.split(/\s+/)
  if (words.length >= 4) return true
  const first = words[0]?.toLowerCase() ?? ''
  return QUESTION_STARTERS.has(first)
}

// Asset-class glyph for the Markets tier icon column.
function assetClassGlyph(assetClass: string): string {
  if (assetClass === 'crypto') return '₿'
  if (assetClass === 'commodity') return '◆'
  return '◈' // equity / ETF / default
}

// Badge label for the Markets tier.
function assetClassLabelKey(assetClass: string): MessageKey {
  if (assetClass === 'crypto') return 'shell.palette.assetClass.crypto'
  if (assetClass === 'commodity') return 'shell.palette.assetClass.commodity'
  return 'shell.palette.assetClass.equity'
}

// The rendered group headings. `group` itself is a logic value (ordering, Markets branch).
const GROUP_LABEL_KEYS: Record<Command['group'], MessageKey> = {
  'Quick actions': 'shell.palette.group.quickActions',
  Tabs: 'shell.palette.group.tabs',
  Accounts: 'shell.palette.group.accounts',
  Holdings: 'shell.palette.group.holdings',
  Categories: 'shell.palette.group.categories',
  Markets: 'shell.palette.group.markets',
  'Ask Lucius': 'shell.palette.group.askLucius',
}

const currentMonth = (): string => new Date().toISOString().slice(0, 7)

export function CommandPalette({
  open,
  onClose,
  onNavigate,
  onOpenChat,
  rows,
  onCategoryFilter,
  onOpenAsset,
}: CommandPaletteProps) {
  const t = useT()
  const yearWrapOn = useFlag('year_wrap')
  const [query, setQuery] = useState('')
  // The active item's stable id (a Command.id, ASK_LUCIUS_ID, or null for "no explicit
  // selection yet" — resolved to a render index by the `activeIdx` memo below).
  const [activeId, setActiveId] = useState<string | null>(null)
  const [accounts, setAccounts] = useState<AccountLite[]>([])
  const [categories, setCategories] = useState<CategoryLite[]>([])
  const [marketResults, setMarketResults] = useState<MarketResult[]>([])
  const [marketLoading, setMarketLoading] = useState(false)
  const listRef = useRef<HTMLDivElement>(null)
  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const abortController = useRef<AbortController | null>(null)
  const marketCache = useRef<Map<string, MarketResult[]>>(new Map())
  // The (normalized) query that the current `marketResults` state was actually fetched for —
  // lets the `filtered` memo (read at render time, so this must be state, not a ref) detect
  // the ~250ms debounce window where `query` has already moved on but `marketResults` still
  // holds the previous query's rows.
  const [marketResultsQuery, setMarketResultsQuery] = useState('')
  // Tracks whether the user has moved the selection with the arrow keys for the
  // current query, so late-arriving market results (which grow askLuciusIdx) don't
  // stomp their position. Cleared whenever the query text itself changes.
  const userNavigated = useRef(false)
  const routedQuery = useRef<string | null>(null)
  // Mirrors `query` into a ref so the async market-search callback below can check
  // staleness against the LIVE value — reading the `query` state var directly there
  // would close over the render that scheduled the timeout, which never changes, so
  // that comparison was always true-vs-itself and could never detect a superseded
  // request (e.g. a typo like "pltrr" corrected to "pltr" before the "pltrr" fetch
  // resolves) — letting the older, irrelevant response clobber the newer one.
  const latestQueryRef = useRef(query)
  useEffect(() => {
    latestQueryRef.current = query
  }, [query])

  // Reset query + selection each time the palette opens (the Modal remounts its
  // card, so a fresh open always starts clean). Initial focus is handled by the
  // Modal honoring the input's `data-autofocus` marker — plain `autoFocus` loses
  // to the Modal's focus-trap, which would otherwise land on the × button.
  // Deferred off the effect body to avoid the cascading-render lint (mirrors the
  // useBudget pattern).
  useEffect(() => {
    if (!open) return
    void Promise.resolve().then(() => {
      setQuery('')
      setActiveId(null)
      setMarketResults([])
      setMarketLoading(false)
      setMarketResultsQuery('')
    })
  }, [open])

  // Lazy-load accounts + categories the first time the palette opens (best-effort;
  // holdings come from the already-loaded `rows`, so no extra fetch for those).
  useEffect(() => {
    if (!open) return
    if (accounts.length === 0) {
      fetchCachedQuery<AccountLite[]>(ACCOUNTS_KEY, () => fetchJson<AccountLite[]>(ACCOUNTS_KEY))
        .then((data) => Array.isArray(data) && setAccounts(data))
        .catch(() => {})
    }
    if (categories.length === 0) {
      fetchCachedQuery<CategoryLite[]>(CATEGORIES_KEY, () =>
        fetchJson<CategoryLite[]>(CATEGORIES_KEY),
      )
        .then((data) => Array.isArray(data) && setCategories(data))
        .catch(() => {})
    }
  }, [open]) // eslint-disable-line react-hooks/exhaustive-deps

  // Debounced market search: fires ~250ms after the query settles (>= 2 chars).
  useEffect(() => {
    const q = query.trim()

    if (q.length < 2) {
      // Clear prior results and cancel any pending search.
      if (debounceTimer.current) clearTimeout(debounceTimer.current)
      abortController.current?.abort()
      setMarketResultsQuery(q.toLowerCase())
      setMarketResults([])
      setMarketLoading(false)
      return
    }

    // Return cached results immediately (no loading flash on repeat keystrokes).
    const normalized = q.toLowerCase()
    if (marketCache.current.has(normalized)) {
      setMarketResultsQuery(normalized)
      setMarketResults(marketCache.current.get(normalized)!)
      setMarketLoading(false)
      return
    }

    setMarketLoading(true)
    if (debounceTimer.current) clearTimeout(debounceTimer.current)

    debounceTimer.current = setTimeout(async () => {
      // Abort any prior in-flight request.
      abortController.current?.abort()
      const ctrl = new AbortController()
      abortController.current = ctrl

      try {
        const res = await authFetch(`/api/intel/assets/search?q=${encodeURIComponent(q)}&limit=8`, {
          signal: ctrl.signal,
        })
        // Guard: ignore stale response if query has already changed.
        if (latestQueryRef.current.trim().toLowerCase() !== normalized) return
        if (!res.ok) {
          setMarketResultsQuery(normalized)
          setMarketResults([])
          setMarketLoading(false)
          return
        }
        const data = (await res.json()) as MarketResult[]
        const results = Array.isArray(data) ? data : []
        marketCache.current.set(normalized, results)
        setMarketResultsQuery(normalized)
        setMarketResults(results)
        setMarketLoading(false)
      } catch (err) {
        if ((err as { name?: string }).name === 'AbortError') return
        if (latestQueryRef.current.trim().toLowerCase() !== normalized) return
        setMarketResultsQuery(normalized)
        setMarketResults([])
        setMarketLoading(false)
      }
    }, 250)

    return () => {
      if (debounceTimer.current) clearTimeout(debounceTimer.current)
    }
  }, [query]) // eslint-disable-line react-hooks/exhaustive-deps

  const go = (tab: PaletteTab) => {
    onNavigate(tab)
    onClose()
  }

  // Build the full command set (re-derived when source data changes, not per keystroke).
  const commands = useMemo<Command[]>(() => {
    const out: Command[] = []

    // Quick actions — wired to existing affordances where trivial; else navigate.
    out.push({
      id: 'qa-chat',
      group: 'Quick actions',
      label: t('shell.palette.openChat'),
      hint: t('shell.palette.openChatHint'),
      keywords: 'open lucius chat assistant ai ask',
      run: () => {
        onOpenChat()
        onClose()
      },
    })
    out.push({
      id: 'qa-add-txn',
      group: 'Quick actions',
      label: t('shell.palette.addTransaction'),
      hint: t('shell.palette.addTransactionHint'),
      keywords: 'add transaction expense income spend log accounts',
      run: () => go('accounts'),
    })
    out.push({
      id: 'qa-new-goal',
      group: 'Quick actions',
      label: t('shell.palette.newGoal'),
      hint: t('shell.palette.newGoalHint'),
      keywords: 'new goal target savings plan',
      run: () => go('plan'),
    })
    if (yearWrapOn) {
      out.push({
        id: 'qa-year-wrap',
        group: 'Quick actions',
        label: t('shell.palette.yearWrap'),
        hint: t('shell.palette.yearWrapHint'),
        keywords: 'year wrap wrapped review recap annual net worth share',
        run: () => {
          setYearWrapOpen(true)
          go('dashboard')
        },
      })
    }

    // Tabs.
    for (const d of TAB_DESTINATIONS) {
      const label = t(d.labelKey)
      const hint = t(d.hintKey)
      // The English words stay searchable in every language.
      const en = `${translate('en', d.labelKey)} ${translate('en', d.hintKey)}`
      out.push({
        id: `tab-${d.tab}`,
        group: 'Tabs',
        label,
        hint,
        keywords: `${label} ${hint} ${en} tab go to`,
        run: () => go(d.tab),
      })
    }

    // Accounts → jump to the Accounts tab. (No balances surfaced — privacy-safe.)
    for (const a of accounts) {
      out.push({
        id: `acct-${a.id}`,
        group: 'Accounts',
        label: a.name,
        hint: `${a.type.replace(/_/g, ' ')} • ${a.currency}`,
        keywords: `${a.name} ${a.type} ${a.currency} account`,
        run: () => go('accounts'),
      })
    }

    // Holdings / instruments → open the per-asset detail (ADR 0007), falling back
    // to the Investments tab when the row has no instrument_id to open. Source from
    // already-loaded rows; a market row carries a ticker (account rows don't).
    const seen = new Set<string>()
    for (const r of rows) {
      const isMarket = !!r.ticker || ['equity', 'crypto', 'commodity'].includes(r.asset_class)
      if (!isMarket) continue
      const sym = r.symbol || r.ticker || ''
      const key = `${r.label}|${sym}`
      if (seen.has(key)) continue
      seen.add(key)
      const instrumentId = r.instrument_id
      const label = r.label
      const ticker = r.ticker
      out.push({
        id: `hold-${r.position_id || key}`,
        group: 'Holdings',
        label: r.label || sym,
        hint: [sym, r.asset_class].filter(Boolean).join(' • '),
        keywords: `${r.label} ${sym} ${r.ticker} ${r.asset_class} holding instrument`,
        run: () => {
          if (instrumentId) {
            onOpenAsset({ instrument_id: instrumentId, label, ticker })
            onClose()
          } else {
            go('investments')
          }
        },
      })
    }

    // Categories → deep-link the Accounts register filtered to that category
    // (reuses App's cashFilter mechanism), for the current month.
    for (const c of categories) {
      out.push({
        id: `cat-${c.id}`,
        group: 'Categories',
        label: c.label || t('shell.palette.uncategorized'),
        hint: t('shell.palette.viewTransactions'),
        keywords: `${c.label} category spending`,
        run: () => {
          onCategoryFilter(c.id, currentMonth())
          onClose()
        },
      })
    }

    return out
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    yearWrapOn,
    accounts,
    categories,
    rows,
    onClose,
    onOpenChat,
    onNavigate,
    onCategoryFilter,
    onOpenAsset,
    t,
  ])

  // Filter + rank against the query (flat, ranked). With no query, keep source order.
  // Scatter (Tier-2) matches are dropped whenever a Tier-1 contiguous hit exists anywhere —
  // among these commands OR among the current Markets results (scored locally for this
  // gating decision only) — see cmdkAssemble.ts.
  const filtered = useMemo(() => {
    const byId = new Map(commands.map((cmd) => [cmd.id, cmd] as const))
    // Trust marketResults for the scatter-gating decision only when they were actually
    // fetched for the CURRENT query — during the ~250ms debounce window right after a
    // keystroke, marketResults can still hold the PREVIOUS query's rows (nit from I8 review).
    const marketResultsFresh = marketResultsQuery === query.trim().toLowerCase()
    const marketRows = marketResultsFresh
      ? marketResults.map((m) => ({
          id: m.symbol,
          group: 'Markets',
          keywords: `${m.name} ${m.symbol} ${m.asset_class}`,
        }))
      : []
    const ids = gateAndRankLocalIds(
      query,
      commands.map((cmd) => ({ id: cmd.id, group: cmd.group, keywords: cmd.keywords })),
      marketRows,
    )
    return ids.map((id) => byId.get(id)!)
  }, [commands, query, marketResults, marketResultsQuery])

  // Build the full navigable flat list including Markets + Ask Lucius.
  // Markets bypass local fuzzyScore for FILTERING (server-ranked) but are scored locally for
  // GROUP PLACEMENT (cmdkAssemble.orderGroups) so an exact ticker hit can surface Markets
  // first. Ask Lucius is always last.
  const { flat, groups, askLuciusIdx } = useMemo(() => {
    const trimmedQuery = query.trim()

    // Build Markets commands (server-ranked). A symbol you already hold is NOT excluded here
    // — it still shows in Markets alongside its Holdings row; Holdings always sorts above
    // Markets (cmdkAssemble.orderGroups) so the two never compete for the top slot.
    const marketCmds: Command[] = []
    if (trimmedQuery.length >= 2 && marketResults.length > 0) {
      for (const m of marketResults) {
        const mkt = m
        marketCmds.push({
          // NOT `mkt-${m.symbol}` — the backend can legitimately return several DISTINCT
          // results sharing one ticker (e.g. multiple CoinGecko tokenized-stock wrapper
          // products all trading as "OKLO"). Backend dedup already keys on
          // (price_source, price_source_id) — the one pair that actually identifies a
          // listing — so mirror it here. A symbol-only id collapsed those into one Map
          // entry (last-write-wins) that orderGroups then referenced N times, rendering
          // the same row 2-3x over (owner report 2026-08-10, "oklo" search).
          id: `mkt-${m.price_source}-${m.price_source_id}`,
          group: 'Markets',
          label: m.name,
          hint: m.symbol,
          keywords: `${m.name} ${m.symbol} ${m.asset_class}`,
          _market: mkt,
          run: () => {
            onOpenAsset({
              ticker: mkt.symbol,
              label: mkt.name,
              assetClass: mkt.asset_class,
              priceSource: mkt.price_source,
              priceSourceId: mkt.price_source_id,
            })
            onClose()
          },
        })
      }
    }

    const byId = new Map<string, Command>()
    for (const cmd of filtered) byId.set(cmd.id, cmd)
    for (const cmd of marketCmds) byId.set(cmd.id, cmd)

    const orderedGroups = orderGroups(
      query,
      filtered.map((cmd) => ({ id: cmd.id, group: cmd.group, keywords: cmd.keywords })),
      marketCmds.map((cmd) => ({ id: cmd.id, group: cmd.group, keywords: cmd.keywords })),
      GROUP_ORDER,
    )

    const groupList = orderedGroups.map((g) => ({
      group: g.group,
      items: g.ids.map((id) => byId.get(id)!),
    }))
    const flatCmds = groupList.flatMap((g) => g.items)

    // Ask Lucius — always last, only when query is non-empty.
    let askIdx = -1
    if (trimmedQuery) {
      askIdx = flatCmds.length
    }

    return { flat: flatCmds, groups: groupList, askLuciusIdx: askIdx }
  }, [filtered, marketResults, query, onOpenAsset, onClose])

  // Total navigable length includes the Ask Lucius row when present.
  const totalLength = askLuciusIdx >= 0 ? flat.length + 1 : flat.length

  // Determine the default active item when the query changes.
  // Routes to Ask Lucius when the query looks like a question or lacks a strong match.
  useEffect(() => {
    const queryChanged = routedQuery.current !== query
    if (queryChanged) userNavigated.current = false
    routedQuery.current = query

    if (!query.trim()) {
      setActiveId(null)
      return
    }
    if (askLuciusIdx < 0) {
      if (queryChanged) setActiveId(flat[0]?.id ?? null)
      return
    }
    // Market results arriving mid-navigation rebuild + reorder `flat` (I8 review fix). If the
    // user's previously-active item survived the rebuild (still present by id), keep it —
    // don't recompute the default once the user has manually navigated this query. If it did
    // NOT survive, fall through and re-pick a fresh default instead of leaving `activeId`
    // pointing at an item that's gone (which would silently retarget the highlight onto
    // whatever now resolves to that stale id — or, worse, land nowhere).
    if (!queryChanged && userNavigated.current) {
      const stillPresent =
        activeId === ASK_LUCIUS_ID || (activeId != null && flat.some((c) => c.id === activeId))
      if (stillPresent) return
      userNavigated.current = false
    }

    const topCmd = flat[0]
    // A "strong match" = the top in-app result is a close fuzzy/substring hit, OR there are
    // market results (server-ranked, inherently relevant to the typed query). Either way
    // Ask Lucius must NOT steal the default highlight — it only owns the default for
    // question-shaped queries or when nothing real matched. (Letting it default for an
    // asset lookup like "mr" pinned the highlight to the bottom row and scrolled the list
    // past the Markets results.)
    // A "strong match" = a contiguous-substring hit on the top result (which is exactly what
    // `keywords.includes(query)` tests — the new scorer ranks any contiguous match above all
    // scattered ones, so a non-substring top result is only ever scattered noise), or any
    // market results present. No score-threshold branch is needed: a Tier-1 match always
    // satisfies includes(), and a Tier-2 (scattered) score is never "strong".
    const hasStrongMatch =
      marketResults.length > 0 ||
      (topCmd != null && topCmd.keywords.toLowerCase().includes(query.trim().toLowerCase()))
    const shouldDefaultToLucius = looksLikeQuestion(query) || !hasStrongMatch
    setActiveId(shouldDefaultToLucius ? ASK_LUCIUS_ID : (topCmd?.id ?? null))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, askLuciusIdx, marketResults.length])

  // Resolve the active item's stable id back to a render index every render — this is what
  // makes the highlight immune to `flat` reordering: if the id moved, this just finds its
  // new position; if it's gone, it falls back to the top row (the effect above is what
  // decides whether that fallback should instead be Ask Lucius).
  const activeIdx = useMemo(() => {
    if (activeId === ASK_LUCIUS_ID) return askLuciusIdx >= 0 ? askLuciusIdx : 0
    if (activeId != null) {
      const idx = flat.findIndex((cmd) => cmd.id === activeId)
      if (idx >= 0) return idx
    }
    return 0
  }, [activeId, flat, askLuciusIdx])

  // Reset the results list to the top whenever the query changes, so a new search always
  // shows results from the top rather than wherever the previous active row left the scroll.
  useEffect(() => {
    if (listRef.current) listRef.current.scrollTop = 0
  }, [query])

  // Scroll the active row into view ONLY when the user is navigating with the keyboard.
  // The auto-default highlight must not scroll — a default Ask Lucius row at the bottom
  // would otherwise drag the freshly-arrived market results out of view.
  useEffect(() => {
    if (!open || !userNavigated.current) return
    const el = listRef.current?.querySelector<HTMLElement>(`[data-cmd-index="${activeIdx}"]`)
    el?.scrollIntoView({ block: 'nearest' })
  }, [activeIdx, open])

  const isAskLuciusActive = askLuciusIdx >= 0 && activeIdx === askLuciusIdx

  const runActive = () => {
    if (isAskLuciusActive) {
      onClose()
      onOpenChat(query.trim(), { fresh: true })
      return
    }
    flat[activeIdx]?.run()
  }

  // Resolves a render index back to its stable id (a Command.id, or the Ask Lucius
  // sentinel) — the inverse of the `activeIdx` memo, used by arrow-key navigation so the
  // stored selection is always an id, never a bare index.
  const idAtIndex = (idx: number): string | null =>
    askLuciusIdx >= 0 && idx === askLuciusIdx ? ASK_LUCIUS_ID : (flat[idx]?.id ?? null)

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      userNavigated.current = true
      setActiveId(idAtIndex(totalLength ? (activeIdx + 1) % totalLength : 0))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      userNavigated.current = true
      setActiveId(idAtIndex(totalLength ? (activeIdx - 1 + totalLength) % totalLength : 0))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      runActive()
    }
    // Escape is handled by the Modal primitive.
  }

  const trimmedQuery = query.trim()

  // Loading row for Markets (shown when loading and no cached results yet).
  const showMarketLoading = marketLoading && trimmedQuery.length >= 2 && marketResults.length === 0

  return (
    <Modal open={open} onClose={onClose} size="lg">
      <div className="cmdk" onKeyDown={onKeyDown}>
        <div className="cmdk-searchbar">
          <TextField
            autoFocus
            data-autofocus
            className="cmdk-input"
            placeholder={t('shell.palette.placeholder')}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
            }}
            aria-label={t('shell.palette.inputLabel')}
          />
          <button
            type="button"
            className="cmdk-cancel"
            aria-label={t('shell.palette.cancelSearch')}
            onClick={onClose}
          >
            {t('shell.palette.cancel')}
          </button>
        </div>
        <div className="cmdk-results" ref={listRef} role="listbox">
          {totalLength === 0 && !showMarketLoading ? (
            <div className="cmdk-empty">{t('shell.palette.noMatches', { query })}</div>
          ) : (
            <>
              {groups.map(({ group, items }) => (
                <div className="cmdk-group" key={group}>
                  <div className="cmdk-group-label">
                    {t(GROUP_LABEL_KEYS[group as Command['group']])}
                  </div>
                  {group === 'Markets' // i18n-ignore — a group id, not text
                    ? items.map((cmd) => {
                        const idx = flat.indexOf(cmd)
                        const mkt = cmd._market!
                        return (
                          <div
                            key={cmd.id}
                            data-cmd-index={idx}
                            role="option"
                            aria-selected={idx === activeIdx}
                            className={`cmdk-item${idx === activeIdx ? ' active' : ''}`}
                            onMouseMove={() => idx !== activeIdx && setActiveId(cmd.id)}
                            onClick={() => cmd.run()}
                          >
                            <span className="cmdk-item-icon" aria-hidden="true">
                              {assetClassGlyph(mkt.asset_class)}
                            </span>
                            <span className="cmdk-item-label">{cmd.label}</span>
                            <span className="cmdk-item-meta">
                              <Badge tone="muted">{t(assetClassLabelKey(mkt.asset_class))}</Badge>
                              <span className="cmdk-item-symbol">{mkt.symbol.toUpperCase()}</span>
                              {mkt.exchange && (
                                <span className="cmdk-item-exchange">{mkt.exchange}</span>
                              )}
                            </span>
                          </div>
                        )
                      })
                    : items.map((cmd) => {
                        const idx = flat.indexOf(cmd)
                        return (
                          <div
                            key={cmd.id}
                            data-cmd-index={idx}
                            role="option"
                            aria-selected={idx === activeIdx}
                            className={`cmdk-item${idx === activeIdx ? ' active' : ''}`}
                            onMouseMove={() => idx !== activeIdx && setActiveId(cmd.id)}
                            onClick={() => cmd.run()}
                          >
                            <span className="cmdk-item-label">{cmd.label}</span>
                            {cmd.hint && <span className="cmdk-item-hint">{cmd.hint}</span>}
                          </div>
                        )
                      })}
                </div>
              ))}

              {/* Markets loading placeholder — not navigable */}
              {showMarketLoading && (
                <div className="cmdk-group">
                  <div className="cmdk-group-label">{t('shell.palette.group.markets')}</div>
                  <div className="cmdk-item cmdk-item--loading" aria-disabled="true">
                    <span className="cmdk-item-label">{t('shell.palette.searchingMarket')}</span>
                  </div>
                </div>
              )}

              {/* Ask Lucius — always last when query is non-empty */}
              {askLuciusIdx >= 0 && (
                <div
                  data-cmd-index={askLuciusIdx}
                  role="option"
                  aria-selected={isAskLuciusActive}
                  className={`cmdk-item cmdk-item--ask${isAskLuciusActive ? ' active' : ''}`}
                  onMouseMove={() => !isAskLuciusActive && setActiveId(ASK_LUCIUS_ID)}
                  onClick={() => {
                    onClose()
                    onOpenChat(trimmedQuery, { fresh: true })
                  }}
                >
                  <span className="cmdk-item-icon" aria-hidden="true">
                    <LuciusMark size="1em" aria-hidden="true" />
                  </span>
                  <span className="cmdk-item-label">
                    <span className="cmdk-item-ask-prefix">{t('shell.palette.askPrefix')} </span>
                    <span className="cmdk-item-ask-query">
                      {t('shell.palette.askQuery', {
                        query:
                          trimmedQuery.length > 60 ? trimmedQuery.slice(0, 60) + '…' : trimmedQuery,
                      })}
                    </span>
                  </span>
                </div>
              )}
            </>
          )}
        </div>
        <div className="cmdk-footer">
          <span>
            <kbd>↑</kbd>
            <kbd>↓</kbd> {t('shell.palette.footer.navigate')}
          </span>
          <span>
            <kbd>↵</kbd>{' '}
            {isAskLuciusActive ? t('shell.palette.footer.ask') : t('shell.palette.footer.open')}
          </span>
          <span>
            {/* i18n-ignore */}
            <kbd>esc</kbd> {t('shell.palette.footer.close')}
          </span>
          {/* Teach the shortcut. The palette is mostly reached by clicking Search, so this is
              the one moment a user is guaranteed to be looking at it. */}
          <span className="cmdk-footer-hint">
            <kbd>⌘K</kbd> {t('shell.palette.footer.anytime')}
          </span>
        </div>
      </div>
    </Modal>
  )
}
