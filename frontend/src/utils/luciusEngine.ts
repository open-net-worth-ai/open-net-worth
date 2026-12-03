// luciusEngine.ts — pure-TS port of the Lucius suggestion engine from portfolio-lucius.jsx.
// All global window.INV reads are replaced with explicit typed parameters (LuciusContext).
// Nothing here touches React, the DOM, or the network.
// Copy is translated with the module-level `t()` at CALL time (never at load), so a
// suggestion is phrased in the language active when it is drafted.
import { t, type MessageKey } from '../i18n'

export type AlertOp = 'above' | 'below'

export interface LuciusAsset {
  symbol: string
  name?: string
  ccy: string
  price: number
  cls?: string
  alerts?: { op: AlertOp; value: number; note?: string }[]
}

export interface LuciusHolding {
  symbol: string
  cls: string
  qty?: number
  weight: number
  plPct: number | null
}

export interface LuciusContext {
  holdingsBySymbol: Record<string, LuciusHolding> // owned positions keyed by uppercased symbol
  targets: Record<string, number> // asset_class -> target weight %
  classLabels: Record<string, string> // asset_class -> display label
}

// Default target asset allocation (% of book per class) the suggestion engine reasons against to
// decide trim-vs-accumulate. Hardcoded reference model — NOT yet sourced from the user's profile.
export const DEFAULT_TARGETS: Record<string, number> = {
  equity: 60,
  crypto: 5,
  commodity: 8,
  bond: 24,
  cash: 3,
}

// asset_class key -> human label, used only to phrase suggestion copy ("equities" vs "equity").
export const CLASS_LABELS: Record<string, string> = {
  equity: 'Equities',
  crypto: 'Crypto',
  commodity: 'Commodities',
  bond: 'Bonds',
  cash: 'Cash',
  property: 'Property',
  receivable: 'Receivables',
}

export interface AlertSuggestion {
  op: AlertOp
  value: number
  why: string
  note: string
  /** The alert's own short name when it is taken — e.g. "Take-profit zone". */
  name?: string
}

export interface LuciusReviewItem {
  _id?: string
  id?: string
  kind: 'ticker' | 'topic'
  symbol?: string
  label?: string
  note?: string
  muted?: boolean
  // Only the count is read during review, so the element shape is intentionally loose
  // (callers pass watchlist price_alerts whose op vocabulary differs from AlertOp).
  alerts?: unknown[]
}

export interface LuciusFinding {
  key: string
  itemId?: string
  kind?: 'asset' | 'topic'
  sev: 'gap' | 'risk' | 'info'
  title: string
  text: string
  cta?: string
  noCta?: boolean
}

export interface LuciusReviewResult {
  headline: string
  findings: LuciusFinding[]
}

// Lower-case class words used inside suggestion copy ("over your 60% equities target").
const CLASS_WORD_KEYS: Record<string, MessageKey> = {
  equity: 'misc.lucius.classWord.equity',
  crypto: 'misc.lucius.classWord.crypto',
  commodity: 'misc.lucius.classWord.commodity',
  bond: 'misc.lucius.classWord.bond',
  cash: 'misc.lucius.classWord.cash',
  property: 'misc.lucius.classWord.property',
  receivable: 'misc.lucius.classWord.receivable',
}

// Currency symbol map
const LX_CCY: Record<string, string> = { USD: '$', SGD: 'S$', EUR: '€', GBP: '£' }
const lccy = (c: string): string => LX_CCY[c] ?? ''

// Per-class price bands — how far a "meaningful move" is, by volatility
export const LX_BAND: Record<string, number> = {
  equity: 0.12,
  crypto: 0.2,
  commodity: 0.08,
  bond: 0.05,
}

// Round to a "nice" number appropriate for the magnitude
export function lxRound(v: number): number {
  if (v >= 10000) return Math.round(v / 500) * 500
  if (v >= 1000) return Math.round(v / 100) * 100
  if (v >= 100) return Math.round(v / 5) * 5
  if (v >= 10) return Math.round(v * 2) / 2
  return Math.round(v * 100) / 100
}

// Format a number for display — thousands separator above 1000
export function lxFmt(v: number): string {
  return v >= 1000 ? v.toLocaleString('en-US') : String(v)
}

// Percent distance between value and price (absolute), rounded to integer
export function lxDist(value: number, price: number): number {
  return Math.round((Math.abs(value - price) / price) * 100)
}

// ---- suggestion engine ----

export function luciusSuggestAlerts(asset: LuciusAsset, ctx: LuciusContext): AlertSuggestion[] {
  // No live price yet → every level/distance math divides by zero (NaN% in the UI).
  if (!asset.price || asset.price <= 0) return []
  const H = ctx.holdingsBySymbol[asset.symbol.toUpperCase()] ?? null
  const cls = H ? H.cls : (asset.cls ?? 'equity')
  const band = LX_BAND[cls] ?? 0.12
  const price = asset.price
  const ccy = lccy(asset.ccy)
  const existing = (asset.alerts ?? []).map((a) => Number(a.value))
  const tooClose = (v: number) => existing.some((e) => Math.abs(e - v) / price < 0.025)
  const out: AlertSuggestion[] = []

  if (H !== null) {
    const target = ctx.targets[cls] ?? 0
    const cost = H.plPct != null ? price / (1 + H.plPct / 100) : price
    const over = H.weight - target

    // upside suggestion
    const up = lxRound(price * (1 + band))
    if (over > 1.5) {
      const trimShares = H.qty != null ? Math.max(1, Math.round(H.qty * (over / H.weight))) : null
      const classKey = CLASS_WORD_KEYS[cls]
      const clsLabel = classKey ? t(classKey) : (ctx.classLabels[cls]?.toLowerCase() ?? cls)
      const qty =
        trimShares == null
          ? ''
          : t(cls === 'crypto' ? 'misc.lucius.trim.qtyUnits' : 'misc.lucius.trim.qtyShares', {
              count: trimShares,
            })
      out.push({
        name: t('misc.lucius.trim.name'),
        op: 'above',
        value: up,
        why: t('misc.lucius.trim.why', {
          weight: H.weight.toFixed(1),
          symbol: asset.symbol,
          target,
          cls: clsLabel,
        }),
        note: t('misc.lucius.trim.note', {
          dist: lxDist(up, price),
          level: `${ccy}${lxFmt(up)}`,
          target,
          qty,
        }),
      })
    } else {
      out.push({
        name: t('misc.lucius.takeProfit.name'),
        op: 'above',
        value: up,
        why: t('misc.lucius.takeProfit.why', {
          level: `${ccy}${lxFmt(up)}`,
          dist: lxDist(up, price),
        }),
        note: t('misc.lucius.takeProfit.note', { symbol: asset.symbol }),
      })
    }

    // downside suggestion
    if (H.plPct != null && H.plPct > 25) {
      const dn = lxRound(price * (1 - band))
      out.push({
        name: t('misc.lucius.protect.name'),
        op: 'below',
        value: dn,
        why: t('misc.lucius.protect.why', {
          pct: H.plPct.toFixed(0),
          symbol: asset.symbol,
          dist: lxDist(dn, price),
        }),
        note: t('misc.lucius.protect.note', { level: `${ccy}${lxFmt(dn)}` }),
      })
    } else if (H.plPct != null && H.plPct < -3) {
      const dn = lxRound(cost * 0.9)
      out.push({
        name: t('misc.lucius.decision.name'),
        op: 'below',
        value: dn,
        why: t('misc.lucius.decision.why', {
          symbol: asset.symbol,
          pct: Math.abs(H.plPct).toFixed(0),
          level: `${ccy}${lxFmt(dn)}`,
        }),
        note: t('misc.lucius.decision.note', { level: `${ccy}${lxFmt(dn)}` }),
      })
    } else {
      const dn = lxRound(price * (1 - band))
      out.push({
        name: t('misc.lucius.warning.name'),
        op: 'below',
        value: dn,
        why: t('misc.lucius.warning.why', {
          level: `${ccy}${lxFmt(dn)}`,
          dist: lxDist(dn, price),
        }),
        note: t('misc.lucius.warning.note', {
          symbol: asset.symbol,
          level: `${ccy}${lxFmt(dn)}`,
        }),
      })
    }

    // crypto stretch level
    if (cls === 'crypto') {
      const target = ctx.targets[cls] ?? 0
      const stretch = lxRound(price * (1 + band * 2))
      out.push({
        name: t('misc.lucius.stretch.name'),
        op: 'above',
        value: stretch,
        why: t('misc.lucius.stretch.why', { dist: lxDist(stretch, price) }),
        note: t('misc.lucius.stretch.note', {
          symbol: asset.symbol,
          level: `${ccy}${lxFmt(stretch)}`,
          target,
        }),
      })
    }
  } else {
    // not owned — entry levels
    const dn = lxRound(price * (1 - band))
    out.push({
      name: t('misc.lucius.entry.name'),
      op: 'below',
      value: dn,
      why: t('misc.lucius.entry.why', {
        symbol: asset.symbol,
        level: `${ccy}${lxFmt(dn)}`,
        dist: lxDist(dn, price),
      }),
      note: t('misc.lucius.entry.note', { level: `${ccy}${lxFmt(dn)}` }),
    })
    const up = lxRound(price * (1 + band * 0.7))
    out.push({
      name: t('misc.lucius.momentum.name'),
      op: 'above',
      value: up,
      why: t('misc.lucius.momentum.why', { level: `${ccy}${lxFmt(up)}` }),
      note: t('misc.lucius.momentum.note'),
    })
  }

  return out.filter((s) => !tooClose(s.value))
}

// ---- alert instruction drafter ----

export function luciusDraftAlertInstruction(
  asset: LuciusAsset,
  row: { op: AlertOp; value?: number | string },
  owned: boolean,
): string {
  const ccy = lccy(asset.ccy)
  const val =
    row.value != null ? `${ccy}${lxFmt(Number(row.value))}` : t('misc.lucius.draft.thisLevel')
  const vars = { symbol: asset.symbol, level: val }
  if (row.op === 'above') {
    return owned
      ? t('misc.lucius.draft.aboveOwned', vars)
      : t('misc.lucius.draft.aboveNotOwned', vars)
  }
  return owned
    ? t('misc.lucius.draft.belowOwned', vars)
    : t('misc.lucius.draft.belowNotOwned', vars)
}

// ---- topic instruction drafter ----

export function luciusDraftTopicInstruction(label: string): string {
  const l = (label ?? '').toLowerCase()
  let mid: MessageKey = 'misc.lucius.topic.general'
  if (/rate|fed|inflation|cpi|yield|fomc/.test(l)) mid = 'misc.lucius.topic.rates'
  else if (/oil|energy|opec|gas|crude/.test(l)) mid = 'misc.lucius.topic.energy'
  else if (/ai|chip|semi|nvidia|gpu|datacenter|data center/.test(l)) mid = 'misc.lucius.topic.ai'
  else if (/crypto|bitcoin|\bbtc\b|\beth\b|etf flow|stablecoin/.test(l))
    mid = 'misc.lucius.topic.crypto'
  else if (/war|conflict|geopolit|sanction|tension|hormuz|tariff/.test(l))
    mid = 'misc.lucius.topic.geopolitics'
  return t('misc.lucius.topic.template', { label, mid: t(mid) })
}

// ---- list reviewer ----

export function luciusReviewList(
  list: { name: string; muted?: boolean; items: LuciusReviewItem[] },
  ctx: LuciusContext,
): LuciusReviewResult {
  const findings: LuciusFinding[] = []
  const assets = list.items.filter((i) => i.kind === 'ticker')
  const topics = list.items.filter((i) => i.kind === 'topic')

  if (list.muted) {
    findings.push({
      key: 'muted',
      sev: 'info',
      title: t('misc.lucius.review.mutedTitle'),
      text: t('misc.lucius.review.mutedText'),
      noCta: true,
    })
  }

  for (const a of assets) {
    if (a.muted) continue
    const itemId = a._id ?? a.id
    const sym = (a.symbol ?? '').toUpperCase()
    const H = ctx.holdingsBySymbol[sym] ?? null
    if (!(a.alerts ?? []).length) {
      findings.push({
        key: itemId ?? sym,
        itemId,
        kind: 'asset',
        sev: 'gap',
        title: t('misc.lucius.review.noAlertsTitle', { symbol: a.symbol ?? '' }),
        text: H ? t('misc.lucius.review.noAlertsHeld') : t('misc.lucius.review.noAlertsNotHeld'),
        cta: t('misc.lucius.review.suggestAlerts'),
      })
    } else if (H != null) {
      const target = ctx.targets[H.cls] ?? 0
      if (H.weight > target + 3) {
        findings.push({
          key: (itemId ?? sym) + ':ow',
          itemId,
          kind: 'asset',
          sev: 'risk',
          title: t('misc.lucius.review.overweightTitle', { symbol: a.symbol ?? '' }),
          text: t('misc.lucius.review.overweightText', { weight: H.weight.toFixed(1), target }),
          cta: t('misc.lucius.review.addAlert'),
        })
      }
    }
  }

  for (const topic of topics) {
    const itemId = topic._id ?? topic.id
    if ((topic.note ?? '').trim().length < 40) {
      findings.push({
        key: itemId ?? topic.label ?? 'topic',
        itemId,
        kind: 'topic',
        sev: 'gap',
        title: t('misc.lucius.review.topicTitle', { label: topic.label ?? '' }),
        text: t('misc.lucius.review.topicText'),
        cta: t('misc.lucius.review.draftInstructions'),
      })
    }
  }

  const actionable = findings.filter((f) => !f.noCta).length
  const headline =
    actionable === 0
      ? t('misc.lucius.review.headlineGood', { name: list.name })
      : t('misc.lucius.review.headlineTodo', { count: actionable, name: list.name })

  return { headline, findings }
}
