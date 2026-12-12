---
title: A position with no price is valued at cost and listed, never counted as zero
status: Accepted
date: 2026-12-12
deciders: repo owner + Claude
---

# A position with no price is valued at cost and listed, never counted as zero

## Context

Issue #267. `positions._resolve_price` ends at `0.0` when an instrument has no live quote, manual
mark or last-known price, and `ledger.row_base_value` multiplied through it, so a fresh buy of an
instrument nothing can quote was worth 0 in `/api/net-worth` — net worth fell by the cost of a buy
funded from the book's own cash, with nothing saying a holding was left out. `/api/returns` (#235) already values such a holding at cost and reports it in
`data_quality.fallback_priced`, so two screens counted the same money differently.

## Decision

- `ledger.unpriced_fallback(row, base, rates)` is the ONE rule for a held row with no price: its
  cost (`cost_basis` is per unit, in the row's cost `currency`) → source `"cost"`; no cost → 0,
  source `"none"`.
- `row_base_value` applies it when no explicit `price` is passed and the row's price is ≤ 0, so
  net worth, the X-ray, concentration, rebalance and the rest agree with returns. An explicit
  as-of `price` (history reconstruction) is untouched.
- `net_worth().breakdown.unpriced_positions` lists every held market row with no price —
  `{instrument_id, symbol, name, source, value_base}` — so a screen can say "1 holding has no
  price". Empty when every holding is priced.

## Consequences

An unquotable holding now counts at what was paid rather than 0: a deliberate, flagged estimate.
It is not a mark — day P&L and unrealised P&L still need a real price, and `portfolio_rows` keeps
showing no P&L for it.
