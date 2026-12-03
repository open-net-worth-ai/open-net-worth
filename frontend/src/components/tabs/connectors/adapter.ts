// The ONLY seam between the wire shape (`types.ts` — backend `ConnectorView`) and the
// screen shape (`model.ts` — what the prototype's components expect).
//
// `GET /api/connectors` returns a FLAT list, `{connectors: [...]}` — 20 entries on a
// fresh instance (14 built-ins + one card per web-search provider), growing with MCP
// servers. Family grouping, install state, status vocabulary and tool grouping are all
// derived here so every screen reads one truth.

import { translate, type TFunction } from '../../../i18n'
import { CATALOG, catalogProvenanceFor } from './catalog'
import { connectorLogo } from './logos'
import type { McpEditTarget } from './mcpConfig'
import type { OAuthSummary } from './mcpApi'
import type { Connector } from './types'
import {
  buildToolGroups,
  type ConnectorDetailEntry,
  type ConnectorFamily,
  type PermissionLevel,
  type PermissionMap,
  type StatusTone,
} from './model'

const MCP_PREFIX = 'mcp:'
const WEB_SEARCH_PREFIX = 'web_search:'

/** Coarse `status` (not_configured | configured | active | error) PLUS the raw MCP
 *  `last_status` vocabulary, which rides in the connector's `config` — `connect_error`
 *  vs. `auth_error` is the MCP-specific fact `statusOf` needs and `status` cannot carry. */
const ERROR_STATUSES = new Set(['error', 'connect_error', 'auth_error', 'failed'])

/** The family of a connector the directory never shows as a card. Every other one sits under
 *  the family its catalog entry gives it, so the connected list and Browse can't disagree, and
 *  only an MCP server is ever under MCP. An ARRAY: a connector appears under every section it
 *  belongs to (spec §1). Webhook is a Channel here; only the directory never offers it (§8). */
const UNLISTED_FAMILIES: Record<string, ConnectorFamily[]> = {
  webhook: ['Channel'],
  // One per API the user added (`rest:<slug>`); the catalog only has the entry that adds one.
  rest: ['API'],
  yodlee: ['Data source'],
}

/** The fallback category glyph + tint per kind. A connector with a licensed brand mark shows
 *  that instead — see `logos.ts` and D25; these stay as the answer for everything else. */
const PRESENTATION: Record<string, { icon: string; hue: string }> = {
  telegram: { icon: 'chat', hue: 'var(--accent)' },
  voice: { icon: 'voice', hue: 'var(--cta)' },
  webhook: { icon: 'link', hue: 'var(--cash-c)' },
  rest: { icon: 'link2', hue: 'var(--accent)' },
  email: { icon: 'mail', hue: 'var(--recv)' },
  actual_budget: { icon: 'accounts', hue: 'var(--accent)' },
  plaid: { icon: 'accounts', hue: 'var(--crypto)' },
  lunch_flow: { icon: 'accounts', hue: 'var(--good)' },
  enable_banking: { icon: 'accounts', hue: 'var(--cash-c)' },
  gocardless: { icon: 'accounts', hue: 'var(--recv)' },
  yodlee: { icon: 'accounts', hue: 'var(--good)' },
  alpaca: { icon: 'investments', hue: 'var(--crypto)' },
  ibkr: { icon: 'investments', hue: 'var(--ibkr)' },
  yahoo_finance: { icon: 'investments', hue: 'var(--cash-c)' },
  coingecko: { icon: 'investments', hue: 'var(--crypto)' },
  web_search: { icon: 'search', hue: 'var(--warn)' },
  mcp: { icon: 'cpu', hue: 'var(--apt)' },
}

/** Publisher line (spec §3 "Developed by"/"Powered by", §5 vendor trust). Deliberately
 *  absent for `mcp` — a server we did not publish claims no author, and VendorTrust renders
 *  "Unknown publisher" plus the stronger warning for it.
 *
 *  Keyed by `kind` for a connector that is ONE kind = ONE publisher, and by the
 *  full connector `id` for web-search — six providers share the kind `"web_search"` but
 *  each has its own real publisher, so the id-first lookup below (mirroring the SAME
 *  id-before-kind pattern `_decorate` already uses backend-side for description/tools) picks
 *  the right one. `url` is the SAME value as the catalog's own `homepageUrl` for this id —
 *  this map previously carried no url at all, so the installed detail page rendered every
 *  native publisher's name as unlinked plain text even though the browse-time preview always
 *  linked it (owner-flagged gap, 2026-08-21). Also previously missing `simplefin`/
 *  `lunch_money`/`ynab`/every web-search provider entirely — no attribution line rendered for
 *  any of them once installed. */
const DEVELOPERS: Record<string, { name: string; url: string }> = {
  telegram: { name: 'Open Net Worth', url: 'https://opennetworth.ai' },
  voice: { name: 'Open Net Worth', url: 'https://opennetworth.ai' },
  webhook: { name: 'Open Net Worth', url: 'https://opennetworth.ai' },
  email: { name: 'Open Net Worth', url: 'https://opennetworth.ai' },
  rest: { name: 'Open Net Worth', url: 'https://opennetworth.ai' },
  simplefin: { name: 'SimpleFIN', url: 'https://www.simplefin.org/' },
  plaid: { name: 'Plaid Inc.', url: 'https://plaid.com/docs/link/' },
  lunch_money: { name: 'Lunch Money', url: 'https://lunchmoney.app' },
  lunch_flow: { name: 'Lunch Flow', url: 'https://lunchflow.app' },
  ynab: { name: 'YNAB', url: 'https://www.ynab.com' },
  actual_budget: { name: 'Actual Budget', url: 'https://actualbudget.org' },
  enable_banking: {
    name: 'Enable Banking',
    url: 'https://enablebanking.com/docs/api/reference/',
  },
  gocardless: {
    name: 'GoCardless',
    url: 'https://docs.gocardless.com/bank-account-data/overview',
  },
  yodlee: { name: 'Yodlee (Envestnet)', url: 'https://www.yodlee.com/' },
  alpaca: {
    name: 'Alpaca Securities',
    url: 'https://docs.alpaca.markets/us/docs/trading-api',
  },
  ibkr: {
    name: 'Interactive Brokers',
    url: 'https://www.interactivebrokers.com/docs/web-api/flex-web-service/introduction',
  },
  // Same "Open Net Worth" treatment as telegram/webhook/email above: we built and operate
  // this integration ourselves, even though the data underneath comes from a vendor's API —
  // the vendor (Yahoo, CoinGecko) is still named in the card's own name/description, just
  // not on this specific "who wrote this connector" line (see ConnectorDetail.tsx's own
  // comment on the non-MCP "Developed by" line for the full reasoning).
  yahoo_finance: { name: 'Open Net Worth', url: 'https://opennetworth.ai' },
  coingecko: { name: 'Open Net Worth', url: 'https://opennetworth.ai' },
  'web_search:duckduckgo': { name: 'DuckDuckGo', url: 'https://duckduckgo.com/' },
  'web_search:tavily': {
    name: 'Tavily AI',
    url: 'https://docs.tavily.com/documentation/api-reference/endpoint/search',
  },
  'web_search:perplexity': {
    name: 'Perplexity AI',
    url: 'https://docs.perplexity.ai/docs/getting-started/overview',
  },
  'web_search:serper': { name: 'Serper', url: 'https://serper.dev/' },
  'web_search:google_pse': {
    name: 'Google',
    url: 'https://developers.google.com/custom-search/v1/overview',
  },
  'web_search:firecrawl': { name: 'Firecrawl', url: 'https://docs.firecrawl.dev/' },
}

/** Tappable example prompts that seed the composer (spec §3). Presentational catalog
 *  data — the API carries no prompt field. Message keys: an entry's `prompts` carry the English
 *  text, and `promptLabel` translates one at render. */
const PROMPTS: Record<string, string[]> = {
  telegram: ['connectors.adapter.promptTelegramSummary', 'connectors.adapter.promptTelegramDrop'],
  email: ['connectors.adapter.promptEmailReparse', 'connectors.adapter.promptEmailDigest'],
  plaid: ['connectors.adapter.promptPlaidReconnect', 'connectors.adapter.promptPlaidShow'],
  lunch_flow: ['connectors.adapter.promptLunchFlowSync', 'connectors.adapter.promptLunchFlowShow'],
  enable_banking: [
    'connectors.adapter.promptEnableBankingSync',
    'connectors.adapter.promptEnableBankingShow',
  ],
  gocardless: [
    'connectors.adapter.promptGoCardlessFetch',
    'connectors.adapter.promptGoCardlessShow',
  ],
  yodlee: ['connectors.adapter.promptYodleeSync', 'connectors.adapter.promptYodleeShow'],
  alpaca: ['connectors.adapter.promptAlpacaImport', 'connectors.adapter.promptAlpacaCash'],
  ibkr: ['connectors.adapter.promptIbkrTrades', 'connectors.adapter.promptIbkrCash'],
  web_search: ['connectors.adapter.promptWebRate', 'connectors.adapter.promptWebGst'],
}

/** A suggested prompt (as `ConnectorDetailEntry.prompts` carries it, in English) in the reader's
 *  language — what the chip shows and what seeds the composer. Unknown text passes through. */
export function promptLabel(t: TFunction, prompt: string): string {
  for (const keys of Object.values(PROMPTS)) {
    for (const key of keys) if (translate('en', key) === prompt) return t(key)
  }
  return prompt
}

/** `statusOf`'s English vocabulary (kept for logic, tests and Lucius's context) → message key. */
const STATUS_KEYS: Record<string, string> = {
  'Sign-in needed': 'connectors.adapter.statusSignInNeeded',
  Error: 'connectors.adapter.statusError',
  'Authentication issue': 'connectors.adapter.statusAuthIssue',
  'Auth error': 'connectors.adapter.statusAuthError',
  Connected: 'connectors.adapter.statusConnected',
  'Finish setup': 'connectors.adapter.statusFinishSetup',
  'Not connected': 'connectors.adapter.statusNotConnected',
  Disconnected: 'connectors.adapter.statusDisconnected',
}

/** A connector's `statusText`, as the reader's language says it. */
export function statusLabel(t: TFunction, statusText: string): string {
  const key = STATUS_KEYS[statusText]
  return key ? t(key) : statusText
}

/** The fix button's words (`ConnectorEntry.fixLabel` is the English value logic compares). */
export function fixLabelText(t: TFunction, fixLabel: 'Authenticate' | 'Reconnect'): string {
  return t(
    fixLabel === 'Authenticate'
      ? 'connectors.adapter.fixAuthenticate'
      : 'connectors.adapter.fixReconnect',
  )
}

/** An inline tag beside a connector's name (`Default`), translated. */
export function tagLabel(t: TFunction, tag: string): string {
  return tag === 'Default' ? t('connectors.adapter.tagDefault') : tag
}

/** `web_search` and `mcp` ids are `<kind>:<instance>`; everything else is the bare kind. */
function kindOf(c: Connector): string {
  return c.kind || ''
}

/** The connector's public settings and state; its shape differs per kind. */
/** A bank connector with a bank waiting for the user: Plaid's `reconnect_needed` list, or the
 *  count Enable Banking and GoCardless send (`banks_need_sign_in`). */
function aBankNeedsSignIn(cfg: Record<string, unknown>): boolean {
  const plaid = cfg.reconnect_needed
  return (Array.isArray(plaid) && plaid.length > 0) || Number(cfg.banks_need_sign_in ?? 0) > 0
}

function configOf(c: Connector): Record<string, unknown> {
  return c.config ?? {}
}

function str(cfg: Record<string, unknown>, key: string): string {
  const v = cfg[key]
  return typeof v === 'string' ? v : ''
}

/** The MCP-specific `auth_type` an oauth-aware caller needs — `ConnectorsTab.tsx`'s Reconnect
 *  reads this to decide whether a dead sign-in needs a fresh popup (`oauth`) or just a retest
 *  (every other auth type). `''` for a non-MCP connector, which carries no such field at all. */
export function mcpAuthType(c: Connector): string {
  return str(configOf(c), 'auth_type')
}

/** Token-free OAuth status (`McpClientStore._oauth_summary`) for an MCP server, or `null` when
 *  the wire carries none — a non-MCP connector. Every MCP server's `config` carries the key
 *  once `auth_type` can be `oauth` (RFC `2026-08-14-mcp-oauth` §4.4), so a present-but-
 *  `connected:false` block is the normal never-signed-in shape, not an absence. */
export function mcpOAuthSummary(c: Connector): OAuthSummary | null {
  const raw = configOf(c).oauth
  if (!raw || typeof raw !== 'object') return null
  return raw as OAuthSummary
}

/** Whether Reconnect should open the sign-in window at once: an OAuth server that never signed
 *  in, or whose sign-in the backend knows is dead. Anything else retries the connection first,
 *  because a failed read says nothing about the sign-in. */
export function mcpNeedsSignIn(c: Connector): boolean {
  if (mcpAuthType(c) !== 'oauth') return false
  const oauth = mcpOAuthSummary(c)
  return !oauth?.connected || oauth.needs_reauth
}

/** An OAuth server with no sign-in yet: there is nothing to reconnect, so its button authenticates.
 *  A sign-in that expired reads Reconnect, though it opens the same window. */
function mcpNeverSignedIn(c: Connector): boolean {
  return mcpAuthType(c) === 'oauth' && !mcpOAuthSummary(c)?.connected
}

/** Installed = it exists on this instance. A `not_configured` card is a DIRECTORY entry,
 *  not a list row — otherwise a fresh instance shows 13 rows of nothing. An MCP server is
 *  installed by virtue of being in the store, even before its first successful probe. */
export function isInstalled(c: Connector): boolean {
  if (c.id.startsWith(MCP_PREFIX)) return true
  return c.status !== 'not_configured'
}

/** One vocabulary: `Connected` for every healthy connector — no "Active" vs "Connected"
 *  distinction (spec §2). Attention means an ACTUAL error, never "configured but
 *  switched off": a connector the user deliberately disabled is not a problem to be
 *  solved (spec §1). This is why `health.ts`'s `needsAttention` is NOT reused — it
 *  deliberately flags `configured_disabled`, which this design rejects. */
/** An MCP server that is off and has never listed a tool. Connecting once saves its tools,
 *  and a Pause keeps them — so off with none means it never connected (an abandoned OAuth
 *  add, or "Save without connecting"), not that the user paused it. */
export function mcpNeverConnected(c: Connector): boolean {
  return c.id.startsWith(MCP_PREFIX) && !c.enabled && !(c.tools ?? []).length
}

export function statusOf(c: Connector): {
  statusText: string
  tone: StatusTone
  attention: boolean
} {
  const cfg = configOf(c)
  const lastStatus = str(cfg, 'last_status')
  // A bank that wants its sign-in renewed: the keys are fine, nothing syncs until Reconnect.
  // Read from each bank too: another bank's good read overwrites `last_status`, which left the
  // list saying "Connected" while one bank waited for a sign-in (UAT 2026-11-14).
  if (lastStatus === 'reconnect_needed' || aBankNeedsSignIn(cfg)) {
    return { statusText: 'Sign-in needed', tone: 'warn', attention: true }
  }
  if (ERROR_STATUSES.has(c.status) || ERROR_STATUSES.has(lastStatus)) {
    const authError = c.status === 'auth_error' || lastStatus === 'auth_error'
    if (!authError) return { statusText: 'Error', tone: 'bad', attention: true }
    return {
      statusText: c.id.startsWith(MCP_PREFIX) ? 'Authentication issue' : 'Auth error',
      tone: 'warn',
      attention: true,
    }
  }
  if (c.enabled) return { statusText: 'Connected', tone: 'good', attention: false }
  // An MCP server that is off and has never listed a tool never connected: an OAuth sign-in
  // whose add was abandoned, or "Save without connecting". "Disconnected" read as broken and
  // hid the one step left (UAT 2026-11-19). Still no attention: off is never a problem (§1).
  if (mcpNeverConnected(c)) {
    return { statusText: 'Finish setup', tone: 'warn', attention: false }
  }
  // "Disconnected" implies a connection that existed and then dropped — wrong for a
  // connector that has never been set up at all, which reads as "something broke" rather
  // than "nothing's been entered yet". An MCP server is configured the moment it's in the
  // store (its endpoint WAS the setup), matching `toEntry`'s own `configured` derivation
  // below — everything else earns "configured" by having credentials on file.
  const everConfigured = c.id.startsWith(MCP_PREFIX) || c.status !== 'not_configured'
  if (!everConfigured) return { statusText: 'Not connected', tone: '', attention: false }
  return { statusText: 'Disconnected', tone: '', attention: false }
}

/** The wire now carries the REAL three-value level per tool, joined server-side from the
 *  permission ladder — so this is a straight copy, not a mapping. A tool arriving without
 *  one is left out of the map entirely rather than defaulted here: `toolPermission` already
 *  owns what an absent entry means (`DEFAULT_PERMISSION`), and writing a second default
 *  beside it is how the two drift. */
function permsOf(c: Connector): PermissionMap {
  const out: PermissionMap = {}
  for (const t of c.tools ?? []) {
    if (t.level) out[t.name] = t.level satisfies PermissionLevel
  }
  return out
}

function displayName(c: Connector): string {
  // "Web search · Tavily" → "Tavily"; the family section already says Web.
  if (c.id.startsWith(WEB_SEARCH_PREFIX)) return c.name.replace(/^Web search\s*•\s*/, '') || c.name
  // An MCP server still named what its handshake called itself ("gemini-mcp") shows the
  // human title the same handshake gave ("Gemini"); a name the user typed always wins.
  if (c.id.startsWith(MCP_PREFIX)) {
    const cfg = configOf(c)
    const title = str(cfg, 'server_info_title')
    if (title && c.name === str(cfg, 'server_info_name')) return title
  }
  return c.name || c.id
}

/** The endpoint being trusted — URL for a remote server, the command line for stdio. */
function endpointOf(c: Connector): string | undefined {
  if (!c.id.startsWith(MCP_PREFIX)) return undefined
  const cfg = configOf(c)
  const url = str(cfg, 'url')
  if (url) return url
  const command = str(cfg, 'command')
  if (!command) return undefined
  const args = Array.isArray(cfg.args)
    ? (cfg.args as unknown[]).filter((a) => typeof a === 'string')
    : []
  return [command, ...args].join(' ')
}

/** A user-added MCP server's own icon, served from our origin (`mcp.site_identity` fetched,
 *  sniffed and cached it). `icon_version` busts the browser's cache when it is re-fetched. */
function mcpIconUrl(c: Connector): string | undefined {
  const version = configOf(c).icon_version
  if (typeof version !== 'number') return undefined
  return `/api/mcp-clients/${encodeURIComponent(c.id.slice(MCP_PREFIX.length))}/icon?v=${version}`
}

/** The tints a connector the owner added themselves can take (a REST API, a custom MCP server).
 *  Every one is a theme token, so it follows light and dark, and each is a colour of its own:
 *  no grey (it read as switched off), no error red, and no two tokens that share a value. */
const TILE_TINTS = [
  'var(--accent)',
  'var(--act-teal)',
  'var(--bond)',
  'var(--good)',
  'var(--warn)',
  'var(--apt)',
  'var(--recv)',
  'var(--crypto)',
  'var(--violet)',
  'var(--overfunded)',
]

/** One tint per connector the owner added, chosen from its ID: with several REST APIs, or
 *  several custom MCP servers, they all drew the same glyph in the same colour and could only
 *  be told apart by reading (owner, 2026-11-11). From the ID, not the name, so a rename does
 *  not recolour it. */
export function tileTint(connectorId: string): string {
  // FNV-1a: a short id differs from the next by a letter or two, and a plain running sum put
  // most of them on the same few colours.
  let hash = 0x811c9dc5
  for (const ch of connectorId) {
    hash ^= ch.codePointAt(0)!
    hash = Math.imul(hash, 0x01000193) >>> 0
  }
  return TILE_TINTS[hash % TILE_TINTS.length]!
}

/** The character such a connector's tile shows: the first letter or digit of its name, in
 *  capitals. */
export function tileInitial(name: string): string {
  return (name.match(/[\p{L}\p{N}]/u)?.[0] ?? '?').toUpperCase()
}

/** Fold one wire connector into the shape every screen renders. */
export function toEntry(c: Connector): ConnectorDetailEntry {
  const kind = kindOf(c)
  const mcp = c.id.startsWith(MCP_PREFIX)
  const cfg = configOf(c)
  const look = PRESENTATION[kind] ?? { icon: 'cpu', hue: 'var(--faint)' }
  const tools = (c.tools ?? []).map((t) => t.name)
  const status = statusOf(c)
  // Matched by ENDPOINT — the thing being trusted, and the one part a user can't rename.
  const provenance = mcp ? catalogProvenanceFor(endpointOf(c)) : null
  // A server that describes itself (handshake `serverInfo.description`) is believed first; the
  // directory's text beats the rest — the instructions' first sentence is guidance for an AI,
  // and the generic line says nothing.
  const selfDescribed = mcp ? str(cfg, 'server_info_description') : ''
  // id-before-kind: web-search's six providers share one `kind` ("web_search") but
  // each has its own real publisher, so the specific id wins when it has its own entry —
  // same lookup order `connector_catalog.copy_for` uses backend-side for description/tools.
  const developer = DEVELOPERS[c.id] ?? DEVELOPERS[kind]
  // The catalog entry that provenance came from, so its inherited sub/desc translate at render.
  const catalogId = provenance
    ? CATALOG.find(
        (e) =>
          e.mcp &&
          e.publisher === provenance.publisher &&
          e.sub === provenance.sub &&
          e.desc === provenance.desc,
      )?.id
    : undefined
  const subFromCatalog = !selfDescribed && Boolean(provenance?.sub)
  const descFromCatalog = !selfDescribed && Boolean(provenance?.desc)
  // A connector that is the owner's own and has no mark of ours: a REST API they added
  // (`rest:<id>`, not the entry that adds one), or an MCP server the catalog does not know.
  // It gets a tint and an initial of its own in place of the kind's shared glyph.
  const ownTile = (kind === 'rest' && c.id.includes(':')) || (mcp && !provenance)

  return {
    id: c.id,
    name: displayName(c),
    kind,
    icon: look.icon,
    hue: ownTile ? tileTint(c.id) : look.hue,
    // Drawn only when no mark loads: a custom server that declares its own icon still shows it.
    letter: ownTile ? tileInitial(displayName(c)) : undefined,
    // A native connector's id IS its catalog id, so it resolves directly. An MCP server's is
    // whatever the user named it, so it never resolves directly and inherits from the catalog
    // entry its ENDPOINT matches instead — the same join, and the same reason, as provenance:
    // a server calling itself `stripe` must not be able to borrow Stripe's mark. Absent a
    // catalog match, a server shows the icon IT or its website declared — never ours.
    logo: provenance?.logo ?? (mcp ? mcpIconUrl(c) : connectorLogo(c.id)),
    families: mcp
      ? (provenance?.families ?? ['MCP'])
      : (CATALOG.find((e) => e.id === c.id)?.families ?? UNLISTED_FAMILIES[kind] ?? []),
    categories: mcp
      ? (provenance?.categories ?? [])
      : (CATALOG.find((e) => e.id === c.id)?.categories ?? []),
    tag: c.id.startsWith(WEB_SEARCH_PREFIX) && cfg.is_active === true ? 'Default' : undefined,
    statusText: status.statusText,
    tone: status.tone,
    attention: status.attention,
    fixLabel: mcp && mcpNeverSignedIn(c) ? 'Authenticate' : 'Reconnect',
    lastError: status.attention ? c.error || str(cfg, 'last_error') || undefined : undefined,
    enabled: c.enabled,
    // An MCP server is configured the moment it is in the store — its endpoint WAS the
    // setup. Everything else earns it by holding credentials.
    configured: mcp || c.status !== 'not_configured',
    neverConnected: mcpNeverConnected(c),
    sub: selfDescribed || provenance?.sub || c.short_description || endpointOf(c) || '',
    desc: selfDescribed
      ? ''
      : provenance?.desc || c.long_description || (mcp ? '' : c.short_description) || '',
    service: mcp ? undefined : CATALOG.find((e) => e.id === c.id)?.service,
    version: mcp ? str(cfg, 'server_info_version') || undefined : undefined,
    instructions: mcp ? str(cfg, 'server_info_instructions') || undefined : undefined,
    developer: provenance?.publisher ?? developer?.name,
    // An MCP server we recognise links its publisher exactly as its directory card does
    // (homepage, else repository) — the two screens must not disagree (D26).
    developerUrl: mcp
      ? (provenance?.homepageUrl ?? provenance?.repoUrl ?? undefined)
      : developer?.url,
    mcp,
    // The wire view carries no provenance of its own, so this is honest about what it knows:
    // a publisher we recognise reads `unverified`, and a server the user pointed us at reads
    // `unknown`. Never `verified` from the wire alone — that would claim we checked.
    //
    // The one thing we CAN check is the endpoint: a server installed from our own catalog is
    // matched back to its catalog entry and keeps its real verification, so Playwright MCP no
    // longer reads "Verified" on its directory card and "Unknown publisher" on its detail page
    // one click later. `catalog` is a leaf precisely so this lookup isn't a cycle.
    verification: provenance?.verification ?? (developer ? 'unverified' : 'unknown'),
    url: endpointOf(c),
    tools,
    toolGroups: buildToolGroups(c.tools ?? []),
    // A REST tool is named after its endpoint's id; what it actually calls is in its
    // description (`GET /accounts — Accounts`), which is worth a line of its own.
    toolSubs:
      kind === 'rest'
        ? Object.fromEntries(
            (c.tools ?? []).filter((t) => t.description).map((t) => [t.name, t.description]),
          )
        : undefined,
    prompts: (PROMPTS[kind] ?? []).map((key) => translate('en', key)),
    perms: permsOf(c),
    ...(catalogId ? { catalogId, subFromCatalog, descFromCatalog } : {}),
  }
}

/** The installed connectors, in wire order, as the list renders them. */
export function toEntries(connectors: Connector[]): ConnectorDetailEntry[] {
  return connectors.filter(isInstalled).map(toEntry)
}

function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : []
}

/**
 * The saved server behind an MCP connector row, as the edit flow reopens it (spec §3).
 *
 * Sourced from the row the tab ALREADY holds rather than a second `GET /api/mcp-clients`:
 * the view's `config` is `McpClientStore.public()` (minus `id`/`name`/`enabled`/`has_token`,
 * each of which is on the view itself), so this is the same data one round trip earlier — and
 * one source of truth for what the page is showing.
 *
 * `null` for anything that is not an MCP server: there is no add flow to reopen for a native
 * connector, whose own credential form is the setup surface instead.
 */
export function toMcpEditTarget(c: Connector): McpEditTarget | null {
  if (!c.id.startsWith(MCP_PREFIX)) return null
  const cfg = configOf(c)
  const auth = str(cfg, 'auth_type')
  const provenance = catalogProvenanceFor(endpointOf(c))
  return {
    serverId: c.id.slice(MCP_PREFIX.length),
    name: displayName(c),
    transport: str(cfg, 'transport') === 'stdio' ? 'local' : 'remote',
    url: str(cfg, 'url'),
    command: str(cfg, 'command'),
    args: strings(cfg.args).join(' '),
    envKeys: strings(cfg.env_keys),
    authType: auth === 'bearer' || auth === 'header' || auth === 'oauth' ? auth : 'none',
    authHeader: str(cfg, 'auth_header') || 'Authorization',
    hasToken: c.secrets_public?.has_token === true,
    oauth: mcpOAuthSummary(c),
    perms: permsOf(c),
    publisher: provenance?.publisher ?? undefined,
    verification: provenance?.verification ?? 'unknown',
    curated: provenance !== null,
  }
}
