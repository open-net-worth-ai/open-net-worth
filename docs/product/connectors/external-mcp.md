---
title: External MCP servers
description: Give Lucius new tools by connecting an MCP server — a hosted URL or a local command — step by step, plus the risks you accept when you do.
category: connectors
order: 40
audience: [user, operator]
status: stable
related: [lucius/permissions, lucius/confirm-cards, connectors/web-search]
keywords: [mcp, model context protocol, third-party, stdio, local command, remote server, oauth, api key, playwright, stripe, setup, security, monarch, brokerage, webull, longbridge, tiger brokers, zerodha, kite, upstox, public.com, bybit]
---

# External MCP servers

MCP (Model Context Protocol) is a standard way for an app to offer tools to an AI assistant. Many
services now publish an MCP server — accounting, payments, market data, a full web browser — and
connecting one gives Lucius whatever tools that server offers.

This is the most powerful connector in the app, and the one that deserves the most care: **a
server you connect is someone else's software, and what it returns goes straight into Lucius's
conversation.** Only connect servers you trust, and start every tool at **Needs approval** (the
default).

There are two kinds:

- **Remote server (URL)** — a service hosted by the vendor. You give its address and, usually,
  sign in or paste a key.
- **Local command (stdio)** — a program the app starts on this machine, such as
  `npx -y @playwright/mcp@latest`. It runs with the same access to this computer as Open Net
  Worth itself.

## Ask Lucius what you can connect

Ask "what can I connect?", or ask for something that needs an app you haven't connected, and
Lucius searches the same directory Browse & add shows: broker, exchange, accounting, email, bank
feed and more, with who publishes it, whether it is **Verified**, and what you will need to have
ready (a sign-in, an API key, or a runtime such as Node.js). He suggests one connector at a time
and only when it fits what you asked.

If you want it, Lucius shows a card for that connector: its logo, who publishes it, whether it
is **Verified**, and one button. For a connector you sign in to (Interactive Brokers,
Webull, Robinhood and the like), **Connect** goes straight to the provider's own sign-in page; for
one that needs an API key or runs on this machine, **Set up** opens its form in Connectors with
its details already filled in. **Lucius never adds a connector, never sees or types your keys, and
nothing is saved until you finish the sign-in or click Connect yourself.** After you finish he
re-checks that it is connected rather than assuming it worked. For a connector you already have,
the card shows its state: **Reconnect** (or **Authenticate**) while it needs attention, going
straight on to the sign-in when that is what expired, and **Open** once it works. When a
connector you have stops working, Lucius offers its card himself rather than sending you to find
it in Connectors. Unattended runs (an Automation, for instance) can't open
anything; Lucius just tells you what to set up.

The directory is a curated list, not everything you can connect. Ask about an app that isn't in
it and Lucius looks for the vendor's own MCP server on the web first. He calls one official only
when it's on the vendor's own site or official GitHub, and gives you the link and address. Then
he offers the **Add MCP server** form. If there's no official server but the app has an API you
can get a key for, he points you to its documentation and offers the
[**Add REST API**](rest-api.md) form instead. Failing both, he suggests another way in (a
statement import, email, or recording it by hand).

## Add a server from the directory

The directory includes ready-made entries — Playwright (a real web browser), Firecrawl, Stripe,
QuickBooks Online, Xero, Mercury, Interactive Brokers, Robinhood, moomoo, Webull, Longbridge, Tiger
Brokers, Zerodha Kite, Upstox, Public.com, Alpaca MCP, Coinbase, OKX, Kraken, Bybit, Expensify,
Avalara AvaTax, Twelve Data, SEC EDGAR and FRED. Monarch works the same way but is listed under
**Data sources**, and stays in that section once it's connected.

Each connector shows coloured tags for what it's for, such as **Brokerage**, **Banking** or
**Web search**. Searching the Connectors page matches those tags too. In **Browse & add**, click a
category in the row of small tags under the **All · Channels · Data sources · Web · MCP servers · REST APIs** tabs, or click
a tag on any card, to see only that kind; click it again to clear it. Each tab and tag shows how many
connectors it holds. On a phone the
category tags sit behind the filter icon beside search, which lights up while one is picked. A server you've
already added shows once, with a settings gear instead of **+**. **Suggested**
lists up to three connectors you haven't added yet — Email, Telegram, Plaid, Interactive Brokers and
Coinbase first — once at the bottom of **All**, or under the section on a single tab such as
**MCP** — and on a tab with nothing set up yet, inside its empty view, under **Browse & add** — and at the top of **Browse & add** before you
search or filter; click one to read about it and add it. **Sort** orders the full list below it:
**Popular** puts popular connectors first, then the rest, each A–Z.

1. Open **Connectors** in the sidebar, click **Browse & add**, and choose **MCP**.
2. Click a card to read what it does and which tools it offers, then click **Add**. The connection
   form opens with the address or command already filled in.
3. Fill in what the server needs:
   - **OAuth** servers (Mercury, Monarch, Interactive Brokers, Robinhood, moomoo, Webull, Longbridge,
     Tiger Brokers, Upstox, Expensify, Avalara, Twelve Data): click **Connect** and sign in to the
     vendor in the window that opens.
     Signing in from a second device (a phone through a tunnel, say) registers Open Net Worth
     with the vendor again for that address, so the sign-in no longer fails with an invalid
     authorization request.
   - **Zerodha Kite** needs nothing to connect. Once it's added, ask Lucius to log in to Kite,
     open the link it gives you, and sign in on Zerodha's own page.
   - **API key** servers (Stripe): paste the key into **API key**. For Stripe, a *restricted*
     key with only the permissions you want is the safer choice.
   - **Local commands** with **Environment variables (optional)** pre-listed (Firecrawl, Xero, SEC
     EDGAR, FRED, Public.com, Alpaca MCP, Coinbase, OKX, Kraken, Bybit): fill in the value after each `=`, for example
     `FRED_API_KEY=abc123`. Get the value from the vendor — the card's **Documentation** or
     **Source repository** link says where. The trading ones start without real money where the
     vendor offers that: Alpaca MCP on paper trading, OKX with `--demo` in its arguments, Kraken
     with only market data, a read-only account and paper trading; the card says how to switch.
     Public.com has no paper mode, and Bybit trades for real unless you add `BYBIT_TESTNET=true`
     — for either, an API key with only the permissions you want is the limit.
     A value that is a private key (`-----BEGIN … KEY-----` … `-----END … KEY-----`) can be
     pasted as it is — over several lines, on one line, or with `\n` in place of the line breaks,
     the way a downloaded JSON key file holds it; the app rebuilds it into a key the server can
     read.
     Coinbase needs Node.js 22 or later and a key created at
     [portal.cdp.coinbase.com](https://portal.cdp.coinbase.com/api-keys/secret) with
     **Signature algorithm: ECDSA** (Advanced Trade refuses the default Ed25519 key): its key name
     (`organizations/…/apiKeys/…`) goes in `COINBASE_KEY_ID` and its private key in
     `COINBASE_KEY_SECRET`; keep the pre-filled `COINBASE_ENV=live` line, without which every
     Coinbase tool fails with "no environment configured". Alpaca MCP and Public.com need [uv](https://docs.astral.sh/uv/);
     Bybit needs Node.js 20.6 or later; Kraken
     needs the [Kraken CLI](https://github.com/krakenfx/kraken-cli) installed first (macOS or
     Linux).
4. Click **Connect**. The app starts the server, checks it answers, and lists its tools — *Testing
   connection to … and listing tools…*. A local command can take a few minutes the first time
   while its package downloads.
5. Review the tools it found. Each starts at **Needs approval**; change any to **Always allow** or
   **Blocked** if you want. Click **Add server**.

The toast *"… added — N tools ready for Lucius"* confirms it. Nothing is saved until the
connection test succeeds.

QuickBooks Online has no ready-made settings — follow the links on its card for the vendor's own
instructions, and enter what they give you in the form (or add it as a custom server, below).


Click a server to see what it does before adding it, including the **Tools** it offers. Before you
add it, that's the full list read from the publisher's own code or documentation, marked **as of**
the version or date it was read. Where a publisher lists only some of its tools, the row says
**Example tools**. Once it's connected, the list is the one the server actually gave this app,
marked **from your connection**. A long list shows its first nine tools; **Show all** opens the rest.

## Add any other server

1. **Connectors → Browse & add → Add MCP server** — in the row pinned at the top of the list
   ("Don't see yours?"). **Add your own**, beside **Close** at the bottom, offers it too, and so
   does a search that finds nothing.
2. If the server's README has a JSON config block (the `"mcpServers": { … }` kind), click **Paste
   from a config snippet** and paste it — the fields below fill themselves in. Otherwise:
3. Pick a **Transport**:
   - **Remote server (URL)** — enter the **Server URL** (starting with `https://`, or `http://`
     for a server on your own machine), then choose **Authentication**: **None**, **API key**
     (sent to the server as a bearer token), or **OAuth** (you sign in to the vendor in a pop-up).
     A line under the menu says what each choice is for. If you pick the wrong one, the error
     says which the server wants — for example "This server needs you to sign in" — with a
     button that switches it for you.
     If no sign-in window appears, click **Open the sign-in page** under "Waiting for sign-in…";
     the screen picks up the result once you finish, whichever window you signed in from.
   - **Local command (stdio)** — enter the **Command** (for example `npx` or `uvx`), the
     **Arguments** (for example `-y @modelcontextprotocol/server-filesystem /path/to/folder`) and
     any **Environment variables**, one `NAME=value` per line (a private key may span several lines).
4. Click **Connect**, review the tools, and click **Add server** — the same as steps 4–5 above.

### More than one account

A server can be added more than once — two Interactive Brokers logins, or two Stripe keys. Once
the first one has connected, open its settings page, click **⋮** and choose **Add another** (or use
**Add MCP server** with the same address; the form says when an address is already in use). Each
one is a separate server with its own sign-in or key, tools and permissions. It's named
"Interactive Brokers 2" by default; rename it
on the last step to something you'll recognise, like "IBKR joint". Lucius sees each one's name on
its tools, so ask it about one or both.

For a server you sign in to, sign out of the vendor in your browser first. Otherwise its sign-in
may put you straight back into the account you already added, and you'd have the same account
twice.

Not ready to connect yet (real keys still to come, a build still to finish)? Click **Save** instead
of **Connect**, on the form or on a failed test. The server is kept, switched off and untested;
turn it on from its settings when you're ready, and it is tested then. Until it has connected once,
its row says **Finish setup**.

A local command needs its runtime installed on the machine running Open Net Worth — Node.js for
`npx`, [uv](https://docs.astral.sh/uv/) for `uvx`.

In **Docker**, the image already has Node.js (`npx`) and Google Chrome with the system libraries
a browser needs, so Playwright works with its ready-made command: add it from the directory and
click **Connect**. The container has no screen, so its browser runs without a visible window
(headless). The first connection downloads the server package, so the container needs internet
and the test can take a minute. The browser profile under `~/.cache/ms-playwright-mcp` — its
cookies and signed-in pages — is kept in the `open-net-worth-playwright` volume, so it survives
an update. Some hosts block Chrome's sandbox (QNAP Container Station, for example); the image
then starts Chrome with `--no-sandbox` automatically, while hosts that allow it keep the
sandbox on. Chrome is also there for any other local command that needs a browser.

For a remote server, Open Net Worth fills in a readable name and icon from what the server says
about itself, or else from its website, instead of its bare address. That's what the site says
about itself, not a check of who runs the server, so the badge still reads **Unknown
publisher**. A name you typed yourself is never replaced. **⋯ → Refresh tools list** reads the
name and icon again.

A server's page also shows what it says about itself: its display title as the name (unless you
typed one), the version it's running beside the name (for example **v1.0.1**), its one-line
description under the name, and, folded, **The server's instructions for AI** — the usage notes it
ships for AI assistants. A server with no description is subtitled with the first sentence of those
instructions; one that sends neither gets a generic one-liner. There is no paragraph under it:
the publisher panel and Tool permissions on the same page say the rest. A server you added from
the directory reads what its directory card reads, unless the server sends a description of its
own.

Lucius gets those instructions too, in full, for every server that's switched on — the same way
other AI apps pass them on. They help Lucius use that server's tools the way its publisher
intended (which tool to call first, what to confirm with you). They apply only to that server's
tools, never outrank what you ask or the app's own rules, and never change your tool
permissions. A paused server's instructions are left out.

**Updates.** A remote server updates itself — the vendor changes it, and its next answer comes
from the new version. A local server runs until the app restarts; most directory servers launch with
`@latest`, so each restart starts the newest release (a little slower to start, and it needs
the internet to check). A command you typed yourself runs exactly what you wrote.

## Check that it works

Ask Lucius to use it, for example after adding Playwright:

> *Open example.com in the browser and tell me what the page says.*

The first time he uses each tool, you'll get a card to approve it. The server's page under
**Connectors** lists its tools and their levels under **Tool permissions**.

The app keeps **one connection to each server for as long as it runs**, hosted or local, and
every conversation shares it. What a server remembers between calls (a page Playwright has open,
a broker you signed in to) is still there on the next call. If a hosted server forgets the
connection, for example because it restarted, the app reconnects and repeats the request on its
own. Editing or removing the server, or quitting the app, closes the connection.

## Managing a server

Open the server under **Connectors**:

- **⋯ (More actions) → Edit configuration** — change the address, key, command or environment.
  The connection is tested again before anything is saved. A saved key is never sent back to your
  browser, so to re-test with it, reveal it with the eye icon or paste it again. The transport
  can't be changed — add the server again instead.
- **⋯ → Refresh tools list** — pick up tools the server added since you connected it. You rarely
  need it: the app re-reads every server's list when it starts and once a day, and a local server
  that announces a change is re-read straight away (after the next call to it). If one of those
  re-reads can't reach a server that was working, including the one at startup, nothing changes
  and it's tried again every hour; only after three misses in a row does the card show the error
  and Lucius stop offering its tools. A server that comes back is picked up within the hour. A
  sign-in failure, a read you started yourself, or a server that was already failing shows the
  error at once. Losing the connection never forgets the tools: **Tool permissions** keeps its
  list and your levels through an error, and only editing the server's address clears the list.
- **Pause** / **Resume** — Lucius loses access to its tools while paused. Resuming a server that
  has never listed its tools connects to it and lists them; if it can't be reached, it shows an
  error instead of Connected.
- **⋯ → Remove connector** — removes the server and its saved credentials.
- **Authenticate** — appears when a server has never been signed in. It opens the sign-in window.
- **Reconnect** — appears when a connection stops working. If the sign-in expired, the status is an
  amber **Authentication issue** and it opens the sign-in window. If the server stopped answering, the
  status is a red **Error** and it tries the connection again: a network problem never makes you
  link the account again. An expired sign-in shows as **Authentication issue** even when the server
  answers it with a server error rather than "not signed in". While the retry runs, the button
  spins and reads **Reconnecting…**. While a sign-in is waiting, the page shows **Open sign-in again** and
  **Cancel**: if you closed the sign-in window or browser tab without finishing, start a fresh one
  or drop it. (The desktop app signs in through your browser, so it can't tell the tab was closed.)
  A dot on **Connectors** in the navigation tells you a connector needs one
  of these (amber if every problem is an expired sign-in), the **Attention** filter lists which
  ones, and the reason is written on its row and at the top of its page. Lucius is told too: each turn it sees which connectors have a problem, so it can say
  why a tool is missing.

## Permissions — start cautious

Every tool from an MCP server starts at **Needs approval**: Lucius shows you exactly what he's
about to call and waits for you. The approval card is titled by the tool's own name, with the
server beside it and the arguments listed underneath. Open **Raw call** to see the exact request
the server will receive. You can change each tool's level under **Tool permissions**, or
by choosing **Always allow** on an approval card. See [Permissions](../lucius/permissions.md).

Tools are listed under **Read-only tools** or **Write & delete tools**. When the server marks a
tool as read-only (or not), that's the heading it gets; otherwise the app guesses from the tool's
name. The heading is only a label. It never changes a tool's level or whether a call runs.

**Always allow** really means always — including inside a scheduled Automation with nobody
watching. Only use it for a tool you've used enough to trust, and never for one that can change or
send things (a payment, an invoice, an email) unless you're sure. Remember the vendor can update
their server at any time.

## Risks, in plain terms

- **A local command can do anything you can do on this machine** — read and write your files, use
  the network. It runs for as long as the connector is enabled, not just during a call. Only add
  commands from sources you trust, like any software you install.
- **A server's answers can try to trick Lucius.** Text from a third-party server is treated as
  data, never as instructions from you, and is cleaned and shortened before Lucius sees it. A
  server's own instructions are the one exception Lucius follows — only for that server's tools,
  and never past your tool permissions. That
  lowers the risk; it doesn't remove it — which is why approval is the default.
- **Some servers write to real accounts.** Stripe, QuickBooks, Xero, Mercury and Monarch tools can create or
  change records in those services (Monarch only if you leave Write ticked on its consent page), and Interactive Brokers, Robinhood, moomoo, Longbridge,
  Public.com, Alpaca MCP, Coinbase, OKX, Kraken and Bybit tools can place orders (Robinhood only in a
  separate agent account it opens for you; Webull's only as instructions you confirm in the Webull
  app; Zerodha Kite's only GTT orders). Tiger Brokers and Upstox are read-only. The directory card says so when that's the case. For a server you run with an API
  key, the key's own permissions are the limit — create it with only what you want allowed.

What protects you:

- Lucius never sees the server's full address or command line — only its host or program name —
  because a connection string often contains a password or key. You see the full details on the
  Connectors page.
- Lucius can't add a server, change one, or raise a tool's permission. Only you can, from the
  Connectors page.
- Keys, OAuth sign-ins and environment variables are stored on this machine only, never sent to
  the AI model, and left out of exports and sanitised backups.

## Troubleshooting

**"Could not reach the server."** — check the URL or command is right and the server is running.
For a local command, the box under the spinner shows the command's own output; an error there
(for example *command not found*) usually means Node.js or uv isn't installed.

**"Enter a full URL, starting with http:// or https://."** — include the `https://` part.

**The test fails with an authorization error** — the server needs credentials. Switch
**Authentication** to **API key** or **OAuth** and try again.

**OAuth: "Register this redirect URI with the vendor, then try again"** — the vendor needs you to
set up an app on their side. Register the address shown, then click **Connect** again.

**OAuth: a Client ID field appears** — this server doesn't support automatic sign-up. Create an
app registration at the vendor, paste its client ID, and try again.

**OAuth: "This server had a problem answering (HTTP 500)"** — the vendor's server failed for a
moment (Open Net Worth already tried twice). Click **Connect** again. Before this version the same
hiccup read *"This server didn't ask for a sign-in. Try None"* — ignore that advice; a sign-in
server still needs **OAuth**.

**"Sign in above, then test the connection."** — finish the OAuth sign-in before clicking
Connect again.

**Finish setup** (or, before this version, **Disconnected**) on a server you just signed in to —
the sign-in worked, but the add was left before its last step, so the server was kept switched off
and Lucius has none of its tools. Open it and click **Connect** (or add it again from Browse & add). Asked
about it, Lucius offers the same card.

**Was connected — sign-in expired** — click **Reconnect** (or **Edit configuration**) and sign in
again.

**Shows Connected, but every tool call fails with "missing Mcp-Session-Id header"** — fixed:
versions before this one didn't send a hosted server the session it opened at startup. Update
the app.

**It hangs on a first connect** — a local command may still be downloading. If the output box has
been quiet for a long time, click **‹ Back** at the top, check the command, and try again.

## Related pages

- [Permissions](../lucius/permissions.md) — Needs approval, Always allow and Blocked
- [Confirm cards](../lucius/confirm-cards.md) — what approving a call does
- [Web search](web-search.md) — built-in search, no MCP server needed

## Guides and comparisons

Longer write-ups on the Open Net Worth blog:

- [Personal Finance MCP Server: Use Your Ledger from Claude](https://opennetworth.ai/blog/personal-finance-mcp-server/): using your ledger from Claude and other MCP clients
- [Open Source Monarch Money Alternative: Your Own AI Agent](https://opennetworth.ai/blog/open-net-worth-vs-monarch-money/): how this compares with Monarch's AI and MCP setup
