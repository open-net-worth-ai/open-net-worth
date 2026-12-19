---
title: Accounts
description: Add every account you own or owe — bank, cards, loans, investments, retirement — and keep each balance right with reconcile, archive and delete.
category: features
order: 20
audience: [user]
status: stable
related: [concepts/the-ledger, concepts/accounts-and-opening-balances, concepts/net-worth, concepts/base-currency-and-fx, features/transactions, features/importing, connectors/bank-brokerage]
keywords: [accounts, checking, savings, credit card, loan, mortgage, opening balance, starting balance, reconcile, archive, delete, brokerage total, live holdings, total value, untracked holdings]
---

# Accounts

The **Accounts** tab lists everything you hold or owe — bank accounts, cards, loans, brokerage
and retirement accounts, money people owe you. Each one has its own register of transactions,
and your net worth is built from these balances (plus the things you track on
[Assets](assets.md)).

The sidebar shows your **Net worth** at the top, then **All accounts**, then your accounts grouped
by type. Two or more accounts at the same institution fold together under the institution's
name. The figure beside **All accounts** is only your accounts added together, debts included. It
leaves out what you own on [Assets](assets.md), so it can differ from net worth, even go
negative while net worth is positive.

With the sidebar collapsed, rest the pointer on the **»** button beside the page title to float
the sidebar over the page: pick an account and it closes again, still collapsed. Its **»** corner
button keeps it open instead.

On a narrow window (a laptop, or Lucius open beside the register) the register first squeezes its
columns. If even that is too wide, it scrolls sideways — every column you chose is still there,
**Memo** and **Source** included — and the **Amount** column stays pinned at the right edge, so
amounts are always in view. While it scrolls, a row that needs review also shows a small dot
beside its amount, in case the **Source** column is out of view.

### Sort, group and reorder the list

Click the sort icon (two arrows) beside your net worth, at the top of the list, to change:

- **Sort by** — **My order**, **Name** (A to Z) or **Balance** (largest first; for cards and loans,
  the most owed first). Sorting happens inside each type; the types keep their own order.
- **Group by institution** — on, two or more accounts of one type at the same institution fold into
  one row. Off, every account has its own row, with its institution written underneath.
- **Reorder accounts** — drag a row by its handle, or focus the handle and press the up and down arrow
  keys. An institution's row moves with all its accounts; open it to reorder them inside. An
  account can't move to another type. Each move saves right away; **Done** closes the mode.

Your own order is kept when you switch to **Name** or **Balance**: choose **My order** to get it back.
New accounts go to the end of their type. The sort and the order are the same on every device,
including the iPhone app, where the sort button is at the top of **Accounts**. The iPhone app
doesn't fold accounts by institution.

## Add an account

1. Open **Accounts** and click **Add account** (top right). On a brand-new book, click
   **Add an account myself** instead — or **Add with Lucius** to do it in chat.
2. **Name** — what you call it, e.g. "Everyday account".
3. **Account type** — click the type box to change it (it starts as **Cash**). Pick from the
   list, or type in the search box: "401k", "CPF", "mortgage", "fixed deposit" all find the
   right type. See [Which type to pick](#which-type-to-pick).
4. **Currency** — the currency the bank shows this account in. It starts on your base currency.
5. **Current balance** (or **Amount currently owed** for a card or loan) — what it holds or
   owes today. Type `0` if it's empty or you'd rather import its history. Enter what you owe
   as a positive number; the app knows a card or loan is a debt. For an investment or
   retirement account this is its **Total value**, holdings and cash together, as your
   brokerage shows it (see [Brokerage total or Live holdings](#investment-and-retirement-accounts-brokerage-total-or-live-holdings)).
6. Click **Add account**.

The balance you enter is recorded as a **Starting Balance** transaction dated today — it's the
first line of the account's register. The account appears in the sidebar straight away.

**Type and currency can't be changed later.** If you picked the wrong one, delete the account
and add it again.

Prefer to talk? Tell Lucius *"Add my DBS savings account, SGD, about 12,400 in it"* — it fills
in the details and asks you to confirm.

## Which type to pick

The type is the only thing that classifies an account. It decides whether the account is in
your budget, whether it counts as cash you can spend, and whether it's an asset or a debt.

| Type | Use it for | In your budget? |
|---|---|---|
| **Cash** | Checking, savings, e-wallets, physical cash | Yes — this is your spendable cash |
| **Fixed deposit** | Time deposits, locked savings | No |
| **Investment** | Brokerage or crypto-exchange accounts (holdings + their cash) | No |
| **Retirement** | CPF, SRS, pension, 401(k), IRA | No |
| **Receivable** | Money someone owes you | No |
| **Credit** | Credit cards, buy-now-pay-later, lines of credit | Yes |
| **Loan** | Mortgage, car, personal, student or margin loan | No |

Every type counts toward net worth. **Cash on hand** — the figure on the **All accounts**
overview — is the total of your Cash accounts only; cash sitting in a brokerage or
retirement account isn't included.

A house, car or watch isn't an account: add it on [Assets](assets.md) and link the loan account
that financed it.

## Fill in the details (optional)

Open the account, click the **⋯** menu in its header → **Edit account**. Everything here is
optional:

- **Institution** — groups the account with others at the same bank or broker.
  **Manage saved institutions** in its dropdown (or **Manage institutions** in the Accounts
  **⋯** menu) lists every institution with the accounts filed under it: rename one and every
  account under it follows; delete one and its accounts are simply unfiled (nothing else about
  them changes).
- **Note** — anything you or Lucius should know ("joint account with Alex").
- **Last 4 digits** — helps Lucius and imports match the right account.
- **Credit details** (Credit accounts) — **Interest rate (APR, %)**, **Credit limit**,
  **Statement closes (day)** and **Payment due (day)**. With these filled in, the card's page
  shows when the next payment is due and how much, with a **Remind me** button.
- **Loan details** (Loan accounts) — **Interest rate (APR, %)**, **Original principal**,
  **Payoff date**, **Minimum payment**.
- **Interest rate (APY, %)** (Cash and Fixed deposit) — shows a rough monthly and yearly
  interest figure.
- **Linked to** — any bank connection feeding this account, with **Unlink**, and **Link a bank
  account** to add one (see below).

Click **Save changes**.

## Link an account to your bank

Once a bank or broker is connected (see [Bank and brokerage connectors](../connectors/bank-brokerage.md)),
you can pick which of its accounts feeds this one from the account itself: open the account,
click **⋯ → Link to a bank account…** (or **Link a bank account** in **Edit account**).

The list shows every account your connected banks can see, grouped by connector. The closest
match — same currency and type, matching last four digits or name — is marked **Suggested**, but
nothing is linked until you click **Link**. A bank account already feeding another of your
accounts says which, and can't be picked twice. Linking imports nothing by itself; the window
that follows offers to set up the automation, or you can ask Lucius to fetch now.

Nothing to pick? The window offers **Connect a bank**, which opens Connectors.

## Change the starting balance or start date

The edit window shows the **Starting balance** read-only, with an **Open** link. Click **Open**
to open the Starting Balance transaction and change its amount or date there.

The date is when your tracking starts: transactions dated **before** it are left out of the
balance. If you import older history, move the Starting Balance date back (and adjust its amount)
so the earlier transactions count. More in
[Accounts & opening balances](../concepts/accounts-and-opening-balances.md).

The Starting Balance transaction can't be deleted, merged or marked uncleared on its own — it
only goes away when you delete the whole account.

## Reconcile with your bank

When the balance in the app doesn't match your bank:

1. Open the account and click **Reconcile** on the line under the balance, next to when the
   account was last reconciled.
2. It asks *"Is the real balance …?"* showing the **cleared** balance — the part your bank has
   already posted. Pending (uncleared) transactions aren't included, because they're not on
   your statement yet either.
3. If it matches, click **Yes, it matches**. The account is marked **Reconciled** with today's
   date.
4. If not, click **No**, type the **Real balance**, check the **Adjustment** it shows, and
   click **Add adjustment**. The app books one adjustment transaction for the difference.

The confirmation shows the balance it was reconciled at, or the adjustment it booked. Reconcile
each account at least **once a month**: once the last reconcile is more than 30 days old, the
**Reconciled** line under the balance turns to a warning and shows how many days ago it was,
right beside the **Reconcile** button.

You don't have to open each account to check. In the accounts list, an account says **Needs
reconciling** when its last reconcile is more than 30 days old, or when it has been open over a
month without one. A collapsed group such as a bank with several accounts says how many **need
reconciling**, and so does **All accounts** at the top. Accounts that are up to date show nothing
extra.

## Investment and retirement accounts: Brokerage total or Live holdings

> **Experimental.** Turn it on in [Settings → Developer → Experimental](settings.md#experimental-features)
> (**Investment accounts valued by Brokerage total or Live holdings**). Off, an investment account
> is worth its holdings plus its balance, as before.

An investment or retirement account is valued one of two ways. Choose in **Edit account → Value
this account by**:

- **Brokerage total** — the account is worth the total your brokerage shows, holdings and cash
  together. Holdings you add are a breakdown of that total, not extra money.
- **Live holdings** — the account is worth each holding at market prices, plus cash. It's only
  right once every holding is added.

**Which one an account starts with.** A new investment or retirement account starts as
**Brokerage total**, and **Add account** asks for its **Total value**. An account you already had
before turning this on stays **Live holdings** — worth its holdings plus its balance, exactly as
before — until you pick **Brokerage total** for it in **Edit account**. Nothing is guessed from
what it holds, so a brokerage's cash account stays cash. Once an account has a value source,
adding a holding doesn't change it.

### Adding holdings to a Brokerage total account

Adding a holding never changes the total. Its value is taken out of the rest of the total and the
account card shows how the total splits, for example **$3,020.00** tracked holdings +
**$4,980.00** cash and untracked holdings = **$8,000.00** total value. Net worth shows that
$4,980.00 as **Untracked holdings** (see "Where the untracked part shows" below). The register shows the
move as a **Holding tracked from the total** adjustment. Removing a holding puts its value back
the same way.

- **A holding with no price yet** (a ticker added a moment ago) is taken out at what you paid for
  it. Once its first price arrives, usually within minutes, the difference is booked once as
  **Holding priced — total kept**, so the total stays put.
- **Moving a holding to another account** moves no money. A Brokerage total account on either
  side keeps its total (**Holding moved — total kept**); a Live holdings account it joins grows
  by its value.

Money that really moves still counts. A purchase paid from another account raises the total by
what you paid, and a sale whose proceeds go to another account lowers it. A sale with no proceeds
account leaves the cash in this account, because that's where a brokerage keeps it.

**Add holding** on the account card opens Lucius with the request ready to send. Tickers and
quantities are a conversation, and he can read them from a statement too. When nearly all of the
total is tracked (2% or less left), the card offers **Switch** to Live holdings.

### Where the untracked part shows

The part of a Brokerage total account that isn't entered as holdings is money invested at the
brokerage, not cash. Everywhere net worth is broken down it's its own band, **Untracked
holdings** — never **Settlement cash** or retirement cash:

- The net-worth chart and its breakdown show it in its own pale-blue band. Every past point uses
  the account's current value source, so switching an account doesn't make the chart jump.
- On **Assets**, the **Investments** card (or **Retirement**, for a retirement account) shows
  **Positions** and **Untracked holdings** rows. A retirement account still counts in full as
  retirement, so **excluding retirement** leaves all of it out.
- The Dashboard's allocation counts it as invested, as **Untracked holdings**.
- On **Investments**, allocation, concentration, today's move and rebalancing are worked out over
  the holdings you've entered. Each says how much it left out, for example "$4,980.00 at Old
  401(k) isn't broken into holdings — add holdings to rebalance it."
- Lucius describes it as invested with holdings not entered, never as cash.

Net worth and cash on hand are the same either way. Cash at the brokerage counts as **Settlement
cash** only on a **Live holdings** account.

### A linked account follows its connector's total

Link a Brokerage total account to **Plaid**, **SimpleFIN**, **Yodlee**, **Alpaca** or **YNAB**
and it follows the total that connector reports. No transactions or Lucius are needed. The first
total arrives within about a minute of linking ("Waiting for Plaid's first total" until then).
After that it's read about every 6 hours. Plaid itself updates investment balances about once a
day.

- Under the card: **Value synced via Plaid · last changed** *date*. Between readings your tracked
  holdings move with the market, so the total can differ slightly from Plaid's until the next one.
- Each change is booked as one **Total from Plaid** adjustment. It moves net worth only, never
  spending, income or the budget.
- **A suspicious total waits for you.** If the connector reports **0**, a negative total (unless
  the account was already negative), a drop of more than a quarter, or a total more than 4 times
  the last one, nothing is booked. After you press **Keep**, the same figure reported again
  later, once the connector has recovered, is asked about again. The first total after
  you link is checked against the value the account already has, so linking the wrong account
  can't quietly replace a total you typed. An account that's still at $0 takes its first total. The account asks *"Plaid reported $0.00. That looks wrong, so it
  wasn't used. Is it real?"* with **Keep** and **Use**.
- **Nothing is booked** when the connector reports another currency or no currency, can't be
  read, or no longer lists the account. The account says so and keeps its value. An expired bank sign-in offers
  **Reconnect**.
- A paused or removed connector stops the updates. The account keeps its last value, and you
  update it with Reconcile.
- If the brokerage's accounts are split across several accounts here (one per currency, say),
  its single total would count the others twice. A linked account like that starts as **Live
  holdings**, and Edit account warns if you choose Brokerage total.
- A **Live holdings** account linked to a connector only compares: if your holdings and cash are
  more than 10% away from the connector's total, it suggests you may be missing a holding.

### Reconcile a Brokerage total account

**Reconcile** asks *"Is the account's real total …?"* and books the difference to the untracked
part. On a linked account, the connector's next changed total replaces it ("Replaced at your
brokerage's next update").

### Switching

Switching to **Brokerage total** books nothing: the value stays, and your holdings become a
breakdown of it. Switching to **Live holdings** keeps a small untracked part (2% of the total or
less) as cash. For a larger one, Edit account asks what it is, showing what each answer leaves
the account worth:

- **Cash** — it stays as the account's cash, and the value doesn't change.
- **Holdings I haven't added yet** — it's cleared with one adjustment, so the account is worth only
  the holdings you've added. If your holdings are worth more than the total, the account's value
  rises to its holdings' value.

Nothing is cleared until you answer. The switch is saved together with the rest of the edit, or
not at all.

## Import a statement or connect a bank

- **Import** (in the account header) reads a CSV, OFX, QIF, PDF or similar statement file — see
  [Importing](importing.md).
- On a credit card, the due-date banner offers **Import statement** so the exact statement
  figures replace the estimate.
- To sync automatically, set up a bank connection under **Connectors** — see
  [Bank & brokerage connectors](../connectors/bank-brokerage.md). Most accounts work fine
  entered by hand or from imported statements.
- To log a purchase from your phone the moment you pay, **All accounts** → **⋯** → **Phone
  shortcuts** — see [Log a spend from your phone](phone-shortcuts.md).

## Archive, restore or delete an account

**Archive** an account you've closed but want to keep the history of:

1. Open the account → **⋯** → **Archive account** → **Archive**.
2. It disappears from the sidebar; its transactions are kept.
3. To see it again, go to **All accounts** → **⋯** → **Archived accounts**, pick it, and click
   **Restore account**.

**Delete** an account that should never have been there:

1. Open the account → **⋯** → **Delete account** → **Delete account**.
2. If the account has no transactions — or only its Starting Balance — it's deleted straight
   away.
3. If it still has other transactions, a second window says how many and asks you to
   **Force delete and remove N transaction(s)**. That permanently removes the account **and**
   those transactions. If any are transfers, the other account loses its side of them too — the
   window names those accounts. This can't be undone.

Some accounts can't be deleted until you deal with what's tied to them. You'll see a message
naming the problem:

- the account is the loan on an asset (*"…is linked to the loan on …"*) — remove the loan from
  the asset's **Ownership** section first;
- it still holds open positions, lots or option contracts — close or move them first.

A [commitment](commitments.md) that points at the account doesn't block the delete: the commitment
and its funding sources simply stop pointing at it.

## What Lucius can do here

- Add, update, archive or delete accounts (it asks before deleting).
- Reconcile a balance, or mark a batch of transactions cleared. On a Brokerage total account
  he reconciles the total, and he reads its tracked and untracked parts, never mistaking the
  untracked part for cash.
- Switch an investment account between Brokerage total and Live holdings. Before a switch to
  Live holdings he asks whether the untracked part is cash or holdings not added yet, and he
  never clears it without your answer.
- Answer "what's my net worth?" account by account, or show how it changed over 1M, 3M, YTD,
  1Y or all time.

## Troubleshooting

**An account's balance is wrong after importing older history** — the older transactions are
dated before the Starting Balance, so they're left out. Open the Starting Balance and move its
date back (see [Change the starting balance](#change-the-starting-balance-or-start-date)).

**"Enter a valid current balance."** — the balance box must be a plain number (use `0` if
unsure).

**I picked the wrong type or currency** — these are fixed once the account exists. Delete it and
add it again; if it already has transactions, re-import them into the new account.

**"Is the real balance …?" shows a different figure from the sidebar** — Reconcile asks about
the cleared balance only. The sidebar includes pending (uncleared) transactions too.

**"The balance changed since this was opened"** — something changed the cleared balance after
Reconcile showed it (a transaction cleared, edited or added, here or by Lucius). Nothing was
booked. Open Reconcile again; it now asks about the current figure.

## Related pages

- [Transactions and the ledger](transactions.md)
- [Importing statements and receipts](importing.md)
- [Categories and payees](categories-payees.md)
- [Assets — things you own](assets.md)
- [Accounts & opening balances](../concepts/accounts-and-opening-balances.md)
- [Net worth](../concepts/net-worth.md)
- [Base currency & FX](../concepts/base-currency-and-fx.md)
- [Bank & brokerage connectors](../connectors/bank-brokerage.md)
