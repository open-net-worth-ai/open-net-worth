// The year as a ring: twelve spokes, January at the top, each as long as that month's change
// in net worth next to the biggest one. A month that rose is filled, a month that fell is an
// outline pointing the same way, so the two read apart without colour. It carries shapes and
// no figures, which is what makes it safe on a shared picture.
import type { YearWrap } from './types'

const CENTRE = 100
const INNER = 50
const STUB = 5
const REACH = 40
const WIDTH = 15
const MARK = [90, 40, 65, 30]

// Ink, like the rest of the app. Attributes and `currentColor`, not CSS rules: `html-to-image`
// drops stylesheet rules from the inside of an SVG, so a saved picture lost its ring.
const PAINT = {
  up: { fill: 'currentColor' },
  down: { fill: 'none', stroke: 'currentColor', strokeWidth: 2 },
  none: { fill: 'currentColor', fillOpacity: 0.16 },
}

export function YearRing({
  year,
  months,
  className,
  decorative = false,
}: {
  year: number
  months: YearWrap['months']
  className?: string
  /** Every spoke drawn, no month behind them: the ring as a mark. */
  decorative?: boolean
}) {
  const byMonth = new Map((months?.bars ?? []).map((b) => [b.ym, b]))
  return (
    <svg className={`yw-ring ${className ?? ''}`} viewBox="0 0 200 200" aria-hidden="true">
      {Array.from({ length: 12 }, (_, i) => {
        const month = byMonth.get(`${year}-${String(i + 1).padStart(2, '0')}`)
        const bar = decorative ? (MARK[i % 4] ?? 0) : (month?.bar ?? 0)
        const length = STUB + (bar / 100) * REACH
        const state = decorative ? 'up' : !month ? 'none' : month.delta < 0 ? 'down' : 'up'
        return (
          <rect
            key={i}
            {...PAINT[state]}
            x={CENTRE - WIDTH / 2}
            y={CENTRE - INNER - length}
            width={WIDTH}
            height={length}
            rx={2.5}
            transform={`rotate(${i * 30} ${CENTRE} ${CENTRE})`}
          />
        )
      })}
    </svg>
  )
}
