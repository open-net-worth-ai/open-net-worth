import { useState } from 'react'
import { useTheme } from '../../theme'

interface Props {
  instrumentId?: string | null
  symbol: string
  assetClass: string
  /** A fund (ETF, ETC…): the logo set covers companies and coins only. */
  isFund?: boolean
}

const HAS_LOGOS = new Set(['equity', 'crypto'])

// The iPhone's `TickerBadgeRule` uses the same letters and colours: change both together.
const HUES = [
  '#2f6ca8',
  '#1f7a64',
  '#a85a1c',
  '#ad3d3d',
  '#2f7389',
  '#66712c',
  '#87603f',
  '#56626f',
] as const

/** The ticker without its exchange, whole up to four characters: "VOO", "EUNL" for EUNL.DE. */
export function badgeLetters(symbol: string): string {
  const core = symbol.split(/[.:\-/ ]/).find(Boolean) ?? ''
  return core.slice(0, core.length <= 4 ? 4 : 3).toUpperCase()
}

/** Fixed by the ticker, so a holding keeps its colour. */
export function badgeHue(symbol: string): string {
  let hash = 0
  for (const char of symbol) hash = (hash * 31 + char.codePointAt(0)!) & 0xffff
  return HUES[hash % HUES.length] ?? HUES[0]
}

/** An instrument's logo, or its ticker on a colour of its own when it has none. */
export function TickerLogo({ instrumentId, symbol, assetClass, isFund = false }: Props) {
  const theme = useTheme().resolved === 'dark' ? 'dark' : 'light'
  const src =
    instrumentId && !isFund && HAS_LOGOS.has(assetClass)
      ? `/api/instruments/${encodeURIComponent(instrumentId)}/logo?theme=${theme}`
      : null
  // Keyed by src, not a bare flag: a reused row that shows another instrument starts over.
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null)
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  const loaded = src !== null && loadedSrc === src
  const letters = badgeLetters(symbol)

  return (
    <span
      className={`ticker-logo${loaded ? ' is-loaded' : ''}`}
      data-letters={letters.length}
      style={{ background: badgeHue(symbol) }}
      aria-hidden="true"
    >
      {!loaded && letters}
      {src && failedSrc !== src && (
        <img
          src={src}
          alt=""
          decoding="async"
          onLoad={() => setLoadedSrc(src)}
          onError={() => setFailedSrc(src)}
        />
      )}
    </span>
  )
}
