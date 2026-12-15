---
title: Money added or taken out is never a return, and a still holding is still part of the book
status: Accepted
date: 2026-12-15
deciders: Claude agent (bug fixes under the owner's "fix all issues" instruction)
---

# Money added or taken out is never a return, and a still holding is still part of the book

## Context

Three headline figures were wrong in the same way: something entered or left a sum on one side only.

- **Returns.** A history starts at the oldest DATED lot, while undated (opening) lots are pinned to
  `inception_date`, the first ledger day. When the dated lot is older, the undated holdings appear in
  the value series mid-window. `returns.tagged_cash_flows` dropped them for having no date, so their
  whole value read as one day's gain.
- **Risk.** `risk_metrics` took `daily_return` from the total-value feed, which is the plain change in
  value. Every purchase was a gain and every sale a drop, in volatility, beta and worst dip alike
  (Sharpe through its volatility). "All" also counted the empty days before the first purchase as calm.
- **Today.** `today_move` left holdings with a zero move out of the prior value, so on a weekend the
  coins' percentage stood in for the whole book's.

## Decision

1. An undated lot is a flow on `inception_date` at its market value, with the series' own fallback
   (manual mark, else cost), whenever that day is inside the window. A flow is worth exactly what it
   adds to the series.
2. Risk figures come from the value series through `daily_returns` with the SAME flows the TWR uses.
   Income is money the book paid out: a positive flow. The path for the worst dip is those daily
   returns chained. Days before anything was held are left out. This amends ADR 0023, which consumed
   the feed's `daily_return`; the feed itself is unchanged and still serves the sparkline.
3. Every holding that carries a day change counts in today's prior value, a zero one included.

## Consequences

Returns, volatility, beta, Sharpe and worst dip change for any book with undated holdings, or with
purchases or sales in the window. A move between two of the user's accounts still has to be booked on
the same day on both sides: until it is, the shares are counted twice or not at all, and that shows as
a gain or a loss.
