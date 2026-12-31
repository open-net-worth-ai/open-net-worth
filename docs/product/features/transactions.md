---
title: Transactions and the ledger
description: Add, edit, split, transfer, review and search transactions in an account's register — step by step.
category: features
order: 30
audience: [user]
status: stable
related: [concepts/the-ledger, concepts/categories, features/accounts, features/categories-payees, features/budgeting]
keywords: [transactions, ledger, register, split, transfer, make transfer, reconcile, needs review, receipts, cleared, approve, hide, hidden]
---

# Transactions and the ledger

Every amount that goes in or out of an account is a transaction, listed in that account's
register. The register is the source of truth for your budget's activity, your cash figure in net
worth, and your spending reports.

You can add transactions by hand (below), by [importing a statement](importing.md), from
[email](../connectors/email-ingestion.md) or a [bank connection](../connectors/bank-brokerage.md),
or just by telling Lucius: *"I paid $42.80 for dinner at Nando's on my Visa yesterday."*

## Add a transaction

1. Open **Accounts** and pick the account in the list.
2. Click **Add transaction** (beside the search box above the register).
3. Fill in the row:
   - **Date**.
   - **Payee** — start typing a name. To record a **transfer**, pick **To/From** *another
     account* from the list instead of a payee.
   - **Category** — optional. Leave it blank and it shows as *Uncategorized*.
   - **Description** / **Memo** / **Tags** — optional (which of these show depends on the
     register's columns).
   - **Amount** — click the **−**/**+** button beside it to switch between money out (outflow)
     and money in (inflow).
4. Press **Save**, or **Save and add another** to keep entering.

## Edit, delete or split a transaction

1. Click a row in the register to open its detail drawer.
2. Click **Edit transaction**, change any field, then **Save changes**.
3. To **split** it across categories (for example a supermarket run that is part groceries, part
   household), click **Split into multiple categories** under Category and add a line per
   category. The lines must add up exactly — the editor shows **Balanced** when they do, or the
   amount **Remaining**.
   A saved split shows its biggest category and a count (**Rent +5**) in the register — tap it
   to list the lines — and every line, with its amount, in the drawer's **Category** row.
4. To remove it, click **Delete**. If something depends on the transaction, such as a lot, a sale
   or a paid installment, the confirmation says what will change. That record stays and you can
   still edit it.

The drawer always lists **Memo** and **Tags**, showing a dash when they are empty; add either with
**Edit transaction**. The **Tags** field works like the category picker: it lists the tags you have
already used, most used first; type to narrow the list, click a tag or press Enter to add it, or
type a new name and pick **Create** to make it. Tags are lowercase with hyphens, so *Japan Trip*
becomes `japan-trip`. Remove a tag with its **×**, or press Backspace in an empty field.

## Show tags in the register

The register has a **Tags** column that starts hidden. Open **Display** above the register and
tick **Tags** to show it; the choice is remembered. With it on, double-click a row's Tags cell to
edit its tags in place with the same picker, and the add-transaction row gets a Tags field too.
Click the column header to sort by tag. It also shows the transaction's **Activity** (every change made to it, and by
whom — including a **Reverted** entry when a chat Restore put it back) and its **Receipts** — see [Attach a receipt](importing.md#attach-a-receipt).
A transaction that came from an email, a bank connection, YNAB or Actual Budget also has a **Source**
section. **Show raw fields** lists exactly what that source held, and a button there unlinks it.

To change many at once, tick the rows' checkboxes. A bar appears for setting the category,
marking them cleared, uncleared or reviewed, deleting them, and (under **More**) hiding them,
moving them to another account or setting a description.

## Hide transactions from the register

Hiding tidies the register. It is display-only: a hidden transaction still counts in every
balance, your net worth, the budget and reports, and Lucius still sees it.

- **One transaction:** open its detail drawer and click **Hide**.
- **Several:** tick their rows, then **More** › **Hide from Register**.

To see hidden transactions again, open **Display** above the register and tick **Show hidden
transactions**. They look like any other row; open one and its drawer offers **Unhide**. **Show
hidden transactions** turns itself off when you leave the Accounts tab, so a transaction you hid
never stays out of sight because of a setting you forgot about. **Reset** in the same menu puts
the columns back to their defaults (Tags hidden, every other column shown) and turns it off.

To list only the hidden ones — the way to find them on a phone, where there is no **Display**
menu — type `status:hidden` in the search box, or pick **Hidden** from its status suggestions.

Click **Unhide** in the drawer, or **More** › **Unhide** for a selection, to bring them back for
good.

## Mark transactions cleared

A transaction is **cleared** once it has posted at your bank. Clearing is what reconciliation
checks against; it is separate from categorizing.

- Click the cleared mark in the register row, or
- in the detail drawer, tick **Cleared** (ticked reads *Posted*, unticked *Pending*). While
  editing, it saves with your other changes.

The Starting Balance transaction is always cleared.

## Find transactions

Payees that are well-known brands, such as Grab, Spotify or Airbnb, show the brand's logo beside
their name. Your server recognises them by the payee's name, so renaming a payee to the brand's
usual name (for example **Grab** instead of **GRAB\*A-1234**) is enough to give it a logo. Other
payees show just their name. Turn logos off under **Settings → Appearance → Logos**.

Type in the search box above the register to search payee, description, memo, category and
tags, then press Enter or pick a suggestion; the list closes and the register filters. To match
only a tag, pick its `#tag` suggestion or type `#japan-trip`. Click into the
empty box for one-click filters — **Uncategorized**, **Uncleared** and **Needs review** — or type
them: `uncategorized`, `status:uncleared`, `status:review`, `status:hidden`. Cleared and Uncleared are one choice:
picking one replaces the other.

## Review new transactions

A transaction added by an import, by Lucius, from email, or by an Automation can be flagged
**needs review**. It already counts in your balances and reports — review is a check, not a
holding area.

1. In Accounts, click **N to review** to list them, or **Start review** to go through them one
   card at a time.
2. On each card, pick the category. If it isn't among the suggestions, tap **Other** and search;
   a name that matches no category offers **Create**, which makes it and picks it. To tag it,
   tap **+ Tag** (beside **Details** and **Edit**) and pick from your tags, or search to find or
   create one; once a card has tags they show under the category. The category and tags are the
   only things you change on the card itself, and they're saved when you approve it.
   For anything else — payee, date, memo, amount, splits, receipts — tap the card or **Details**
   to open the full transaction, or **Edit** to go straight to its editor. Both show the category
   and tags you picked on the card. If you close the editor with edits you haven't saved, it asks
   before discarding them.
3. Click **Approve** to save it and clear the flag, **Skip** to leave it for later, or **Reject**
   to delete it (you confirm first). On a touch screen, swipe right to approve, left to skip.

On **All accounts**, the count and **Start review** cover every account. With one account open
they cover only that account — a transfer counts in both of its accounts. When that account is
caught up, the last card offers **Review N in other accounts** beside **Done** if any are still
waiting elsewhere.

Hovering the **Review** tag on a row says what Review means.

When transactions are waiting, a new Lucius conversation shows a **Needs attention** item such as
*7 transactions to review*; its **Review** button opens the same cards. The Dashboard's **Needs
attention** lists them too, beside its other flags.

Only you approve. You can ask Lucius to approve rows — *"approve the ones that look right"* — and
he shows you a confirmation card listing each one first. An [Automation](../lucius/automations.md)
can add, edit or re-flag a transaction, but can never clear the flag.

## Transfers, investments and the Starting Balance

- A **transfer** always has two sides, one in each account, and both stay in sync — edit one and
  the other follows. Both accounts must exist (one may be archived). In **All accounts** it shows
  as one row with no **+** or **−**, because the money stays yours; inside one of its accounts it
  shows **−** where the money left and **+** where it arrived.
- **Two rows that are one transfer** — a card payment your bank showed as spending in checking
  and a payment on the card, say — become one: select both and choose **More** › **Make
  Transfer**. They must be in two different accounts, one money out and one money in, for the
  same amount (two currencies are checked at the exchange rate). Both rows' bank ids are kept,
  so a later import or bank sync of either side adds nothing.
- An **Invest** transaction is a buy (cash out, **−**) or a sell (cash in, **+**). While editing,
  click the sign beside the amount to switch. Its payee is the broker or platform (for example
  IBKR) — set automatically when the trade is recorded against an account with an institution,
  and editable in the drawer like any other payee. A buy or sale recorded against a holding
  writes what it traded as the description — for example **Sold 60 KSTL @ 150.00 USD · fees
  1.25 USD** — and leaves the memo free for your own note. Correcting the trade later updates
  that description to match; a description you or a broker's email wrote is kept as it is.
- A **balance adjustment** (created when you reconcile) never has a category and is left out of
  spending reports.
- The **Starting Balance** can't be deleted, uncleared, freely edited or merged — change the
  account's opening balance from **Edit account** instead.

## What Lucius can do here

- Add one or many transactions from a plain description, including transfers and splits.
- Find and fix categorization mistakes, or update many transactions at once.
- Trace a transaction's full history.
- Find and merge likely duplicates, keeping the history intact.
- Attach a receipt, or read one that's attached.

## Things that trip people up

- **Category is optional.** No category shows as *Uncategorized* — a blank, not a category.
  Lucius won't invent a category you don't have; he asks or leaves it blank.
- **A foreign-currency amount is converted at the rate on its date**, not today's. Net worth still
  values your current *balances* at today's rate. See [Base currency & FX](../concepts/base-currency-and-fx.md).
- **Split lines must add up exactly** — a cent off is rejected, not rounded.
- **Deleting an account that has transactions deletes them too**, after you confirm. To keep the
  history, archive the account instead. See [Accounts](accounts.md).

## Related pages

- [Accounts](accounts.md)
- [Categories and payees](categories-payees.md)
- [Importing statements and receipts](importing.md)
- [Budgeting](budgeting.md)
- [The ledger](../concepts/the-ledger.md)
- [Categories](../concepts/categories.md)
