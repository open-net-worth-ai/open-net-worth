// Connectors — the redesigned tab shell (spec §9).
//
// Two-tier masthead: title + sub on their own row with a divider beneath, then a toolbar
// row with search pinned left and the primary action pinned right. Cramming title, search
// and button into one row overflowed narrow viewports. The family tabs and the status
// filter live in a THIRD row inside the same sticky masthead (`subrow`), so they pin with
// it and need no offset arithmetic.
//
// This file owns the shell and the screen state; the list, the detail page and the
// directory are their own modules. The nav rail and the Lucius panel are NOT part of it —
// RouterShell and LuciusDock host this tab, and every "Ask Lucius" affordance routes to
// the real composer prefill.

import { useEffect, useMemo, useRef, useState, type JSX } from 'react'
import { useNavigate, useRouterState } from '@tanstack/react-router'
import { authFetch } from '../../../api/client'
import { useT } from '../../../i18n'
import { Trans } from '../../../i18n/Trans'
import { invalidateQueryCache } from '../../../state/queryCache'
import { useChatComposerOptional } from '../../../state/chatComposer'
import { ErrorState, TabSkeleton } from '../../ui'
import './connectors.css'
import { Icons } from './icons'
import { Btn, Tabs, useToast } from './primitives'
import { ConnectorList, statusCounts } from './ConnectorList'
import { ConnectorDetail } from './ConnectorDetail'
import { ConnectorConfig, hasConfigForm } from './ConnectorConfig'
import { DirectoryModal } from './DirectoryModal'
import { filterDirectory, matchesSearch, skipsPreview, type DirectoryRow } from './catalog'
import { categoryLabel, localizeRow } from './catalogText'
import { resolveDirectory, setupTargetFor, suggestionsBySection } from './directoryRows'
import { InstitutionPickerModal } from './InstitutionPickerModal'
import { McpEditModal } from './McpEditModal'
import { deleteMcpServer } from './mcpApi'
import { CANCELLED_REASON, signInWithOAuthCancellable } from './oauthSignIn'
import { savePermissions } from './permissions'
import { removeNativeConnector, setConnectorEnabled } from './connectorActions'
import { mcpAuthType, mcpNeedsSignIn, toEntry, toMcpEditTarget } from './adapter'
import { CONNECTORS_KEY, useConnectors } from './useConnectors'
import {
  BANK_RETURN_CHECKS,
  completeEnableBankingReturn,
  enableBankingReturnOf,
  keepEnableBankingReturnError,
  setFinishingBankLink,
} from './bankPage'
import {
  useRegisterScreenCommands,
  useRegisterScreenFacts,
} from '../../../lucius/useScreenContract'
import { CONNECTORS_OPEN_SETUP_SPEC } from '../../../lucius/screenCommands'
import { holdGuides } from '../../intro/tourTarget'
import {
  FAMILY_SECTIONS,
  STATUS_FILTERS,
  type ConnectorDetailEntry,
  type FamilyTab,
  type FocusConnectorOptions,
  type PermissionLevel,
  type StatusFilter,
} from './model'

const MCP_PREFIX = 'mcp:'

export function ConnectorsTab(): JSX.Element {
  const t = useT()
  const { connectors, entries, initialLoading, error, refresh } = useConnectors()
  const [tab, setTab] = useState<FamilyTab>('all')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [query, setQuery] = useState('')
  // A search also lists matching connectors not added yet, so it never dead-ends in "No
  // connectors match" for something the app does support.
  // Matches the English text, and the text and categories in the interface language.
  const suggestions = useMemo(() => {
    if (!query.trim()) return []
    const rows = resolveDirectory(connectors)
    const english = new Set(filterDirectory(rows, tab, query, 'popular').map((d) => d.id))
    const translated = (d: DirectoryRow) => {
      const l = localizeRow(t, d)
      const cats = d.categories.map((c) => categoryLabel(t, c)).join(' ')
      return matchesSearch(`${l.name} ${l.sub} ${cats}`, query.trim().toLowerCase())
    }
    return filterDirectory(rows, tab, '', 'popular').filter(
      (d) => (english.has(d.id) || translated(d)) && !d.installed && !d.generic,
    )
  }, [connectors, tab, query, t])
  // The unsearched, unfiltered list also offers up to three popular connectors per section
  // that aren't added yet — the Connectors twin of the Assets screen's "Add more".
  const sectionSuggestions = useMemo(
    () => (query.trim() || statusFilter !== 'all' ? undefined : suggestionsBySection(connectors)),
    [connectors, query, statusFilter],
  )
  const counts = useMemo(() => statusCounts(entries, { query, tab }, t), [entries, query, tab, t])
  const [detailId, setDetailId] = useState<string | null>(null)
  /** The MCP server whose connection is being edited — the add flow, reopened pre-filled. */
  const [editMcpId, setEditMcpId] = useState<string | null>(null)
  /** `null` = the directory is closed; otherwise the family it opened pre-filtered to. */
  const [directoryFamily, setDirectoryFamily] = useState<FamilyTab | null>(null)
  const [directoryPreviewId, setDirectoryPreviewId] = useState<string | null>(null)
  /** The not-yet-installed MCP entry whose add form the directory opens ON. */
  const [directoryAddId, setDirectoryAddId] = useState<string | null>(null)
  const [directoryAutoConnect, setDirectoryAutoConnect] = useState(false)
  /** The server whose ⋮ "Add another" opened the add form at its address. */
  const [directoryAnotherId, setDirectoryAnotherId] = useState<string | null>(null)
  const [bankPickerOpen, setBankPickerOpen] = useState(false)
  /** The MCP server a Reconnect click is currently signing in for — an OAuth reconnect is a
   *  popup + poll, not an instant call, so this both guards against a rapid double-click
   *  opening a second popup and lets the detail page's big button say so while it waits. */
  const [reconnectingId, setReconnectingId] = useState<string | null>(null)
  /** The OAuth sign-in a Reconnect is waiting on, while it waits. The desktop app signs in
   *  through the system browser, whose closing nothing here can see, so the waiting button
   *  stays live: a second click starts a fresh sign-in, Cancel drops it. */
  const pendingSignIn = useRef<{ id: string; cancel: () => void } | null>(null)
  const [signInWaitingId, setSignInWaitingId] = useState<string | null>(null)
  /** Carried from the institution search into Enable Banking's form, which asks for a
   *  country the user has already typed once. */
  const [routedCountry, setRoutedCountry] = useState<string | undefined>(undefined)
  /** Whether the detail page opens ON its configuration form. Set only by a caller that has
   *  already declared intent to set the connector up; re-decided on every `openConnector`,
   *  so it can never leak into the next connector focused. */
  const [configureOnOpen, setConfigureOnOpen] = useState(false)
  const [formFirstOnOpen, setFormFirstOnOpen] = useState(false)
  const [toast, toastNode] = useToast()
  const composer = useChatComposerOptional()
  const navigate = useNavigate()

  // The detail page resolves against the WIRE rows, not just the installed entries: a
  // connector that holds no credentials is filtered out of the list on purpose (a fresh
  // instance would otherwise show 13 rows of nothing), but it is still reachable — the
  // directory's Add routes a native connector straight here, onto the configuration view of
  // its detail page, which is where it gets set up.
  const detail = useMemo<ConnectorDetailEntry | null>(() => {
    if (!detailId) return null
    const installed = entries.find((e) => e.id === detailId)
    if (installed) return installed
    const wire = connectors.find((c) => c.id === detailId)
    return wire ? toEntry(wire) : null
  }, [detailId, entries, connectors])
  const detailWire = detail ? connectors.find((c) => c.id === detail.id) : undefined

  // Built from the row the tab already holds, so the form opens pre-filled with no second
  // fetch — and with `null` for a connector that has no add flow to reopen.
  const editTarget = useMemo(() => {
    const wire = editMcpId ? connectors.find((c) => c.id === editMcpId) : undefined
    return wire ? toMcpEditTarget(wire) : null
  }, [editMcpId, connectors])

  const justCreated = useRef(false)

  const openDirectory = (family: FamilyTab) => {
    setDetailId(null)
    setDirectoryPreviewId(null)
    setDirectoryAddId(null)
    setDirectoryAnotherId(null)
    setDirectoryFamily(family)
  }

  /** The detail page's "View details" — open the directory ON this connector's landing page,
   *  not on a browse of everything else. */
  const openLandingPage = (connectorId: string) => {
    setDetailId(null)
    setDirectoryPreviewId(connectorId)
    setDirectoryAddId(null)
    setDirectoryAnotherId(null)
    setDirectoryFamily('all')
  }

  const openAddAnother = (connectorId: string) => {
    setDetailId(null)
    setDirectoryPreviewId(null)
    setDirectoryAddId(null)
    setDirectoryAnotherId(connectorId)
    setDirectoryFamily('all')
  }

  /** Leave the edit flow the way it was entered — back to that server's detail page. */
  function backFromEdit() {
    setDetailId(editMcpId)
    setEditMcpId(null)
  }

  /** The ONE way any surface reaches a connector's detail page. `opts` is what the caller
   *  wants beyond the page itself; omitting it — a list row, the directory's gear — is a
   *  plain focus and lands exactly where it always did. */
  function openConnector(connectorId: string, opts?: FocusConnectorOptions) {
    setDirectoryFamily(null)
    setDirectoryAddId(null)
    setDirectoryAnotherId(null)
    setBankPickerOpen(false)
    setRoutedCountry(opts?.country)
    setConfigureOnOpen(opts?.configure === true)
    setFormFirstOnOpen(opts?.formFirst === true)
    setDetailId(connectorId)
  }

  // A link straight to one connector (/connectors?connector=email — Lucius sends these): open
  // its settings, or its page in Browse & add when it is not a connector the app has yet.
  // Read from the router, not once at mount: the same link tapped while Connectors is already
  // open only changes the URL, and has to open the connector all the same.
  const routerSearchAll = useRouterState({
    select: (st) => st.location.search as Record<string, unknown>,
  })
  const ebReturn = enableBankingReturnOf(routerSearchAll ?? {})
  const linkedConnector = useRouterState({
    select: (st) => (st.location.search as { connector?: unknown }).connector,
  })
  const linkedRef = useRouterState({
    select: (st) => (st.location.search as { ref?: unknown }).ref,
  })
  useEffect(() => {
    if (initialLoading || typeof linkedConnector !== 'string' || !linkedConnector) return
    // Enable Banking's return carries `?connector=enable_banking` too; its own effect below
    // finishes the link first, then opens the page.
    if (ebReturn) return
    // A bank's consent page sends the user back here with its own `ref=…` appended — after a
    // `?` even when the URL already had one, so it can land inside the id. Keep only the id.
    const raw = String(linkedConnector)
    const id = raw.split('?')[0] ?? ''
    const fromBank = raw.includes('ref=') || typeof linkedRef === 'string'
    let live = true
    let raf = 0
    const open = () => {
      if (!live) return
      raf = requestAnimationFrame(() => {
        if (connectors.some((c) => c.id === id)) {
          // Back from a bank: the connector page, which lists the accounts to link — never the
          // credential form, which a link still marked unfinished would otherwise pick.
          openConnector(id, { configure: !fromBank && !entries.some((e) => e.id === id) })
        } else openLandingPage(id)
        void navigate({ to: '/connectors', search: {}, replace: true } as never)
      })
    }
    // Ask the provider whether the consent finished BEFORE showing the page, so its badge and
    // accounts read what the bank just did rather than the "waiting" left before it.
    const check = fromBank ? BANK_RETURN_CHECKS[id] : undefined
    if (check) {
      // The page opens at once and says it's finishing while the provider is asked; no guide
      // starts meanwhile.
      const release = holdGuides()
      setFinishingBankLink(id)
      open()
      void check().finally(
        () =>
          void reload().finally(() => {
            setFinishingBankLink(null)
            release()
          }),
      )
    } else open()
    return () => {
      live = false
      cancelAnimationFrame(raf)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialLoading, linkedConnector])

  // Back from Enable Banking's consent (`?connector=enable_banking` + its own `state` + `code`).
  // Finish the link here, so the user never copies a code, then show the connector's accounts.
  // Once per return.
  const ebHandled = useRef('')
  useEffect(() => {
    if (initialLoading || !ebReturn) return
    const key = `${ebReturn.state}:${ebReturn.code}`
    if (ebHandled.current === key) return
    ebHandled.current = key
    void navigate({ to: '/connectors', search: {}, replace: true } as never)
    // Finishing the link takes a second or two: the connector's page opens at once and says
    // so, and no guide starts meanwhile.
    const release = holdGuides()
    setFinishingBankLink('enable_banking')
    openConnector('enable_banking')
    void completeEnableBankingReturn(ebReturn).then((res) => {
      toast(res.message)
      // Linked: the connector page, whose Accounts list is the next step. Not linked: the form,
      // with the reason under Link bank and the pickers to try again.
      if (!res.ok) keepEnableBankingReturnError(res.message)
      // An already-linked connector opens its form too: the reason is shown there.
      void reload().finally(() => {
        setFinishingBankLink(null)
        // Not linked: the form, with the reason under Link bank. The page is already open, and
        // it reads "open on the form" only when it opens — so it opens again.
        if (!res.ok) {
          setDetailId(null)
          requestAnimationFrame(() =>
            openConnector('enable_banking', { configure: true, formFirst: true }),
          )
        }
        release()
      })
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialLoading, ebReturn?.state, ebReturn?.code])

  // Lucius's `connectors.open_setup`: UI state only. It opens the same form a card's `+` (or an
  // installed row's settings) does; the user enters credentials and clicks Connect themselves.
  // A command that lands before the list has loaded waits in a ref for it.
  const pendingSetup = useRef<{ id: string; connect: boolean } | null>(null)
  function applySetup({ id, connect }: { id: string; connect: boolean }) {
    const target = setupTargetFor(connectors, id)
    if (target.kind === 'unknown') {
      toast(t('connectors.connectorsTab.unknownSuggestion'))
      return
    }
    if (target.kind === 'add') {
      setDetailId(null)
      setDirectoryPreviewId(null)
      setDirectoryAddId(target.id)
      // Set only by Lucius's card on the user's own Connect click (never by the model — the
      // backend refuses any argument but id): go straight on to the sign-in.
      setDirectoryAutoConnect(connect)
      setDirectoryFamily('all')
    } else {
      openConnector(target.id, { configure: target.kind === 'form' })
      // The card's Reconnect on an installed server whose sign-in is dead: start it here, into
      // the window the card opened on the user's click.
      const installed = entries.find((e) => e.id === target.id)
      if (connect && target.kind === 'settings' && installed?.attention) void reconnect(installed)
    }
  }
  const applySetupRef = useRef(applySetup)
  useEffect(() => {
    applySetupRef.current = applySetup
  })
  useRegisterScreenCommands([
    {
      spec: CONNECTORS_OPEN_SETUP_SPEC,
      handler: (args) => {
        const request = {
          id: typeof args.id === 'string' ? args.id.trim() : '',
          connect: args.connect === true,
        }
        if (initialLoading) pendingSetup.current = request
        else applySetupRef.current(request)
      },
    },
  ])
  useEffect(() => {
    const request = pendingSetup.current
    if (initialLoading || !request) return
    pendingSetup.current = null
    applySetupRef.current(request)
  }, [initialLoading])

  async function reload() {
    invalidateQueryCache(CONNECTORS_KEY)
    await refresh()
  }

  async function patchEnabled(entry: ConnectorDetailEntry, enabled: boolean) {
    const result = await setConnectorEnabled(entry, enabled)
    if (!result.ok) {
      toast(result.error)
      return
    }
    await reload()
    toast(result.message)
  }

  /** An MCP server reconnects by re-running `initialize` + `tools/list`; only a sign-in the server
   *  knows is dead opens the sign-in window (RFC `2026-08-14-mcp-oauth` §4.7's "Recovery is one
   *  button"). A DNS failure used to send the user to link the account again, with nothing wrong
   *  with the link. A retry that discovers a dead sign-in says so and the next click opens the
   *  window: opened after a fetch, a popup blocker would refuse it. A native connector re-arms by being switched back on —
   *  UNLESS it's already on, which is every case this button actually shows for (`attention`
   *  — and so this row action — is only ever true for `error`/`auth_error`, and both require
   *  `enabled` already true, see `services/connectors.py::_status`). Re-PATCHing the same
   *  `enabled: true` there is a genuine no-op, so it used to still toast "connected" without
   *  verifying or fixing anything. There is no per-connector connection TEST yet
   *  (`EmailUnifiedSection`'s own note: "a real cross-connector test flow is a future
   *  addition") — what actually needs fixing is the credentials, so open the config form
   *  instead of lying about success. */
  async function reconnect(entry: ConnectorDetailEntry, opts?: { restart?: boolean }) {
    if (!entry.mcp) {
      if (entry.enabled) {
        openConnector(entry.id, { configure: true })
        return
      }
      await patchEnabled(entry, true)
      return
    }
    // A click while one is in flight is ignored (a double-click must not start two sign-ins),
    // except "Open sign-in again", which replaces a waiting sign-in whose window may have been
    // closed where nothing here can see it.
    const waiting = pendingSignIn.current?.id === entry.id
    if (waiting ? !opts?.restart : reconnectingId === entry.id) return
    const serverId = entry.id.slice(MCP_PREFIX.length)
    const wire = connectors.find((c) => c.id === entry.id)
    setReconnectingId(entry.id)
    let flow: { id: string; cancel: () => void } | null = null
    try {
      if (waiting || (wire && mcpNeedsSignIn(wire))) {
        pendingSignIn.current?.cancel()
        // Registration is reused; only the user's consent is re-obtained (§4.5's "a background
        // path never re-registers" — this is the one human-initiated `begin` that may).
        const signIn = signInWithOAuthCancellable({ server_id: serverId })
        flow = { id: entry.id, cancel: signIn.cancel }
        pendingSignIn.current = flow
        setSignInWaitingId(entry.id)
        const outcome = await signIn.outcome
        if (outcome.reason === CANCELLED_REASON) return
        await reload()
        toast(
          outcome.ok
            ? t('connectors.connectorsTab.reconnected', { name: entry.name })
            : outcome.error || t('connectors.connectorsTab.reconnectFailed', { name: entry.name }),
        )
        return
      }
      const res = await authFetch(`/api/mcp-clients/${encodeURIComponent(serverId)}/test`, {
        method: 'POST',
      })
      // The route answers 200 for a failed read too: the result's status is the answer.
      const status = res.ok ? ((await res.json()) as { last_status?: string }).last_status : null
      await reload()
      if (status === 'ok') toast(t('connectors.connectorsTab.reconnected', { name: entry.name }))
      else if (status === 'auth_error' && wire && mcpAuthType(wire) === 'oauth')
        toast(t('connectors.connectorsTab.signInAgain', { name: entry.name }))
      else toast(t('connectors.connectorsTab.unreachable', { name: entry.name }))
    } finally {
      // A newer sign-in that replaced this one owns the waiting state — leave it alone.
      const superseded =
        flow !== null && pendingSignIn.current !== null && pendingSignIn.current !== flow
      if (!superseded) {
        if (pendingSignIn.current === flow) pendingSignIn.current = null
        setReconnectingId((id) => (id === entry.id ? null : id))
        setSignInWaitingId((id) => (id === entry.id ? null : id))
      }
    }
  }

  /** Drop a sign-in nobody is going to finish. */
  function cancelSignIn(id: string) {
    const pending = pendingSignIn.current
    if (pending?.id !== id) return
    pendingSignIn.current = null
    pending.cancel()
  }

  /** Returns whether the level LANDED — the ladder rolls its optimistic change back on
   *  `false`, so the grid can never show a level the backend refused. */
  async function persist(
    entry: ConnectorDetailEntry,
    tools: string[],
    level: PermissionLevel,
  ): Promise<boolean> {
    const result = await savePermissions(entry, tools, level)
    if (result.ok) {
      invalidateQueryCache(CONNECTORS_KEY)
      return true
    }
    toast(result.error)
    return false
  }

  /** Remove a connector for real (spec §3's kebab, now offered — with a confirmation —
   *  for every connector, not just MCP). An MCP server goes through its dedicated delete
   *  route (also clears every permission granted to it, so a re-add starts cautious); a
   *  native connector goes through the generic connector-remove route, which resets its
   *  store back to defaults — clearing every saved credential — and disables it. */
  async function removeConnector(entry: ConnectorDetailEntry) {
    const res = entry.mcp
      ? await deleteMcpServer(entry.id.slice(MCP_PREFIX.length))
      : await removeNativeConnector(entry)
    if (!res.ok) {
      toast(res.error)
      return
    }
    setDetailId(null)
    await reload()
    toast(t('connectors.connectorsTab.removed', { name: entry.name }))
  }

  useRegisterScreenFacts(() => {
    const on = entries.filter((e) => e.enabled)
    const facts: [string, string][] = [
      ['Connectors', String(entries.length)],
      ['Connected', String(on.length)],
    ]
    const attention = entries.filter((e) => e.attention)
    if (attention.length > 0) {
      facts.push(['Needs attention', attention.map((e) => e.name).join(', ')])
    }
    if (detailId) {
      const open = entries.find((e) => e.id === detailId)
      if (open) facts.push(['Viewing connector', open.name])
    }
    return facts
  })

  // The same soft shadow Browse & add shows: only once the list has slid under the pinned
  // header, never at rest. Measured, not scrollTop — the page's scroll box is an ancestor.
  const mastheadRef = useRef<HTMLElement>(null)
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => {
    const head = mastheadRef.current
    const content = head?.nextElementSibling
    if (!head || !content) return
    const onScroll = () =>
      setScrolled(content.getBoundingClientRect().top < head.getBoundingClientRect().bottom - 1)
    onScroll()
    document.addEventListener('scroll', onScroll, { capture: true, passive: true })
    return () => document.removeEventListener('scroll', onScroll, { capture: true })
  }, [])

  return (
    <div className="cn-page" data-ctx-region="content" data-ctx-title="Connectors">
      {/* Static chrome — up during the first load too, so only the list is a skeleton. */}
      <header ref={mastheadRef} className={'rd-masthead' + (scrolled ? ' scrolled' : '')}>
        <div className="rd-masthead-head">
          <div className="rd-masthead-title">{t('connectors.connectorsTab.title')}</div>
          <div className="rd-masthead-sub">{t('connectors.connectorsTab.subtitle')}</div>
        </div>
        <div className="rd-masthead-pinned">
          <div className="rd-masthead-toolbar">
            <span className="rd-search">
              <Icons.search />
              <input
                className="rd-input"
                type="search"
                placeholder={t('connectors.connectorsTab.searchPlaceholder')}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                aria-label={t('connectors.connectorsTab.searchLabel')}
              />
            </span>
            <Btn
              variant="primary"
              onClick={() => openDirectory('all')}
              aria-label={t('connectors.emptyState.browseAdd')}
            >
              <Icons.plus />
              {/* A phone keeps search and this button on ONE line, so the label shortens there. */}
              <span className="cn-label-wide">{t('connectors.emptyState.browseAdd')}</span>
              <span className="cn-label-narrow">{t('connectors.connectorsTab.addShort')}</span>
            </Btn>
          </div>
          <div className="rd-masthead-subrow">
            <Tabs<FamilyTab>
              value={tab}
              onChange={setTab}
              tabs={[
                {
                  key: 'all',
                  label: t('connectors.connectorsTab.tabAll'),
                  count: initialLoading ? undefined : entries.length,
                },
                ...FAMILY_SECTIONS.map((s) => ({ key: s.key, label: t(s.titleKey) })),
              ]}
            />
            <div className="rd-seg cn-statusseg">
              {STATUS_FILTERS.map(([k, labelKey]) => (
                <button
                  key={k}
                  className={'rd-seg-b' + (statusFilter === k ? ' on' : '')}
                  aria-pressed={statusFilter === k}
                  onClick={() => setStatusFilter(k)}
                >
                  {t(labelKey)}
                  {initialLoading || error ? null : (
                    <span
                      className={
                        'cn-seg-count' + (k === 'attention' && counts[k] > 0 ? ' bad' : '')
                      }
                    >
                      {counts[k]}
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>
        </div>
      </header>

      <div className="rd-content">
        {initialLoading ? (
          <TabSkeleton
            variant="connectors"
            label={t('connectors.connectorsTab.loading')}
            header={false}
          />
        ) : error ? (
          <ErrorState
            message={t('connectors.connectorsTab.loadFailed')}
            onRetry={() => void refresh()}
          />
        ) : (
          <ConnectorList
            entries={entries}
            filters={{ query, tab, statusFilter }}
            onOpen={(entry) => openConnector(entry.id)}
            onReconnect={(entry) => void reconnect(entry as ConnectorDetailEntry)}
            reconnectingId={reconnectingId}
            onBrowse={openDirectory}
            onAddBank={() => setBankPickerOpen(true)}
            suggestions={suggestions}
            sectionSuggestions={sectionSuggestions}
            onSuggest={(d) => (skipsPreview(d) ? openDirectory('mcp') : openLandingPage(d.id))}
          />
        )}

        <span className="rd-help">
          <Trans
            k="connectors.connectorsTab.otherDirection"
            values={{
              link: (c) => (
                <a
                  href="/settings?sub=mcp"
                  onClick={(e) => {
                    e.preventDefault()
                    void navigate({ to: '/settings', search: { sub: 'mcp' } })
                  }}
                >
                  {c}
                </a>
              ),
            }}
          />
        </span>
      </div>

      {detail ? (
        <ConnectorDetail
          entry={detail}
          onClose={() => setDetailId(null)}
          // Not `void`-discarded: the Pause confirmation awaits this so it can close only
          // once the write settles, exactly like `onRemove`.
          onSetEnabled={(enabled) => patchEnabled(detail, enabled)}
          onReconnect={() => void reconnect(detail)}
          reconnecting={reconnectingId === detail.id}
          onCancelSignIn={signInWaitingId === detail.id ? () => cancelSignIn(detail.id) : undefined}
          onRestartSignIn={() => void reconnect(detail, { restart: true })}
          onViewDetails={() => openLandingPage(detail.id)}
          // MCP only: a connector WITH a credential form reopens that form in place and never
          // reaches this. Opening the directory here was a dead end — it browsed what you
          // could add, not what you had.
          onEditConnection={() => {
            setDetailId(null)
            setEditMcpId(detail.id)
          }}
          // A remote server only: a second one at the same address is a second login or key. Not
          // before the first has connected — a second half-added server helps nobody.
          onAddAnother={
            detail.mcp && detail.url && !detail.neverConnected
              ? () => openAddAnother(detail.id)
              : undefined
          }
          onRefreshTools={() =>
            detail.mcp ? void reconnect(detail) : toast(t('connectors.connectorPanel.fixedTools'))
          }
          // Every connector now gets the real confirm-and-remove flow — MCP's own delete
          // route or the native reset-to-defaults route, dispatched inside removeConnector —
          // EXCEPT a connector that is not `pausable` (Yahoo Finance, CoinGecko, and any future one):
          // it keeps running unconditionally, so a destructive "Remove" that reads as "this
          // connector is gone" is never offered, credential or not. The kebab item calls
          // onRemove straight through instead of confirming first, and the backend's honest
          // 422 (naming why) is what the operator sees as a toast.
          //
          // Previously this also asked `secrets_public` whether the connector held any key —
          // which made CoinGecko (an always-on connector that DOES hold a credential, the
          // API key) incorrectly read as removable, confirmation dialog and all, even though
          // the backend has always refused Yahoo Finance the same way. `pausable` alone is
          // the right predicate: whether a connector holds a secret has no bearing on whether
          // deleting it is a coherent action for a connector this app runs unconditionally.
          removable={detailWire?.pausable !== false}
          alwaysOn={detailWire?.pausable === false}
          onRemove={() => removeConnector(detail)}
          onUsePrompt={(prompt) => {
            composer?.setPendingText(prompt)
            composer?.requestOpen()
          }}
          onSetToolPermission={(tool, level) => persist(detail, [tool], level)}
          onSetGroupPermission={(tools, level) => persist(detail, tools, level)}
          configForm={
            detailWire && hasConfigForm(detailWire) ? (
              <ConnectorConfig
                connector={detailWire}
                initialCountry={routedCountry}
                onCreated={(id, name) => {
                  // The list has to hold the new connector before its page can open.
                  void reload().then(() => openConnector(id))
                  justCreated.current = true
                  toast(t('connectors.connectorsTab.added', { name }))
                }}
                onSaveError={toast}
              />
            ) : undefined
          }
          configureOnOpen={configureOnOpen}
          formFirst={formFirstOnOpen}
          onConfigClosed={() => void reload()}
          onSaved={() => {
            // A save that CREATED a connector has already said so, by name.
            if (justCreated.current) justCreated.current = false
            else toast(t('connectors.connectorPanel.configSaved'))
          }}
        />
      ) : null}

      {/* Browse & add (spec §6) — the directory, its preview page and the MCP add flow.
          `DirectoryFamilyFilter` IS `FamilyTab`, so the pre-filter passes straight through. */}
      {directoryFamily !== null ? (
        <DirectoryModal
          open
          connectors={connectors}
          loading={initialLoading}
          family={directoryFamily}
          previewId={directoryPreviewId ?? undefined}
          addId={directoryAddId ?? undefined}
          autoConnect={directoryAutoConnect}
          anotherId={directoryAnotherId ?? undefined}
          onClose={() => {
            setDirectoryFamily(null)
            setDirectoryAddId(null)
            setDirectoryAnotherId(null)
            setDirectoryAutoConnect(false)
          }}
          onFocusConnector={openConnector}
          onAdded={() => void reload()}
          toast={toast}
        />
      ) : null}

      {/* Edit configuration (spec §3 called it Edit connection, renamed 2026-08-18 — see
          ConnectorDetail.tsx) — the add flow reopened on a saved server. Shown INSTEAD
          of the detail page, not stacked on it, and the back control returns there. */}
      {editTarget ? (
        <McpEditModal
          target={editTarget}
          onClose={() => backFromEdit()}
          onSaved={(name) => {
            toast(t('connectors.connectorsTab.updated', { name }))
            void reload()
            backFromEdit()
          }}
        />
      ) : null}

      {/* The institution-search front door (P3-LINK): resolves a country + bank name to the
          provider that covers it, then lands the user in THAT provider's form — the one
          question the per-provider cards cannot answer for themselves. `configure` is what
          makes that last clause true rather than aspirational, and it is what the country it
          carries is FOR: the hint is only visible once the form is open. A provider that is
          already linked has nothing to set up, so it lands on its detail page instead. */}
      <InstitutionPickerModal
        open={bankPickerOpen}
        onClose={() => setBankPickerOpen(false)}
        onRouteToProvider={(connectorId, country) =>
          openConnector(connectorId, { country, configure: true })
        }
      />

      {toastNode}
    </div>
  )
}
