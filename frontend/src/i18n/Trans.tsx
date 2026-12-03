import { Fragment, isValidElement, type ReactNode } from 'react'
import { useT, type MessageKey } from '.'

export type RichValue = string | number | ReactNode | ((chunks: ReactNode) => ReactNode)

const TOKEN = /<(\w+)>([\s\S]*?)<\/\1>|\{(\w+)\}/g

/** Fill a message whose parts are elements, not just text:
 *    "Read <link>the guide</link> before {action}."
 *  `<name>…</name>` calls `values.name(inner)` (a link, bold, a tooltip trigger) so the inner
 *  words stay translatable; `{name}` inserts `values.name` (a node, string or number).
 *  Plain and plural placeholders are filled first by `t`, so `{count, plural, …}` works too. */
function renderRich(message: string, values: Record<string, RichValue>): ReactNode[] {
  const out: ReactNode[] = []
  let last = 0
  let i = 0
  for (let m = TOKEN.exec(message); m; m = TOKEN.exec(message)) {
    if (m.index > last) out.push(message.slice(last, m.index))
    const [whole, tag, inner, name] = m
    const v = values[(tag ?? name) as string]
    let node: ReactNode = whole
    if (tag !== undefined && typeof v === 'function') node = v(inner)
    else if (name !== undefined && v !== undefined && typeof v !== 'function') node = v as ReactNode
    out.push(isValidElement(node) ? <Fragment key={i++}>{node}</Fragment> : node)
    last = m.index + whole.length
  }
  TOKEN.lastIndex = 0
  if (last < message.length) out.push(message.slice(last))
  return out
}

/** `<Trans k="area.screen.message" values={{ link: (c) => <a href="/docs">{c}</a>, count: 3 }} />` */
export function Trans({ k, values = {} }: { k: MessageKey; values?: Record<string, RichValue> }) {
  const t = useT()
  const plain: Record<string, string | number> = {}
  for (const [name, v] of Object.entries(values)) {
    if (typeof v === 'string' || typeof v === 'number') plain[name] = v
  }
  return <>{renderRich(t(k, plain), values)}</>
}
