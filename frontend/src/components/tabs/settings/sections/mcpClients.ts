// The ONE source of the copy-paste configs Settings → MCP hands to other AI apps.
//
// The shapes genuinely differ per client (VS Code uses "servers" + "type"; hosted clients need
// a PUBLIC url, not localhost), so one generic snippet would be wrong for most of them. Every
// JSON block is built with JSON.stringify so a Windows path (backslashes) is escaped correctly.
import { t, type MessageKey, type TFunction } from '../../../../i18n'

/** What `GET /api/mcp/connect-info` says about launching the stdio bridge on this machine. */
export interface McpLaunch {
  desktop: boolean
  command: string
  args: string[]
  /** `command` is an absolute path the server verified exists. */
  command_found: boolean
  /** Desktop only: the book folder the bridge reads the app's current port from. */
  root: string | null
  /** The checkout this instance runs from, when it runs from one. */
  source_root: string | null
  /** This instance runs in a container, so none of its paths exist on the user's computer. */
  container: boolean
}

export const FALLBACK_LAUNCH: McpLaunch = {
  desktop: false,
  command: 'onw',
  args: ['mcp'],
  command_found: false,
  root: null,
  source_root: null,
  container: false,
}

/** `remote`: the AI app's computer runs its own `onw`, pointed at this instance's address —
 *  the only form that works for Docker, where nothing in the container exists on the host. */
export type StdioVariant = 'installed' | 'source' | 'remote'

/** Each variant with the message key of its label. */
export const STDIO_VARIANTS: ReadonlyArray<readonly [StdioVariant, MessageKey]> = [
  ['installed', 'settings.mcp.variant.installed'],
  ['source', 'settings.mcp.variant.source'],
  ['remote', 'settings.mcp.variant.remote'],
]

export const defaultVariant = (launch: McpLaunch): StdioVariant =>
  launch.container ? 'remote' : 'installed'

export interface SnippetContext {
  origin: string
  token: string
  launch: McpLaunch
  variant: StdioVariant
  /** `remote` only: the generic `mcp-remote` bridge through npx, so nothing from Open Net
   *  Worth is installed on the AI app's computer. */
  npx?: boolean
}

export interface McpClientGuide {
  id: string
  labelKey: MessageKey
  transport: 'local' | 'remote'
  whereKey: MessageKey
  snippet: (ctx: SnippetContext) => string
}

export const SOURCE_CWD_PLACEHOLDER = '/absolute/path/to/open-net-worth'

const NAME = 'open-net-worth'
/** Pretty JSON with string arrays kept on one line — `"args": ["mcp"]`, as clients document it. */
const json = (value: unknown) =>
  JSON.stringify(value, null, 2).replace(
    /\[\n\s+("(?:[^"\\\n]|\\.)*"(?:,\n\s+"(?:[^"\\\n]|\\.)*")*)\n\s+\]/g,
    (_, items: string) => '[' + items.replace(/,\n\s+/g, ', ') + ']',
  )

function stdioServer(ctx: SnippetContext, type?: 'stdio'): Record<string, unknown> {
  const head = type ? { type } : {}
  if (ctx.variant === 'source' && !ctx.launch.desktop) {
    return {
      ...head,
      command: 'python3',
      args: ['-m', 'backend.mcp.stdio_bridge'],
      cwd: ctx.launch.source_root ?? SOURCE_CWD_PLACEHOLDER,
      env: { ONW_BASE_URL: ctx.origin, ONW_API_TOKEN: ctx.token },
    }
  }
  // The desktop app binds a new port on every launch, so its URL would go stale: the bridge
  // finds the live one from the book folder instead.
  const env = ctx.launch.desktop
    ? { ONW_ROOT: ctx.launch.root ?? '', ONW_API_TOKEN: ctx.token }
    : { ONW_BASE_URL: ctx.origin, ONW_API_TOKEN: ctx.token }
  // A path this server found is a path on THIS machine, never on the AI app's.
  const remote = ctx.variant === 'remote' && !ctx.launch.desktop
  if (remote && ctx.npx) return { ...head, ...npxServer(ctx) }
  const command = remote ? 'onw' : ctx.launch.command
  const args = remote ? ['mcp'] : ctx.launch.args
  return { ...head, command, args, env }
}

/** `mcp-remote` through npx. The token rides in env, referenced as `${ONW_AUTH}`, because some
 *  apps split an argument that contains a space. */
function npxServer(ctx: SnippetContext): Record<string, unknown> {
  const insecure = ctx.origin.startsWith('http://') ? ['--allow-http'] : []
  return {
    command: 'npx',
    args: [
      '-y',
      'mcp-remote',
      `${ctx.origin}/mcp`,
      ...insecure,
      '--header',
      'Authorization:${ONW_AUTH}',
    ],
    env: { ONW_AUTH: `Bearer ${ctx.token}` },
  }
}

const remoteServer = (ctx: SnippetContext) => ({
  url: `${ctx.origin}/mcp`,
  headers: { Authorization: `Bearer ${ctx.token}` },
})

/** stdio first; the remote-URL alternative only where the URL outlives a restart. */
function stdioOrRemote(ctx: SnippetContext, remoteLabel: string): string {
  const stdio = json({ mcpServers: { [NAME]: stdioServer(ctx) } })
  if (ctx.launch.desktop) return stdio
  return `// stdio (local — recommended)
${stdio}

// — or — ${remoteLabel}
${json({ mcpServers: { [NAME]: remoteServer(ctx) } })}`
}

export const MCP_CLIENTS: McpClientGuide[] = [
  {
    id: 'claude-desktop',
    labelKey: 'settings.mcp.client.claudeDesktop',
    transport: 'local',
    whereKey: 'settings.mcp.client.claudeDesktop.where',
    snippet: (ctx) => json({ mcpServers: { [NAME]: stdioServer(ctx) } }),
  },
  {
    id: 'cursor',
    labelKey: 'settings.mcp.client.cursor',
    transport: 'local',
    whereKey: 'settings.mcp.client.cursor.where',
    snippet: (ctx) => stdioOrRemote(ctx, 'remote URL (a reachable/hosted instance)'),
  },
  {
    id: 'vscode',
    labelKey: 'settings.mcp.client.vscode',
    transport: 'local',
    whereKey: 'settings.mcp.client.vscode.where',
    snippet: (ctx) => {
      const stdio = json({ servers: { [NAME]: stdioServer(ctx, 'stdio') } })
      if (ctx.launch.desktop) return stdio
      return `${json({ servers: { [NAME]: { type: 'http', ...remoteServer(ctx) } } })}

// — or — stdio (local command)
${stdio}`
    },
  },
  {
    id: 'http',
    labelKey: 'settings.mcp.client.http',
    transport: 'remote',
    whereKey: 'settings.mcp.client.http.where',
    snippet: (ctx) => json(remoteServer(ctx)),
  },
  {
    id: 'other',
    labelKey: 'settings.mcp.client.other',
    transport: 'local',
    whereKey: 'settings.mcp.client.other.where',
    snippet: (ctx) => stdioOrRemote(ctx, 'remote URL'),
  },
]

/** One plain sentence on what the stdio `command` is and when it needs a hand. */
export function launchNote(
  launch: McpLaunch,
  variant: StdioVariant,
  npx = false,
  tr: TFunction = t,
): string {
  if (launch.desktop) return tr('settings.mcp.launch.desktop')
  if (variant === 'remote' && npx && !launch.desktop) return tr('settings.mcp.launch.npx')
  if (variant === 'remote') return tr('settings.mcp.launch.remote')
  if (variant === 'source') {
    return launch.source_root
      ? tr('settings.mcp.launch.sourceKnown')
      : tr('settings.mcp.launch.sourceUnknown', { path: SOURCE_CWD_PLACEHOLDER })
  }
  if (launch.command_found) return tr('settings.mcp.launch.found')
  return tr('settings.mcp.launch.notFound')
}
