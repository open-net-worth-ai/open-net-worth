---
title: Net worth history knows what it tracked, and a tracking start is not a gain
status: Proposed
date: 2026-11-29
deciders: repo owner + Claude
---

# Net worth history knows what it tracked, and a tracking start is not a gain

## Context

`ledger.net_worth_history()` sums, at each month-end, everything the book knows on that
day. It does not know **when the book started knowing** each thing, so anything that becomes
known partway through the series reads as money that arrived.

The book holds two kinds of fact, and treats them differently on purpose:

| | Cash in an account | A holding (lot) |
|---|---|---|
| Stored as | Changes: a Starting Balance plus transactions | A position: quantity and cost on a purchase date |
| Value on a past day | Starting Balance + later transactions; **unknown** before the start | Quantity x that day's price; **knowable** without the account |
| Rule today | Counts from the account's tracking start; earlier rows are "already in the opening" (`services/tracking_start.py`, `ledger.account_balance`) | Counts from `acquired_at` (`portfolio_history.holdings_series`); the account's start is never consulted |

`align_account_start` may move a cash/card account's start earlier; it refuses investment
accounts, whose opening summarizes holdings (the "IBKR -$44K" lesson in `tracking_start.py`).

Three ways the same defect shows up, all from the missing "when did tracking start":

1. **An account added later.** Its Starting Balance steps the line up on its start date. On
   `main` today. `networth_stats._range_stats` calls the change in `accounts` "saved", so a
   new bank account counts as money saved.
2. **Holdings known before any account.** Issue #231's fix briefly started the series at the
   oldest dated lot. On a demo-book reproduction (2026-11-28) that charted about 2,100 for six
   months (one old holding), then 1.58M the month the accounts started. Reverted: the series
   starts at the first transaction again, as before #231.
3. **Holdings arriving without a buy transaction** (an import, a holding added with a date and
   no funding account). They count from `acquired_at` even before their own account's start
   (on `main`, the demo's imported ACMEI holding counted from 2024-06 though its account was
   created 2026-11-28), and when they arrive inside a range `_range_stats` reports their
   whole value as **market** gain.

Hiding the early months (case 2) removes one instance; the cause stays.

## Proposal

Each history point carries what was tracked and how much arrived only because tracking began.

1. **`tracked_since` per source.** An account's tracking start (its Starting Balance date); a
   holding's purchase date; an owned asset's first valuation. A point knows which sources were
   tracked on its date.
2. **`tracking_inflow_base` per point**: the value of everything whose tracking began in
   `(previous point, this point]`. An account's Starting Balance, and a lot with no ledger
   transaction, at its value on that point. A lot WITH a buy transaction is not one: the cash
   leg already moved inside the book.
3. **Range figures exclude it.** `_range_stats` reports `delta`, `saved`, `market` and a new
   `newly_tracked`, with `saved + market + newly_tracked == delta`; `pct` is over what was
   already tracked. The Dashboard says "+4% (+120,000 from accounts you started tracking)".
   The same idea as Performance: TWR already neutralizes deposits.
4. **Coverage is visible.** A point before every current source is tracked carries
   `coverage: partial` and the untracked sources. The chart can start at the oldest dated fact
   again and shade the partial period ("Before Jun 2024: only ACME Broker holdings").
5. **Lucius** reads the same fields in `get_net_worth_history` instead of quoting a jump as growth.

## Open questions

- **Where a holding's tracking starts.** At `acquired_at` (knowable, so not a tracking event
  at all), or at its account's start? `acquired_at` keeps holdings honest; then case 3 is only
  a tracking inflow for lots without a buy transaction.
- **Default range start.** Full history with a shaded partial period, or the first fully
  tracked point?
- **Removed accounts.** An archived account stops being tracked: a tracking outflow?
- **Cost.** One extra pass over openings and txn-less lots per series; `net_worth_history` is
  the single-flight leader `/api/net-worth/stats` queues behind (see its docstring), so measure.

## Alternatives

- **Start the series at the first transaction** (current, after #231). Hides case 2 only.
- **Start each holding at its account's start.** Consistent with cash, but misdates real
  purchases, and investment accounts can't be aligned earlier.
- **Ask the user to align account starts.** Works for cash and cards only, and only if they
  notice.

## Scope

Not part of #231. Its own PR, behind a flag per `docs/FEATURE_FLAGS.md`. Touches
`ledger.net_worth_history`, `networth_stats`, the net worth chart, `get_net_worth_history`
and `docs/product/features/dashboard.md`.
