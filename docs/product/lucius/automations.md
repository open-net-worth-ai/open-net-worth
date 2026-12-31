---
title: Automations
description: Have Lucius do a job on a schedule or when something happens — a daily briefing, weekly report, bank sync or email logging — and choose how much he asks first.
category: lucius
order: 90
audience: [user]
status: stable
related: [lucius/confirm-cards, lucius/permissions, lucius/models-and-cost, lucius/skills]
keywords: [automations, scheduled, schedule, trigger, daily briefing, weekly report, monthly report, sync, manual, auto, skip, unattended, templates]
---

# Automations

An Automation is a job you give Lucius once and he repeats on his own — every morning, every
Monday, every six hours, or whenever a transaction posts. Each run is an ordinary Lucius
conversation: same tools, same permissions, and you can open it afterwards and carry on talking.

Typical uses: a **Daily briefing** each morning, a **Weekly report** on Mondays, syncing your
bank every few hours, or logging the purchases in your card emails.

## Already on when you start

A new install starts with every **Recommended** Automation below already switched on — the
**Email finance digest**, **Daily briefing**, **Weekly report**, **Monthly report** and **Monthly
statements and reconciliation reminder**. They're on whether or not you've connected email,
Telegram or a webhook: with no messaging set up, each one shows its result in the app, and the
email digest has nothing to read until you connect a mailbox. Each run uses your AI model, so
pause or delete any you don't want from its **⋮** menu — a deleted one doesn't come back.
Upgrading an existing install adds none of them.

## Set one up from a template (quickest)

1. Open **Automations** in the sidebar.
2. Under **Recommended**, click a template:

   | Template | What it does | When |
   |---|---|---|
   | **Email finance digest** | Logs bank, card and trade confirmation emails, then tells you what else needs you — a failed payment, a bill due, a new login to a money account, a deposit maturing | Every day at 12:00 AM and 12:00 PM |
   | **Daily briefing** | A short, friendly update on yesterday's money and investments | Every day at 9:00 |
   | **Weekly report** | How last week went: spending, bills, investments and anything unusual — as a designed report page | Mondays at 8:30 |
   | **Monthly report** | How last month went: what you earned and kept, spending and investments | The 1st of each month at 9:30 |
   | **Monthly statements and reconciliation reminder** | Reminds you to upload last month's statements and reconcile every account by the 5th | The 3rd of each month at 9:00 |

3. The editor opens with everything filled in. Change the name, wording or time if you like.
4. Click **Create automation**. Nothing is saved or run until you do.

The briefing and reports are sent to you on [Telegram](../connectors/telegram.md), or by webhook
if that's what you use; with neither set up, they appear in the app.

*Experimental: with **Lucius reaches you where you choose** on (**Settings → Developer →
Experimental**), the briefing, reports and reminders (vests, bond coupons, option expiries,
commitments) go wherever you chose Lucius reaches you — the iPhone app, Telegram, a webhook or
email. Your Automations are not rewritten: the templates' own wording reads that way, and one you
reworded to name a channel still sends there.*

Other templates on the same page:

- **Sync a connector** — one per bank or broker connector (**Sync SimpleFIN**, **Sync Plaid**,
  **Sync Lunch Money**, **Sync Lunch Flow**, **Sync YNAB**, **Sync Enable Banking**,
  **Sync GoCardless**). Each fetches new activity on a schedule and books it.
  You can also start these from the **Automate** button on the connector's own page.
- **Start from a template** — **Subscription creep**, **Budget pacing**, **Cash floor guard**,
  **Large charge alert**; **Browse all templates** adds **New payee check** and **Portfolio
  drift**.

> **Looking for the daily portfolio digest?** The scheduled "Daily Portfolio Digest" that used
> to be switched on in **Settings → Intelligence** has been removed. The **Daily briefing** template does
> that job now — and you can read, edit, pause or delete it like any other Automation.

## Set one up yourself

1. In **Automations**, click **New automation**, then:
   - **Create with Lucius** — opens a chat where Lucius asks what it should do and when, then
     shows you a draft (**Confirm Lucius's draft**) to check before anything is created; or
   - **Set up manually** — opens an empty editor.
2. **Name** — anything you'll recognise.
3. **Instructions** — what Lucius should do each time it runs, written the way you'd ask a
   person: "Summarize my spending since the last run and send it to me." Leave out *when* —
   that's the next step, and keeping it out of the text means the instructions stay right if
   you change the schedule later.
4. **When it runs** — set the trigger in the fields under the instructions (see
   [Triggers](#triggers)). The line above them reads it back as a sentence.
5. In the toolbar under the instructions, pick the **approval mode** (**Manual**, **Auto** or
   **Skip** — see [Approval mode](#approval-mode)), and optionally a **Model** and an effort
   (**Low effort**, **Medium effort**, **High effort**).
6. Click **Create automation**.

To check it works straight away, open its **⋮** menu and choose **Run now**, then open the run
from its **History** tab.

Times use the time zone in your profile.

## Triggers

Under **When it runs** in the editor, choose **Schedule** or **Event**.
The trigger is the only place an Automation's timing lives: each run is told which trigger woke
it (with the names of the accounts and payees it points at) and when the Automation last ran to
completion, so instructions like "since the last run" work whatever schedule you pick.

| Schedule — **Repeats** | |
|---|---|
| **Manual** | Only when you click **Run now** (or ask Lucius to run it) |
| **Hourly**, **Daily**, **Weekdays**, **Weekly**, **Monthly** | With **On** / **On the** / **At** for the day and time |
| **Once, on a date** | A single run at a date and time |
| **Custom** | An unusual pattern — picking it (or **Create via Lucius for a custom cadence**) hands the timing to Lucius in chat |

| **Event** (what happens) | Options |
|---|---|
| **A transaction posts** | Any number of **conditions** (below) — or none, to run on every transaction |
| **A balance crosses a threshold** | **Account**, **Drops below** / **Rises above**, **Amount** |
| **A price moves** | **Ticker** — any ticker on the market, not only ones you hold — then **Falls below a price**, **Rises above a price**, **Falls more than %**, **Rises more than %** or **Moves more than % (either way)**, and a **Threshold** |

A transaction trigger is a list of **conditions**. Choose **+ Add condition**, pick a field, then
what to check it for:

| Field | Checks |
|---|---|
| **Account** | **is** / **is not** one or more of your accounts — either side of a transfer counts |
| **Kind** | **is** / **is not** one or more of **Expense**, **Income**, **Transfer**, **Investment**, **Investment: buy**, **Investment: sale** or **Adjustment** — **Investment** covers both a buy (cash leaving the account) and a sale (cash arriving) |
| **Amount** | **over** / **under** a figure — the size of the transaction, whichever way the money moved |
| **Payee** | **is** / **is not** one or more of your payees (a transaction with no payee, such as a transfer, is never "not" one either) — or its name **contains** / **doesn't contain** some text |
| **Category** | **is** / **is not** one or more of your categories, or **Uncategorized** |
| **Tags** | **has** / **doesn't have** one or more tags |
| **Description** (the bank's text) | **contains**, **doesn't contain**, **starts with**, **matches regex** |
| **Memo** (your note) | **contains**, **doesn't contain**, **starts with**, **matches regex** |

**Account**, **Kind**, **Payee**, **Category** and **Tags** take several values: each pick shows as a chip under the
box (× removes it), and with two or more the condition reads **is any of** / **is none of** —
"Payee is any of Grab, Uber" runs on either. **Contains** and **doesn't contain** take several
phrases separated by commas — any one of them counts (`grabfood, ubereats, kestreleats`). Matching
ignores upper and lower case. Every condition has to match for the Automation to run.

Conditions that can never all be true are flagged in red and the Automation can't be saved until
you fix them: a transaction has one payee and one kind, so two separate **Payee is** (or **Kind
is**) conditions with different values never both hold — put both values in one condition
instead. The same goes for **Amount over** a figure at or above an **Amount under** one, and for an
**is** whose every value an **is not** rules out. Two **Account is** conditions are fine: a
transfer between those two accounts matches both. A trigger set up before conditions existed, with filters
the list can't show, appears as **Custom** with its exact filters — ask Lucius to change it.

Amounts are in the currency they are really compared in, shown next to each amount box: a
transaction amount with an **Account is** condition naming exactly one account is in **that
account's currency**; on any account, or on any of several, in your **base currency**; a balance threshold is in **its account's currency**; a price is in **the
ticker's own quote currency** (D05.SI in SGD, AAPL in USD).

**Ticker** searches the whole market as you type, with the instruments already in your book
listed first. Similar tickers are easy to mix up — DBS trades as D05.SI in Singapore and as
DBSDY over the counter in the US — so once you pick one, a card under the box shows what it
really is: its name, exchange, currency and last price. If it's the wrong one, choose **Not
this one? Search again**. A ticker Lucius saves for you is looked up the same way.

For an event, **Run** sets how matches turn into runs — nothing that matches is ever dropped:

- **each time** — a run for every match, one after another.
- **at most once an hour** — the first match runs right away; anything later in that hour waits
  and arrives together in one run once the hour is up.
- **at most once a day** — the same, over 24 hours.

The window counts from the last run, not the clock. Grouping costs fewer runs than **each time**.

When a schedule runs out — a **Once** Automation has run, or a custom schedule reached its end —
the Automation moves to the collapsed **Finished** section below your list. That isn't the same
as **Paused**, which is only ever your choice. To run a finished one again, choose **Edit to run
again** and give it a new date or schedule. **Clear finished** deletes all of them, with their run
history, after you confirm.

**Sort by** orders your list by **Next run**, **Recently run**, **Cost this month** or **Name**
(A→Z). Paused Automations always sit at the bottom, whatever the sort.

## Approval mode

Each Automation has its own approval mode. Inside a run, it decides — not the mode of any chat.

| Mode | In a run |
|---|---|
| **Manually approve** | Pauses on every change and waits for your approval on a [confirm card](confirm-cards.md). The run's conversation shows **Needs you**. |
| **Automatically approve** | Runs on its own. Still pauses for the two riskiest operations: deleting a filtered set of transactions, and re-applying a payee rule across your whole ledger. |
| **Skip all approvals** | *"Lucius never pauses, even for unsafe actions."* Including those two. Use it only for an Automation you've tested. |

The **Recommended** and **Sync a connector** templates start in **Automatically approve** — there's
nobody at the screen at 9am to tap a card. A new Automation you set up yourself starts in
**Manually approve**.

Templates also come with their own job already on their **Always allowed** list, so the very first
run finishes without waiting for you:

- **Email finance digest**, **Auto-log transactions from email** and every **Sync** template:
  booking the transactions they find, adding a category when none fits, and messaging you on your
  own Telegram or webhook.
- **Daily briefing**, **Weekly report**, **Monthly report** and the alert templates (**Subscription
  creep**, **Budget pacing**, **Cash floor guard**, **Large charge alert**, **New payee check**,
  **Portfolio drift**): messaging you on your own Telegram or webhook.
- **Copy a followed portfolio** has nothing pre-allowed: it places real orders, so it asks first.

Anything else they try, such as deleting or changing a row already booked, still goes through the
approval mode. Booked rows still land in your review queue. You can revoke any of these on the
Automation's page.

In every mode:

- A tool set to **Blocked** is refused.
- A tool you explicitly set to **Needs approval** on a connector's page still asks.
- Tools from an external MCP server ask unless set to **Always allow**.
- An Automation can't create, change, delete or run Automations without asking you.
- An Automation **never approves its own transactions.** Rows it logs land in your review queue
  (**N to review** in Accounts), and only you can approve them — even in **Skip all approvals**.
  It can still edit or re-flag those rows.

**A Paper only Automation** (one tied to a paper portfolio, or one you asked Lucius to make paper
only) can only read your book, trade paper and save artifacts, in every mode. Every other write,
every connector tool (a broker's order tool included), web search, page fetches, and memory or
skill changes are refused. This is fixed when the Automation is created. See
[Paper Trading](../features/paper-trading.md).

**An Automation never borrows your chat permissions.** In **Manually approve**, even a tool you've
set to **Always allow** elsewhere pauses — unless it's on this Automation's own **Always
allowed** list. Tapping **Always allow** on a card during a run adds the tool to that list. To
see or remove those, open the Automation: the **Always allowed** section lists each tool with a
**Revoke** button.

Details on levels and modes: [Permissions](permissions.md).

## Managing your Automations

Each Automation's **⋮** menu has **Run now**, **Pause** / **Resume**, **Edit**, **Duplicate** and
**Delete**. Click an Automation to open it: **Setup** shows its instructions, trigger, model,
**Permission Mode**, **Cost & usage** and **Always allowed** list; **History** lists every run.

Each run is a conversation. You'll also find them in the Lucius history list under **Automation
runs**; **Mark all read** there clears the unread ones in one click.

A run that failed keeps saying **Failed** there, even after you've opened it. And while an
Automation's latest run has failed, the Lucius home screen lists it under **Needs attention** — on
your phone too — with the reason. **Open** takes you to the run, where **Try again** is, and clears
it from the list on all your devices: you've seen it. If the Automation fails again, it comes back.
It also drops off once a later run, or your retry, succeeds — and after 24 hours in any case, so a
paused or finished Automation doesn't sit there for good.

Deleting an Automation also deletes its run history. It can't be undone.

## Rules

*On by default. To hide Rules, turn off **Settings → Developer → Experimental → Rules in Automations**.*

A Rule handles new transactions with fixed conditions and no AI, so it costs nothing and applies
the instant a transaction is saved. Use a Rule when you can say exactly what should match ("payee is
Acme Gym and the amount is between 10 and 30"); use a Lucius Automation when it takes judgement.

A Rule has:

- **Conditions**, all of them or any of them. Account, kind (is, is not); payee (is, is not, or
  its name contains / doesn't contain); category (is, is not, including Uncategorized); tags (has,
  doesn't have); amount (over, under, is, between, approximately, which means within 7.5%);
  description and memo (contains, starts with, matches). Category and tags see what a Rule above
  already set, so one Rule can build on another.
- **Actions**, added one at a time with **Add action**: set a category, add tags, add to the
  description or memo, set the payee, move to another account (imported transactions still in
  review). Or **split** the
  amount into lines: a fixed figure, a percent of what the fixed lines leave, or the remainder
  (rounding lands on the last of those). A split that doesn't add up is skipped for that
  transaction; it never blocks the transaction being saved.

Rules run top to bottom, and **every matching Rule applies**. Each sees what the one above left,
and when two set the same thing the lower one wins. **Stop after this rule** keeps the Rules below from
running. A category you picked yourself is never replaced, and neither is one already set unless
the Rule says **Replace a category already set**.

For a new transaction, the steps run in this order:

1. **Payee rules and aliases** turn the bank's text into a payee, so a Rule matches on the
   cleaned-up payee, not the raw description.
2. **Rules** run, top to bottom. A category you entered yourself still wins over any Rule.
3. **The payee's default category** fills in only if nothing set a category yet.

When Lucius applies a Rule to past transactions, its approval card names the Rule and lists each
transaction with what will change (from → to) and any it will skip, before anything is written.

Every change a Rule makes is kept in the transaction's audit trail: which Rule changed it and
which fields, a Rule that matched but could not act (and why), and when the payee's default
category filled a blank one. Running Rules on past transactions records the same on each edit,
so Lucius can always say why a transaction looks the way it does.

Rules apply when a transaction is created, from any source (typed, imported, synced, logged by
Lucius). Editing a transaction never re-runs them. To use a Rule on transactions you already have,
preview what it matches and **Apply** (an **Undo** appears right after), or select transactions in
the Ledger and **Run rules**. The preview shows the newest 50 matches; when there are more,
**Apply to all N** applies the Rule to every match in your book, leaving out any row you unticked
(up to 5,000 at a time; narrow the conditions for more). If your book changed since the preview,
it asks you to check the preview again instead of applying. All of these are one change you can
undo, and they never touch a Starting Balance or re-split a split.

Under the list, **Start from a template** has the rules most books need: clean up a payee, a
subscription, your salary, rent or a fixed bill, split a shared purchase, coffee and snacks, bank
fees, and tagging a work card. Each opens the editor pre-filled. A template never invents a label:
when your book already has a category with a usual name (Subscriptions, Salary, Groceries…) it is
picked for you, otherwise the field is left for you to choose. In the editor, typing a payee or
category that doesn't exist yet offers **Create** it.

**New rule** offers **Create with Lucius** (describe it in chat and Lucius drafts it for you to
confirm) or **Set up manually**. Another quick start is **Create rule…** on a transaction: it opens a Rule that matches
that payee at about that amount, with the transaction's category, tags or split lines as its
actions, ready to adjust and save.

Ask Lucius ("make a rule for my gym payments") and he makes a Rule rather than a model-run
Automation. He can also apply one to past transactions after you agree.

## Data syncs

The switch at the top of **Automations** has two sides. **Lucius** holds the jobs you give Lucius
(everything on this page). **Data Sync** holds syncs that keep this book and another app in step
by fixed rules instead: no prompt, model or permission mode, no AI involved, nothing to pay. Each
opens to its own page with its settings and history, and the switch shows how many items wait for
your review.

The switch appears once a data sync is turned on in
[Settings → Developer → Experimental](../features/settings.md#experimental-features); until then
**Automations** is the Lucius list alone.

There are two: [YNAB](../features/imports-and-sync.md) and
[Actual](../features/actual-budget-import.md), which is off until you turn it on in
**Settings → Developer → Experimental**. Each imports your budget and then keeps it and this
book in step: from the app, to the app, or both ways. A book syncs with one of them at a time. The
**Sync YNAB** template under Lucius is the one-way version: Lucius fetches new YNAB transactions and
books them here, and doesn't copy categories or Assigned.

With **Bank sync without AI** on (the default; its switch is under **Experimental**), your GoCardless, Enable Banking,
Plaid and SimpleFIN connectors appear here too: each books its bank's transactions by fixed rules, keeps a
run history, and holds what the bank changes afterwards for your review. A bank can have a Lucius
Automation as well; nothing stops the two from both running. See
[Bank sync without AI](../features/bank-data-sync.md).

## Logging transactions from your email

**Email finance digest** is in **Recommended**, and behind the **Automate** button on the
[Email connector](../connectors/email-ingestion.md)'s page. Every day at 12:00 AM and 12:00 PM it
does two things:

- **Logs** new bank, card and trade confirmation emails, with payees resolved and nothing booked
  twice.
- **Tells you what else affects your money**, in one short message, and what it means going by
  your books: a new login to a bank, broker or other finance app, a failed payment of any size,
  a bill due and not yet paid, a margin call, a deposit maturing, a new rate on your savings, a
  deadline on something you hold, a large amount moving. It judges each email by what it says,
  not whose name is on it. Promotions, newsletters and security notices from anything that isn't
  a finance app, like your email, shops or streaming, stay out. A first run looks back 3 days.

The message opens with a greeting, then follows one order: anything that puts your money at risk
right now, what it logged, money going wrong, decisions with a deadline, a couple of things worth
knowing, and small things in one line. Lucius can't tell from an email who did something, so he
lightly mentions every new security notice on a finance app, and you can ignore it if it was you.
The part on what he logged gives each charge's amount, payee, account and category (grouped when
there are more than five), and says what you may want to correct and whether a bank email wouldn't
open.

Everything except logging is read-only: Lucius won't reply, pay or follow a link because an email
asks, and he won't repeat a login code. If nothing was logged and nothing needs you, he doesn't
message you.

Logging reads the mail since the last run that finished (at least a day's worth), so a slower
schedule or a failed run never leaves a gap. The message reads back to the run before last, so
what one run skips gets a second chance. Each run sees what the last one sent you and whether it
arrived: it leaves out what you've been told and tells you again what didn't reach you. Those
rules are in the Automation's own instructions, where you can change them. It follows the built-in **email-finance-digest** and
**log-transactions-from-email** [skills](skills.md), so when they improve, your Automation does
too (unless you've edited them). Turning off **log-transactions-from-email** stops the logging, and
the message tells you so.

For logging with no digest, **Auto-log transactions from email** is under **Start from a
template**. Use one or the other: both on means two runs reading the same mail, and paying for it.

Both need the Email connector set up first; without a mailbox, the run says so and stops without
logging anything. Running either twice over the same email never books it twice.

Older installs may have a paused copy of the logging Automation that was added automatically. It's
yours to edit, turn on or delete — a deleted copy doesn't come back.

## Cost

A run costs the same as the same conversation in chat, on the Automation's **Model** (or your
default). Each Automation's **Cost & usage** shows what it has spent, the list can be sorted by
**Cost this month**, and runs appear in **Settings → Cost & Performance** — see
[Models and cost](models-and-cost.md).

## Before you let one run unattended

An unattended run can do anything a conversation you're watching can. What protects you is the
[permission level](permissions.md) of each tool it might use, plus the approval mode you pick.
Check both before pointing an **Auto** or **Skip** Automation at anything that changes your
money.

Open Net Worth has to be running (and the computer awake) for a scheduled run to happen. In the
[desktop app](../operations/desktop.md#keep-it-running-in-the-background), or with a server you run yourself on
macOS or Windows, the **Keep awake** switch at the top of **Automations** stops idle sleep while it
runs. A server on Linux or in Docker doesn't offer it — use the machine's own power settings there.

## Troubleshooting

**It didn't run.** Check it isn't **Paused** or **Finished**, that Open Net Worth was running at
the time, and look at its **History** tab. More in [A scheduled Automation didn't
run](../troubleshooting/automations-not-running.md).

**A run is stuck on "Needs you".** It's in **Manually approve** and waiting on a confirm card.
Open the run and answer it, or switch the Automation to **Automatically approve**. A waiting run has
used its scheduled time, so that time won't start a second run, and the next scheduled run still
starts on time.

**"This turn hit its 20-minute time limit and was stopped."** The model was too slow for the job.
Pick a faster **Model** for this Automation, or raise the **Turn time limit** — see [Models and
cost](models-and-cost.md#how-long-a-turn-may-run).

**"Set the … below."** The trigger is missing something it needs — an account, a time, a
threshold. Fill it in under **When it runs**.

**The briefing or report shows up in the app instead of on my phone.** Set up
[Telegram](../connectors/telegram.md) (or a webhook) — the templates send there when one exists.

## Related pages

- [Permissions](permissions.md) — levels, modes and Always allow
- [Confirm cards](confirm-cards.md) — what a pause looks like
- [Skills](skills.md) — the playbooks the report and email templates follow
- [Models and cost](models-and-cost.md) — choosing a model for a run
