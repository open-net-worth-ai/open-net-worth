---
title: Account order is one record per book, applied by the server
status: Accepted
date: 2026-12-19
deciders: Claude agent + repo owner
---

# Account order is one record per book, applied by the server

## Context

A user asked to sort accounts their own way. The list is read by the web, the mobile web and the
iPhone app, and each would otherwise need its own copy of the order. Types (cash, investments,
cards…) already have a fixed order that the totals and the rest of the product follow.

## Decision

1. **One record per book.** `account_arrangements` (PK `book_id`, JSON payload) holds `sort`
   (`order`, `name` or `balance`), `group_by_institution` and `order`, a list of account ids. It is
   a portable config store, like `dashboard_layouts`.
2. **The server applies it.** `GET /api/accounts` returns accounts already arranged, so a client
   that knows nothing about arrangements still shows the owner's order. The default record leaves
   the list exactly as it was.
3. **Order is only within a type.** The stored list is flat; clients group by type, so an account
   whose type changes takes a sensible place with no repair step.
4. **The custom order survives other sorts.** `sort` and `order` are separate fields. A partial
   `order` is merged: ids the client did not send (archived accounts) keep their place, and
   unknown ids are dropped. Accounts missing from `order` follow the ones in it.
5. **The web re-sorts by balance with the value it shows.** An investment account can display its
   holdings' value, which the ledger balance does not carry.

## Consequences

- Two devices reordering at once: the last save wins.
- The iPhone app sorted by balance uses the server's ledger balance, which is also what it shows.
- Order is presentation only. No total, report or tool reads it.

## Alternatives considered

- **A `position` column on accounts.** Rejected: every move rewrites many ledger rows and their
  history for something that is not a fact about the account.
- **Per-device storage.** Rejected: the owner wants one order everywhere.
- **Free order across types.** Rejected for now: it breaks the type totals.
