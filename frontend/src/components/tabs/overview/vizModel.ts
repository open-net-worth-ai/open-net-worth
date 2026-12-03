// Overview v2 — the viz (chart-type) model: a widget's data SHAPE, not its
// identity, decides which chart-type representations are valid (Grafana-
// style). Ported from the handoff's `app.jsx` VIZ_BY_SHAPE/vizOf. The choice is
// stored per-instance at `config.viz` and read the same way by every widget of
// that shape — the reason a Lucius-built widget just declares a shape and
// inherits the same control, with no per-widget wiring.

import { t } from '../../../i18n'
import type { VizOption, WidgetDefinition, WidgetInstance, WidgetShape } from './types'

// `label` reads in the interface language each time it is read (never frozen at module load).
const viz = (id: string, labelKey: string): VizOption => ({
  id,
  get label() {
    return t(labelKey)
  },
})

export const VIZ_BY_SHAPE: Record<WidgetShape, VizOption[]> = {
  breakdown: [
    viz('list', 'dashboard.viz.list'),
    viz('bar', 'dashboard.viz.bar'),
    viz('pie', 'dashboard.viz.pie'),
  ],
  'nw-headline': [
    viz('full', 'dashboard.viz.chartNumbers'),
    viz('chart', 'dashboard.viz.chart'),
    viz('numbers', 'dashboard.viz.numbers'),
  ],
  'nw-chart': [viz('trend', 'dashboard.viz.trend'), viz('comp', 'dashboard.viz.composition')],
  lux: [
    viz('bar', 'dashboard.viz.bar'),
    viz('pie', 'dashboard.viz.pie'),
    viz('line', 'dashboard.viz.line'),
    viz('treemap', 'dashboard.viz.treemap'),
    viz('list', 'dashboard.viz.list'),
  ],
}

export function vizOptionsFor(def?: WidgetDefinition): VizOption[] | null {
  return (def?.shape && VIZ_BY_SHAPE[def.shape]) || null
}

export function vizOf(
  instance: WidgetInstance | undefined,
  def: WidgetDefinition | undefined,
): string | null {
  const configured = instance?.config?.viz
  if (typeof configured === 'string') return configured
  const opts = vizOptionsFor(def)
  return opts?.[0]?.id ?? null
}
