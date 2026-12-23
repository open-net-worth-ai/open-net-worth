// Which cards the story has and what its picture may carry — decided from the server's answer.
import type { YearWrap } from './types'

export type WrapCardId =
  | 'open'
  | 'netWorth'
  | 'why'
  | 'months'
  | 'spending'
  | 'investments'
  | 'facts'
  | 'next'
  | 'share'

/** A card with nothing to say is left out, so the story is only as long as the book can back. */
export function wrapCards(w: YearWrap): WrapCardId[] {
  const cards: [WrapCardId, unknown][] = [
    ['open', true],
    ['netWorth', w.net_worth],
    ['why', w.net_worth],
    ['months', w.months],
    ['spending', w.spending],
    ['investments', w.investments],
    ['facts', w.facts.length],
    ['next', w.suggestions.length],
    ['share', w.net_worth],
  ]
  return cards.filter(([, has]) => has).map(([id]) => id)
}

export interface ShareChoices {
  amounts: boolean
  names: boolean
}

/** The fact the picture carries: the one that names a payee only when the owner asked for it. */
export function shareFact(w: YearWrap, names: boolean) {
  return (names ? w.facts.find((f) => f.private) : undefined) ?? w.share_fact
}
