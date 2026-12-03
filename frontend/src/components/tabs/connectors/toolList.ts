// Which tool list the Browse & add preview shows, and how it labels it. Three sources, best
// first: the tools the connected server ACTUALLY advertised; the full list we recorded from
// the vendor's own source or docs (`recordedTools.ts`); and, for an MCP server with neither,
// the catalog's hand-picked sample — labelled "Example tools", because a bare "Tools 3" read
// as the whole set for a server with 37 (owner, 2026-10-31).

import { t as moduleT, type TFunction } from '../../../i18n'
import type { DirectoryRow } from './catalog'
import { RECORDED_TOOLS } from './recordedTools'

export interface ToolList {
  label: string
  names: string[]
  note?: string
}

/** Called at render: pass the component's `useT()` as `t` so a language change re-renders it. */
export function resolveToolList(
  d: DirectoryRow,
  liveTools?: string[],
  t: TFunction = moduleT,
): ToolList {
  if (d.installed && liveTools && liveTools.length > 0) {
    return {
      label: t('connectors.toolList.tools'),
      names: liveTools,
      note: t('connectors.toolList.fromConnection'),
    }
  }
  const recorded = d.mcp ? RECORDED_TOOLS[d.id] : undefined
  if (recorded && recorded.tools.length > 0) {
    if (recorded.complete === false) {
      return {
        label: t('connectors.toolList.exampleTools'),
        names: recorded.tools,
        note: t('connectors.toolList.fromVendorDocs'),
      }
    }
    const at = recorded.version ? `v${recorded.version}` : recorded.asOf
    return {
      label: t('connectors.toolList.tools'),
      names: recorded.tools,
      note: t('connectors.toolList.asOf', { at }),
    }
  }
  // A native connector's catalog list IS its whole toolset (we wrote the tools); only a
  // third-party server's list is a sample.
  return {
    label: d.mcp ? t('connectors.toolList.exampleTools') : t('connectors.toolList.tools'),
    names: d.tools,
  }
}
