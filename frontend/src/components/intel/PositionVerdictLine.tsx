import type { PositionVerdict, VerdictAction } from '../../types/assetDetail'
import { useChatComposerOptional } from '../../state/chatComposer'
import { fPrice, getCurrencySymbol } from '../../utils/format'
import { useT, type MessageKey, type TFunction } from '../../i18n'

// The take's verdict, under its reasoning: the one call and why, then each thing the user could
// act on as a suggestion that drops a ready-to-send request into Lucius's composer (the dock on
// desktop, the Lucius tab on a phone) with the stock attached as a mention — the mention binds the
// chat to the stock and carries the take and its call, so the request can stay short. Every
// button is an action Lucius itself proposed, with its own prices; usually there are none.

const ACTION_LABEL: Record<PositionVerdict['action'], MessageKey> = {
  hold: 'intel.position.verdict.hold',
  add: 'intel.position.verdict.add',
  trim: 'intel.position.verdict.trim',
  sell: 'intel.position.verdict.sell',
  buy: 'intel.position.verdict.buy',
  wait: 'intel.position.verdict.wait',
}

interface Suggestion {
  label: string
  prompt: string
}

const units = (q: number) => q.toLocaleString(undefined, { maximumFractionDigits: 8 })

/** One button per action Lucius proposed — its label, and the request it puts in the chat. */
function suggestionFor(a: VerdictAction, money: (v: number) => string, t: TFunction): Suggestion {
  if (a.type === 'order') {
    const sell = a.side === 'sell'
    const qty = units(a.quantity)
    if (a.limit) {
      const price = money(a.limit)
      return {
        label: t(sell ? 'intel.position.verdict.sellAt' : 'intel.position.verdict.buyAt', {
          qty,
          price,
        }),
        prompt: t(
          sell ? 'intel.position.verdict.sellLimitPrompt' : 'intel.position.verdict.buyLimitPrompt',
          { qty, price },
        ),
      }
    }
    return {
      label: t(sell ? 'intel.position.verdict.sellMarket' : 'intel.position.verdict.buyMarket', {
        qty,
      }),
      prompt: t(
        sell ? 'intel.position.verdict.sellMarketPrompt' : 'intel.position.verdict.buyMarketPrompt',
        { qty },
      ),
    }
  }
  const below = a.when === 'below'
  const price = money(a.price)
  return {
    label: t(below ? 'intel.position.verdict.alertBelow' : 'intel.position.verdict.alertAbove', {
      price,
    }),
    prompt: t(
      below ? 'intel.position.verdict.alertBelowPrompt' : 'intel.position.verdict.alertAbovePrompt',
      { price },
    ),
  }
}

export function PositionVerdictLine({
  verdict,
  priceMaxFrac,
  instrumentId,
  name,
  ticker,
}: {
  verdict: PositionVerdict
  priceMaxFrac?: number
  instrumentId: string
  name: string
  ticker?: string | null
}) {
  const composer = useChatComposerOptional()
  const t = useT()
  const sym = verdict.currency ? getCurrencySymbol(verdict.currency) : ''
  const money = (v: number) => `${sym}${fPrice(v, priceMaxFrac)}`
  const suggestions = composer ? verdict.actions.map((a) => suggestionFor(a, money, t)) : []
  const send = (prompt: string) => {
    composer?.addMention(
      { type: 'instrument', ref: instrumentId, label: ticker || name },
      { open: false },
    )
    composer?.setPendingText(prompt, { keepChips: true })
    window.dispatchEvent(new Event('lx-dock-open'))
  }
  return (
    <div className="asd-verdict">
      <p className="asd-verdict-why">
        <span className={`asd-verdict-action asd-verdict-action--${verdict.action}`}>
          {t(ACTION_LABEL[verdict.action])}
        </span>
        {verdict.why}
      </p>
      {suggestions.length > 0 && (
        <div className="asd-verdict-suggestions">
          {suggestions.map((c) => (
            <button
              key={c.label}
              type="button"
              className="asd-verdict-chip"
              onClick={() => send(c.prompt)}
            >
              {c.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
