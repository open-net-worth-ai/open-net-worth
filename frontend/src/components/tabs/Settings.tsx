// Settings — the overlay redesign. Ported from
// design_handoffs/settings_handoff/prototype/redesign/settings.jsx (its `App` component).
//
// Settings is a dialog over the app, not a destination: a fixed-width section list on the
// left, one scrolling pane on the right, searchable. Profile is no longer a tab — it is the
// first section here.
//
// The prototype hosts itself in a hand-rolled scrim. The real app hosts it in the design
// system's workspace Modal, which already owns the portal, focus trap, scroll lock, Escape
// and the Lucius-dock exemption; settings.css restyles that shell to the prototype's exact
// geometry. The route is kept (rather than becoming pure UI state) because Overview
// deep-links into it with ?sub=data.
import { Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { lazyChunk } from '../../lazyChunk'
import type { ComponentType } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { Modal, PageTabs } from '../ui'
import { useIsMobile } from '../../hooks/useIsMobile'
import { desktopBridge, desktopClientBridge } from '../../platform/desktop'
import { useSwipeBack } from '../../hooks/useSwipeBack'
import {
  ChevronLeft,
  ChevronRight,
  ChartBar,
  Code2,
  Copy,
  Database,
  Info,
  LockKeyhole,
  MessageSquare,
  Brain,
  Monitor,
  Palette,
  Plug,
  Radar,
  Search,
  ShieldCheck,
  Smartphone,
  Terminal,
  User,
  WalletCards,
  X,
} from '../../ui/icons'
import type { IconProps } from '../../ui/icons'
import {
  SavingIndicator,
  SectionBackProvider,
  SectionBusyProvider,
  SectionSavingProvider,
  useToast,
} from './settings/ds'
import { SettingsVersion } from './settings/SettingsVersion'
import type { SectionBack } from './settings/ds'
import { Spark } from '../../lucius/identity'
import { PROFILE_KEY, fetchJson } from '../../hooks/serverState'
import { useTerminalAvailable } from '../../hooks/useTerminalAvailable'
import { useCachedFetchState } from '../../state/queryCache'
import type { SectionProps } from './settings/ds'
import { ProfileSection } from './settings/sections/ProfileSection'
const loadModelSection = () => import('./settings/sections/ModelSection')
const ModelSection = lazyChunk(() => loadModelSection().then((m) => ({ default: m.ModelSection })))
const loadAiUsageSection = () => import('./settings/sections/AiUsageSection')
const AiUsageSection = lazyChunk(() =>
  loadAiUsageSection().then((m) => ({ default: m.AiUsageSection })),
)
const loadChatSection = () => import('./settings/sections/ChatSection')
const ChatSection = lazyChunk(() => loadChatSection().then((m) => ({ default: m.ChatSection })))
const loadMemorySection = () => import('./settings/sections/MemorySection')
const MemorySection = lazyChunk(() =>
  loadMemorySection().then((m) => ({ default: m.MemorySection })),
)
const loadPermissionsSection = () => import('./settings/sections/PermissionsSectionSwitch')
const PermissionsSection = lazyChunk(() =>
  loadPermissionsSection().then((m) => ({ default: m.PermissionsSectionSwitch })),
)
const loadDedupSection = () => import('./settings/sections/DedupSection')
const DedupSection = lazyChunk(() => loadDedupSection().then((m) => ({ default: m.DedupSection })))
const loadIntelSection = () => import('./settings/sections/intel/IntelSection')
const IntelSection = lazyChunk(() => loadIntelSection().then((m) => ({ default: m.IntelSection })))
const loadAppearanceSection = () => import('./settings/sections/AppearanceSection')
const AppearanceSection = lazyChunk(() =>
  loadAppearanceSection().then((m) => ({ default: m.AppearanceSection })),
)
const loadCurrencySection = () => import('./settings/sections/CurrencySection')
const loadDesktopSection = () => import('./settings/sections/DesktopSection')
const DesktopSection = lazyChunk(() =>
  loadDesktopSection().then((m) => ({ default: m.DesktopSection })),
)
const CurrencySection = lazyChunk(() =>
  loadCurrencySection().then((m) => ({ default: m.CurrencySection })),
)
const loadSecuritySection = () => import('./settings/sections/SecuritySection')
const SecuritySection = lazyChunk(() =>
  loadSecuritySection().then((m) => ({ default: m.SecuritySection })),
)
const loadDataSection = () => import('./settings/sections/DataSection')
const DataSection = lazyChunk(() => loadDataSection().then((m) => ({ default: m.DataSection })))
const loadTerminalSection = () => import('./settings/sections/TerminalSection')
const TerminalSection = lazyChunk(() =>
  loadTerminalSection().then((m) => ({ default: m.TerminalSection })),
)
const loadHelpSection = () => import('./settings/sections/HelpSection')
const HelpSection = lazyChunk(() => loadHelpSection().then((m) => ({ default: m.HelpSection })))
const loadShortcutsSection = () => import('./settings/sections/ShortcutsSection')
const ShortcutsSection = lazyChunk(() =>
  loadShortcutsSection().then((m) => ({ default: m.ShortcutsSection })),
)
const loadMcpSection = () => import('./settings/sections/McpPage')
const McpSection = lazyChunk(() => loadMcpSection().then((m) => ({ default: m.McpPage })))
const loadDeveloperSection = () => import('./settings/sections/DeveloperSectionSwitch')
const DeveloperSection = lazyChunk(() =>
  loadDeveloperSection().then((m) => ({ default: m.DeveloperSectionSwitch })),
)
import { t as translateNow, translate, useT, type MessageKey } from '../../i18n'
import './settings/settings.css'

const SECTION_DEFS = [
  { key: 'profile', labelKey: 'settings.section.profile' },
  { key: 'model', labelKey: 'settings.section.model' },
  { key: 'chat', labelKey: 'settings.section.chat' },
  { key: 'memory', labelKey: 'settings.section.memory' },
  { key: 'permissions', labelKey: 'settings.section.permissions' },
  { key: 'dedup', labelKey: 'settings.section.dedup' },
  { key: 'intel', labelKey: 'settings.section.intel' },
  { key: 'appearance', labelKey: 'settings.section.appearance' },
  { key: 'desktop', labelKey: 'settings.section.desktop' },
  { key: 'shortcuts', labelKey: 'settings.section.shortcuts' },
  { key: 'mcp', labelKey: 'settings.section.mcp' },
  { key: 'currency', labelKey: 'settings.section.currency' },
  { key: 'security', labelKey: 'settings.section.security' },
  { key: 'data', labelKey: 'settings.section.data' },
  { key: 'terminal', labelKey: 'settings.section.terminal' },
  { key: 'help', labelKey: 'settings.section.help' },
  { key: 'developer', labelKey: 'settings.section.developer' },
  { key: 'aiUsage', labelKey: 'settings.section.aiUsage' },
] as const

// `label` is read when it is used — never frozen at module load — so it follows the language.
export const SECTIONS = SECTION_DEFS.map((s) => ({
  ...s,
  get label(): string {
    return translateNow(s.labelKey)
  },
}))

export type Section = (typeof SECTION_DEFS)[number]['key']

// The phone presents the sections as a DRILL-DOWN list rather than a tab row: all sections do not
// fit a phone's width, so the row scrolled horizontally and most sections sat off-screen with
// no affordance saying so. A grouped menu shows every section at once and matches what a phone user
// expects settings to be. Desktop keeps the rail — it has the width for it.
const SECTION_GROUPS: { titleKey: string; keys: Section[] }[] = [
  { titleKey: 'settings.group.account', keys: ['profile', 'security'] },
  { titleKey: 'settings.group.assistant', keys: ['model', 'chat', 'memory', 'permissions'] },
  {
    titleKey: 'settings.group.app',
    keys: ['appearance', 'desktop', 'currency', 'dedup', 'intel'],
  },
  { titleKey: 'settings.group.phoneApps', keys: ['shortcuts', 'mcp'] },
  { titleKey: 'settings.group.advanced', keys: ['data', 'terminal', 'developer', 'aiUsage'] },
  { titleKey: 'settings.group.support', keys: ['help'] },
]

// Hovering a section starts its chunk download, so the click usually finds it already there.
const SECTION_LOADERS: Partial<Record<Section, () => Promise<unknown>>> = {
  model: loadModelSection,
  aiUsage: loadAiUsageSection,
  chat: loadChatSection,
  memory: loadMemorySection,
  permissions: loadPermissionsSection,
  dedup: loadDedupSection,
  intel: loadIntelSection,
  appearance: loadAppearanceSection,
  desktop: loadDesktopSection,
  currency: loadCurrencySection,
  security: loadSecuritySection,
  data: loadDataSection,
  terminal: loadTerminalSection,
  shortcuts: loadShortcutsSection,
  mcp: loadMcpSection,
  developer: loadDeveloperSection,
}

function SectionFallback() {
  return (
    <div className="rd-set-skel" aria-hidden="true">
      {[0, 1, 2].map((i) => (
        <div className="rd-set-skelpanel" key={i}>
          <span className="rd-set-skelbar" />
          <span className="rd-set-skelbar short" />
        </div>
      ))}
    </div>
  )
}

function sectionIcon(key: Section) {
  if (key === 'model') return <Spark size={18} />
  const Icon = SECTION_ICONS[key]
  return <Icon size={18} strokeWidth={1.7} aria-hidden="true" />
}

const SECTION_KEYS: readonly string[] = SECTIONS.map((s) => s.key)

// AI keeps the Lucius Spark identity mark; ordinary section icons come from the app-owned
// Lucide seam so Settings has no remote icon-font dependency.
const SECTION_ICONS: Record<Exclude<Section, 'model'>, ComponentType<IconProps>> = {
  profile: User,
  aiUsage: ChartBar,
  chat: MessageSquare,
  memory: Brain,
  permissions: ShieldCheck,
  dedup: Copy,
  intel: Radar,
  appearance: Palette,
  desktop: Monitor,
  shortcuts: Smartphone,
  mcp: Plug,
  currency: WalletCards,
  security: LockKeyhole,
  data: Database,
  terminal: Terminal,
  help: Info,
  developer: Code2,
}

// Extra words that should match a section in search but aren't in its label. Searched in the
// interface language AND in English, so an English term still finds its section.
const SECTION_TERMS: Record<Section, MessageKey> = {
  profile: 'settings.section.profile.terms',
  model: 'settings.section.model.terms',
  aiUsage: 'settings.section.aiUsage.terms',
  chat: 'settings.section.chat.terms',
  memory: 'settings.section.memory.terms',
  permissions: 'settings.section.permissions.terms',
  dedup: 'settings.section.dedup.terms',
  intel: 'settings.section.intel.terms',
  appearance: 'settings.section.appearance.terms',
  desktop: 'settings.section.desktop.terms',
  currency: 'settings.section.currency.terms',
  security: 'settings.section.security.terms',
  data: 'settings.section.data.terms',
  terminal: 'settings.section.terminal.terms',
  help: 'settings.section.help.terms',
  shortcuts: 'settings.section.shortcuts.terms',
  mcp: 'settings.section.mcp.terms',
  developer: 'settings.section.developer.terms',
}

const BODY: Record<Exclude<Section, 'profile'>, ComponentType<SectionProps>> = {
  model: ModelSection,
  aiUsage: AiUsageSection,
  chat: ChatSection,
  memory: MemorySection,
  permissions: PermissionsSection,
  dedup: DedupSection,
  intel: IntelSection,
  appearance: AppearanceSection,
  desktop: DesktopSection,
  shortcuts: ShortcutsSection,
  mcp: McpSection,
  currency: CurrencySection,
  security: SecuritySection,
  data: DataSection,
  terminal: TerminalSection,
  help: HelpSection,
  developer: DeveloperSection,
}

export interface SettingsProps {
  /** Deep-link from ?sub= — e.g. Overview's "Import a statement" sends ?sub=data. */
  subTabRequest?: string
  /** Closing the overlay returns to whatever was underneath it. */
  onClose?: () => void
  /** Threads import_review_default into an already-open Accounts tab without a refetch. */
  onReviewDefaultChange?: (v: 'skip' | 'merge') => void
  /** Behind an authenticating proxy, sign-in is not this app's business: Security keeps only the API token. */
  gatewayMode?: boolean
}

export function Settings({
  subTabRequest,
  onClose,
  onReviewDefaultChange,
  gatewayMode = false,
}: SettingsProps) {
  const t = useT()
  const terminalAvailable = useTerminalAvailable(gatewayMode)
  const sectionAvailable = (key: string) =>
    key === 'desktop'
      ? Boolean(desktopBridge() || desktopClientBridge())
      : key !== 'terminal' || terminalAvailable
  const navigate = useNavigate()
  // A ?sub= deep-link seeds the INITIAL section rather than being applied by an effect after
  // the fact. Applying it afterwards meant the first paint opened the default section, the
  // mirror effect below wrote that back to the URL, and the deep-link effect then corrected
  // it — two competing writes to the same search param on one mount, which the router
  // resolved by re-running load() until it exceeded its update depth.
  // Only a ?sub= naming one of OUR sections counts: goTo('settings') carries the backdrop
  // tab's search along, so /investments?sub=activity arrives here as sub=activity.
  const requested =
    subTabRequest && SECTION_KEYS.includes(subTabRequest) && sectionAvailable(subTabRequest)
      ? (subTabRequest as Section)
      : null
  // Nothing is remembered across a close (owner: "let's not cache or store that") — every
  // open starts at Profile, or at the section the URL names.
  const [section, setSection] = useState<Section>(requested ?? 'profile')
  const [q, setQ] = useState('')
  // Phone only: false = the section list, true = one section's content.
  const [drilled, setDrilled] = useState(requested !== null)
  // Same cache key ProfileSection reads, so naming the user here costs no extra request.
  const { data: me } = useCachedFetchState<{ name?: string | null; nickname?: string | null }>(
    PROFILE_KEY,
    () => fetchJson<{ name?: string | null; nickname?: string | null }>(PROFILE_KEY),
    { staleTime: 0 },
  )
  const myName = (me?.name || '').trim()
  const myInitials =
    myName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]!.toUpperCase())
      .join('') || '?'
  const [toast, toastNode] = useToast()
  const bodyRef = useRef<HTMLDivElement>(null)
  // A callback ref, not useRef: a section (ProfileSection's sticky save bar) portals into this
  // node, so Settings must RE-RENDER once it mounts or the section keeps the `null` it got on
  // Settings' own first pass forever — a plain ref's `.current` update doesn't trigger that.
  const [actionBarSlot, setActionBarSlot] = useState<HTMLDivElement | null>(null)
  // Below the phone breakpoint the rail becomes a top bar. It uses the app's OWN section
  // switcher (PageTabs) rather than the prototype's bespoke chip row, so Settings switches
  // sections the same way every other tab in this app does.
  const isMobile = useIsMobile()
  // A section with a page of its own (Memory's topic page) says how to go back from it; the
  // sheethead's ‹ and a right swipe both take that step first, then back to the section list. The
  // section clears it when it unmounts, so leaving the section needs no reset here.
  const [back, setBack] = useState<SectionBack | null>(null)
  // A right swipe over the drilled-in section pane is the touch equivalent of the ‹ chevron.
  const swipeBackHandlers = useSwipeBack(
    () => (back ? back.onBack() : setDrilled(false)),
    isMobile && drilled,
  )

  // ── ?sub= has exactly ONE writer per direction ──────────────────────────────
  // Mirroring `section` into the URL from an effect on [section] looked simpler, but it
  // fought the inbound deep-link: an incoming ?sub= change re-runs that effect BEFORE the
  // deep-link effect has moved `section`, so it rewrote the URL back to the section the user
  // was leaving, which moved `section`, which rewrote the URL… TanStack re-ran load() until it
  // exceeded its update depth. Outbound writes now happen where the user acts; inbound ones
  // only ever set state.
  const setSec = (s: Section) => {
    setSection(s)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    void navigate({
      to: '/settings',
      search: ((prev: any) => ({ ...prev, sub: s })) as any,
      replace: true,
    } as never)
  }

  // Stamp the URL once on open, so a reload or a shared link lands where you left — unless it
  // already names a section, in which case there is nothing to say.
  const stamped = useRef(false)
  useEffect(() => {
    if (stamped.current) return
    stamped.current = true
    if (requested) return
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    void navigate({
      to: '/settings',
      search: ((prev: any) => ({ ...prev, sub: section })) as any,
      replace: true,
    } as never)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // A LATER ?sub= change — Overview's "Import a statement" while Settings is already open.
  // Applied once per distinct value so the user can still switch sections by hand afterwards.
  const lastSubReq = useRef<string | null>(null)
  useEffect(() => {
    if (!subTabRequest || lastSubReq.current === subTabRequest) return
    lastSubReq.current = subTabRequest
    if (SECTION_KEYS.includes(subTabRequest) && sectionAvailable(subTabRequest))
      setSection(subTabRequest as Section)
  }, [subTabRequest])

  // a fresh section always starts at the top of the pane
  useEffect(() => {
    if (bodyRef.current) bodyRef.current.scrollTop = 0
  }, [section])

  // ── Scroll indicator ────────────────────────────────────────────────────────
  // A native scrollbar is IN FLOW: it eats width on the scrollbar side, so the content can
  // have equal left/right padding or a visible scrollbar, never both — unless you reserve a
  // gutter on both edges, which wastes a strip of the pane for nothing. So the native one is
  // sized to zero and this draws the thumb over the padding instead: equal padding, a real
  // indicator, and zero layout cost on every platform.
  // Sections declare their first load via useSectionBusy; the pane renders the skeleton.
  const [busyCount, setBusyCount] = useState(0)
  const bumpBusy = useRef((delta: number) => setBusyCount((n) => Math.max(0, n + delta))).current
  // Sections wrap their writes in useSaving(); the shell shows one "Saving…" pill for all of them.
  const [savingCount, setSavingCount] = useState(0)
  const [savedCount, setSavedCount] = useState(0)
  const bumpSaving = useCallback((delta: number, failed?: boolean) => {
    setSavingCount((n) => Math.max(0, n + delta))
    if (delta < 0 && !failed) setSavedCount((n) => n + 1)
  }, [])

  const active = SECTIONS.find((s) => s.key === section) || SECTIONS[0]!

  const needle = q.trim().toLowerCase()
  const availableSections = SECTIONS.filter((s) => sectionAvailable(s.key))
  const shown = needle
    ? availableSections.filter((s) =>
        [
          t(s.labelKey),
          t(SECTION_TERMS[s.key]),
          translate('en', s.labelKey),
          translate('en', SECTION_TERMS[s.key]),
        ]
          .join(' ')
          .toLowerCase()
          .includes(needle),
      )
    : availableSections

  const close = () => onClose?.()

  const closeBtn = (
    <button
      type="button"
      className="rd-set-x"
      onClick={close}
      aria-label={t('settings.shell.close')}
    >
      <X size={16} strokeWidth={1.8} aria-hidden="true" />
    </button>
  )

  const Body = section === 'profile' ? null : BODY[section]

  return (
    <Modal
      open
      onClose={close}
      title={t('settings.shell.title')}
      size="workspace"
      className="onw-settings"
      overlayClassName="onw-settings-overlay"
      mobileDockedSheet
    >
      {isMobile ? (
        <>
          {/* Grab handle — visual affordance only, same as every other bottom sheet: the
              whole card is the actual drag-to-dismiss target, wired in by Modal itself
              (`mobileDockedSheet`) via the shared useSheetDragToDismiss gesture. */}
          <div className="rd-set-grab" aria-hidden="true">
            <span className="rd-set-grabbar" />
          </div>
          <div className="rd-set-sheethead">
            {drilled ? (
              <button
                type="button"
                className="rd-set-x"
                onClick={() => (back ? back.onBack() : setDrilled(false))}
                aria-label={
                  back
                    ? t('settings.shell.backTo', { label: back.label })
                    : t('settings.shell.backToAll')
                }
              >
                <ChevronLeft size={22} strokeWidth={1.8} aria-hidden="true" />
              </button>
            ) : (
              closeBtn
            )}
            <span className="rd-set-sheettitle">
              {drilled ? t(active.labelKey) : t('settings.shell.title')}
            </span>
          </div>
        </>
      ) : null}
      {isMobile ? null : (
        <nav className="rd-set-nav" aria-label={t('settings.shell.sectionNav')}>
          {/* No search on a phone: all sections are visible in the drill-down menu, so the
            field was a permanent row of chrome buying nothing. */}
          {isMobile ? null : (
            <div className="rd-set-search">
              <span className="rd-set-search-ic">
                <Search size={18} strokeWidth={1.8} aria-hidden="true" />
              </span>
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder={t('settings.shell.search')}
                aria-label={t('settings.shell.searchLabel')}
              />
              {q ? (
                <button
                  type="button"
                  className="rd-set-search-x"
                  onClick={() => setQ('')}
                  aria-label={t('settings.shell.clearSearch')}
                >
                  <X size={12} strokeWidth={2.2} aria-hidden="true" />
                </button>
              ) : null}
            </div>
          )}
          {isMobile ? (
            shown.length ? (
              <PageTabs
                tabs={shown.map((s) => ({ key: s.key, label: t(s.labelKey) }))}
                value={section}
                onChange={setSec}
                ariaLabel={t('settings.shell.sectionNav')}
                className="rd-set-pagetabs"
              />
            ) : (
              <span className="rd-set-nohits">{t('settings.shell.noHits')}</span>
            )
          ) : (
            <div className="rd-set-navlist">
              {shown.map((s) => (
                <button
                  type="button"
                  key={s.key}
                  onClick={() => setSec(s.key)}
                  onPointerEnter={() => void SECTION_LOADERS[s.key]?.()}
                  aria-current={section === s.key ? 'page' : undefined}
                  aria-label={t(s.labelKey)}
                  className={'rd-set-navitem' + (section === s.key ? ' on' : '')}
                >
                  <span className="ic">{sectionIcon(s.key)}</span>
                  <span className="rd-set-navlabel">{t(s.labelKey)}</span>
                </button>
              ))}
              {!shown.length ? (
                <span className="rd-set-nohits">{t('settings.shell.noHits')}</span>
              ) : null}
            </div>
          )}
          <SettingsVersion />
        </nav>
      )}
      <div className="rd-set-pane" {...swipeBackHandlers}>
        {/* A real header bar, NOT the prototype's title-inside-the-scroller. The close button
            is pinned to the pane, so with the title scrolling away the ✕ was left floating
            over whatever row happened to be under it. Making it a sibling of the scroller
            keeps both parked without sticky positioning, negative margins or a z-index
            fight with the rows. */}
        {isMobile ? null : (
          <div className="rd-set-topbar">
            {back ? (
              <div className="rd-set-hslot">
                <button type="button" className="rd-set-back" onClick={back.onBack}>
                  <ChevronLeft size={16} strokeWidth={1.8} aria-hidden="true" />
                  {back.label}
                </button>
              </div>
            ) : (
              <h2 className="rd-set-h">{t(active.labelKey)}</h2>
            )}
            {closeBtn}
          </div>
        )}
        {/* data-autofocus parks the dialog's initial focus on the scroller. Without it Radix
            focuses the first focusable child — the search box — which on a phone means the
            keyboard springs up and the field wears a focus ring before you've touched it. */}
        <div className="rd-set-scrollwrap">
          <div
            className="rd-set-body"
            ref={bodyRef}
            tabIndex={-1}
            data-autofocus=""
            data-screen-label={'Settings — ' + section} // i18n-ignore: Lucius's screen context
            aria-busy={busyCount > 0 || undefined}
          >
            {isMobile && !drilled ? (
              <div className="rd-set-menu">
                {/* Tapping the card opens Profile — the block names the account, so the only
                  thing it can usefully do is take you to that account's settings. */}
                <button
                  type="button"
                  className="rd-set-me"
                  onClick={() => {
                    setSec('profile')
                    setDrilled(true)
                  }}
                >
                  <span className="rd-set-meavatar" aria-hidden="true">
                    {myInitials}
                  </span>
                  <span className="rd-set-mename">{myName || t('settings.shell.yourProfile')}</span>
                  <span className="rd-set-menuchev" aria-hidden="true">
                    <ChevronRight size={18} strokeWidth={1.8} />
                  </span>
                </button>
                {SECTION_GROUPS.map((g) => (
                  <div className="rd-set-menugroup" key={g.titleKey}>
                    <h3 className="rd-set-menuhead">{t(g.titleKey)}</h3>
                    <div className="rd-set-menucard">
                      {g.keys.flatMap((k) => {
                        const item = availableSections.find((x) => x.key === k)
                        if (!item) return []
                        return (
                          <button
                            type="button"
                            key={k}
                            className="rd-set-menurow"
                            onPointerDown={() => void SECTION_LOADERS[k]?.()}
                            onClick={() => {
                              setSec(k)
                              setDrilled(true)
                            }}
                          >
                            <span className="rd-set-menuic">{sectionIcon(k)}</span>
                            <span className="rd-set-menulabel">{t(item.labelKey)}</span>
                            <span className="rd-set-menuchev" aria-hidden="true">
                              <ChevronRight size={18} strokeWidth={1.8} />
                            </span>
                          </button>
                        )
                      })}
                    </div>
                  </div>
                ))}
                <SettingsVersion />
              </div>
            ) : (
              <SectionBusyProvider onChange={bumpBusy}>
                <SectionSavingProvider onChange={bumpSaving}>
                  <SectionBackProvider value={setBack}>
                    {Body ? (
                      <Suspense fallback={<SectionFallback />}>
                        <Body
                          toast={toast}
                          actionBarSlot={actionBarSlot}
                          gatewayMode={gatewayMode}
                          openSection={(key) => setSec(key as Section)}
                        />
                      </Suspense>
                    ) : (
                      <ProfileSection
                        toast={toast}
                        onReviewDefaultChange={onReviewDefaultChange}
                        actionBarSlot={actionBarSlot}
                      />
                    )}
                  </SectionBackProvider>
                </SectionSavingProvider>
              </SectionBusyProvider>
            )}
          </div>
        </div>
        {/* A section with its own sticky save bar (ProfileSection) portals into this — a
            sibling of the scroller, exactly like the topbar's close button above, so the bar
            never floats, sticky, over content still inside `.rd-set-body`'s own scroll. Empty
            and invisible for every other section. */}
        <div className="rd-set-actionbar-slot" ref={setActionBarSlot} />
      </div>
      {toastNode}
      <SavingIndicator
        active={savingCount > 0}
        savedCount={savedCount}
        quiet={Boolean(toastNode)}
      />
    </Modal>
  )
}
