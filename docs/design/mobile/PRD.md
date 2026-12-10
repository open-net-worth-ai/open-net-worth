# Mobile app (native iOS, chat-first): PRD

Date: 2026-11-19 · Status: APPROVED 2026-12-05 (decisions locked below) · Answers issue #162 ("Mobile app for
connecting to a deployed Open Net Worth server")

## Problem

Open Net Worth runs on the owner's own server. On a phone today the only way in is Safari: type
the address, sign in, and work inside a browser tab that iOS forgets about. There is no Home Screen
presence beyond a PWA, no Face ID, no share sheet, and no way to answer Lucius quickly.

The phone is where money actually happens — paying, receiving, being asked "can we afford this?" —
and Lucius can already do almost everything in the book through its tools. What is missing is a
fast, trustworthy way to reach Lucius from the phone.

Issue #162 asks for the minimum: connect an installed app to an existing server with a URL and a
token, keep the credential safely, and open the existing mobile experience.

## What others do (research, 2026-11-19)

| App | First connection | Credential | Remote reach | UI | Push |
|---|---|---|---|---|---|
| OpenClaw (official) | QR / setup code, then the owner approves the device; Bonjour on LAN | Per-device token with a scoped role, TLS pin; "Forget" wipes it | Tailscale Serve; plain `ws://` on LAN is forced to limited access | Hybrid: native chat + approvals, web view for admin screens | Their hosted relay (App Store build) or your own APNs key |
| Hermex (Hermes) | Address + dashboard username/password | Per-server sign-in | Tailscale, Cloudflare Tunnel + Access service token, NetBird | Native | Optional self-hostable relay that sees no content |
| hermes-ios | QR (`hermes mobile-pair`) or URL + token | Keychain | Tailscale / LAN | Native | Only with your own APNs key |
| Home Assistant | Discovery or URL, OAuth login, then device registration | Short access token + refresh token, per device | LAN or their paid cloud link | Native + web | Their own channel |

The pattern: **one credential per device, minted at pairing, revocable on the server**; QR is the
fastest path and a password login the most familiar; reachability is the user's job (Tailscale
first); push needs a relay because APNs keys belong to the app's publisher.

## Who it is for

A self-hoster who already runs an instance and has Lucius configured, and wants it in their pocket.
They may reach the server on home Wi-Fi, over Tailscale, or through a public HTTPS address (a
reverse proxy, Cloudflare Tunnel, or gateway mode). Or they run on **Private Cloud**, where they
have never seen their server's address and their book has no password of its own.

A stranger who just installed the server must be able to pair a phone without reading docs.

## Principles

1. **Lucius is the app.** The home screen is a conversation. Almost every read and write already
   exists as a tool; the app does not re-build them as screens.
2. **The server is the only source of truth.** The app computes no money. Every number it shows
   comes from an existing server endpoint, so it cannot disagree with the web app.
3. **One credential per device.** However the phone signs in, it ends up holding a token that
   belongs to that device alone and can be revoked alone. The app never stores the password.
4. **The approval card is the safety rail.** On a phone, money moves on a small screen, often
   half-attentive. Every write Lucius proposes shows exactly what will be stored before it is.
5. **Native where it earns it, web for the rest.** Chat and approvals are native. Every other
   screen is the existing mobile web UI inside the app.

## v0.1 scope

### M1. Connect to a server

The first screen offers, in this order: **Continue with Private Cloud**, **Scan QR code**, and a
**Connect your own server** link (address + password form). Four ways in, one result (a
per-device token, see M2):

1. **Continue with Private Cloud** — the app opens the portal's sign-in in
   `ASWebAuthenticationSession` (shares Safari's sign-in, so it is often one tap). The portal
   knows the person's book, has that book mint a device token, and returns it to the app's URL
   scheme with the address. The person never types an address or a password. Needs one new portal
   endpoint in `onw-cloud`; the book side may reuse its own OAuth server (flag `mcp_oauth`), which
   already approves a client through a signed-in gateway session. Every later call works through
   the gateway as it is: a request with `Authorization: Bearer` is forwarded with
   `X-Onw-Gateway-Auth: none` and the book checks the token (`onw_portal/gateway.py`).
   If the account has more than one book, the app asks which.
2. **QR code** — Settings → Devices → **Connect a phone** on the web app shows a QR holding the
   server address and a single-use setup code that expires in 10 minutes. Scanning it pairs the
   phone with no typing. On Private Cloud this page sits behind the portal session, so it works
   with no password — the fallback if #1 is unavailable.
3. **Address + password** — for a self-hosted server. The app calls the existing login, and the
   server mints a device token in the same step.
4. **Address + API token** — for power users, as #162 asks. It is exchanged for a device token
   at once; the API token itself is not kept.

Rules:

- HTTPS is required, except for a private LAN address, which is allowed with a visible
  "not encrypted" warning.
- An instance with no password set cannot be paired by password. The app says "Set a password in
  Settings → Security first", and offers QR.
- **Cloudflare Access is detected.** When the address answers with a redirect to
  `*.cloudflareaccess.com`, the app shows a sheet, "Behind Cloudflare Access", with **Sign in with
  Cloudflare** first: the Access login opens in an in-app browser sheet, the app keeps the
  `CF_Authorization` cookie (Keychain) and sends it with every request; when it expires, the same
  sheet returns — only the Access session renews, never the book's sign-in. **Use a service
  token** is the alternative, for people who want no expiring logins.
- **Custom headers** per server (Connect your own server → **Headers**; name + value, Keychain)
  carry a Cloudflare service token (`CF-Access-Client-Id` / `CF-Access-Client-Secret`) and other
  proxies' headers. **Never the gateway token**: `X-Onw-Gateway-Token` signs in anyone who can
  reach the port, so it stays inside the proxy and never goes on a phone.
- A proxy that uses HTTP Basic auth also needs `Authorization`, which the device token uses. The
  app detects the clash (a 401 with `WWW-Authenticate: Basic`) and says so, rather than failing.
- Clear errors, each with a next step: server unreachable, not an Open Net Worth server, wrong
  password, too many attempts (the existing 429), token revoked, incompatible server version.
- The setup code and tokens never appear in a URL — they travel in request bodies or headers.

### M2. Device tokens (the one backend addition)

- A new table of devices: name ("Tai's iPhone"), created, last seen, a hash of the token.
- Settings → Devices lists them; **Revoke** ends one device's access immediately.
- A device token authenticates like a session (not like the API token): it acts as the person who
  paired it, ready for household mode's per-person identity (ADR
  `2026-11-18-every-request-acts-as-a-person-and-access-is-one-policy-function`).
- **Changing the password revokes every device token**, with a warning in the change-password
  dialog. It is the one "kick everyone out" lever. On Private Cloud there is no password: the
  portal's **Sign out everywhere** revokes the book's device tokens instead (one call from the
  portal to the book).
- A device token is not a "fresh sign-in": the Terminal and other gates that require one stay
  closed to it.

### M3. App lock and credential storage

- Token, custom headers and any Cloudflare Access cookie live in the iOS Keychain (this device only, not iCloud-synced).
- Face ID / passcode lock on open and after N minutes in the background (default 5).
- The app switcher shows a blurred snapshot, never the book.
- **Disconnect** clears everything for that server and revokes the device token on the server if
  it is reachable.

### M4. Lucius chat — the home screen

- **Streaming replies** with tool calls shown as they run, reusing `POST /api/chat` and
  `GET /api/sessions/{id}/live`.
- **Turns survive the app closing.** Turns are server-owned (`ai/turns.py`); reopening re-attaches
  and replays the turn so far.
- **Conversation list** with unread state from the server (`last_read_at`), so reading on the
  phone clears the desktop too.
- **Attachments**: photo (camera or library) and files, through the existing upload path. Private
  documents stay private (the server already refuses them to the model).
- **Dictation** through the system keyboard.
- **Stop** a running turn.
- Inline visuals Lucius renders on the web (`show_visual`) render in the app too, at least as an
  image.

### M5. Native approval cards

- Every gated tool call shows a native card: what will be written, in plain words, with the exact
  rows from the server's preview. Answers: **Approve**, **Deny**, **Always allow** (the three
  answers of `permissions_v2`), resolved through `POST /api/chat/{id}/resolve`.
- An approval inbox: cards waiting across all conversations, with a badge on open.
- A conversation started on the phone defaults to the **Ask** approval mode for writes. The phone
  never defaults to "allow everything", whatever the web default is.

### M6. Glance header

- Above the chat: **net worth** and **Ready to Assign**, read from the existing endpoints
  (`GET /api/net-worth` and the budget view). No model call, so the first look is instant.
- Tap a figure to open its full screen in the web view (M7).
- Shows "as of 10:42" when it is a cached value.

### M7. Full app in a web view

- **Open full app** shows the existing mobile web UI inside the app, signed in with the device's
  credential. The device token is exchanged for a session cookie by a POST, never through a URL.
- This is how the phone reaches human-only screens (connector setup, secrets, password, permission
  settings, Private switches) and stays useful when no AI provider is configured or the key has
  expired.
- Links that leave the server open in Safari, not in the web view.

### M8. Offline

- The last conversations and the glance header are cached and readable offline, clearly marked.
- Sending while offline is refused with a plain message. (A capture outbox is v0.2.)

## Out of scope for v0.1

- Push notifications, lock-screen approvals, the daily briefing as a notification (needs a relay
  decision — see Later).
- Native screens for budget, accounts, transactions, investments.
- Widgets, Siri / App Intents, the share sheet, Action Button capture.
- Voice calls with Lucius.
- iPad- and Mac-specific layouts (the iPhone layout runs there, unoptimized).
- Android.
- Several servers at once (one paired server; switching means disconnecting).

## Later (not v0.1)

- **v0.2 — capture and glanceability:** quick capture from a widget, Siri, the Action Button and
  the share sheet → `POST /api/capture`, with a small outbox (capped, expiring) for offline;
  Home Screen widgets for net worth and Ready to Assign.
- **v0.3 — push:** approvals and the daily briefing on the lock screen. Needs an ADR choosing a
  relay model. Recommended: an open-source, content-blind relay — the push carries "Lucius needs
  an answer", never an amount, a payee or a name. Accepted and built (flag `phone_push`): ADR
  `2026-12-09-iphone-push-goes-through-a-content-blind-relay-as-end-to-end-encrypted-payloads`
  (content is end-to-end encrypted to the device, so it can be shown and the relay stays blind);
  protocol sketch in [`PUSH_RELAY.md`](PUSH_RELAY.md).
- **Later:** voice calls (the server already resolves spoken approvals, `voice/cards.py`); native
  screens only where the web view is clearly worse; multiple servers; household-aware pairing
  (each partner's phone is that partner).

## Decisions (locked 2026-12-05)

1. **Repo layout:** a separate repo, `open-net-worth-ios` (sibling of this checkout). The backend
   half (device tokens, Settings → Devices, the web-session exchange) lands in this repo.
2. **Distribution:** TestFlight first, App Store later. App Store review uses the public demo.
3. **Minimum iOS:** 17 (Observation framework, modern SwiftUI).
4. **Background lock timeout default:** 5 minutes.
5. **Password change revokes all devices:** yes, with a warning in the change-password dialog. On Private
   Cloud, the portal's **Sign out everywhere** does the same.

## Risks

- **The phone becomes the easiest way to move money.** Mitigation: Ask mode by default on the
  phone, exact-row approval cards, Face ID, per-device revoke.
- **Password login over the internet** with no second factor. Mitigation: HTTPS required off-LAN,
  the existing 5-failures/15-min limit, password change revokes devices. 2FA is a separate item.
- **Server and app versions drift.** Mitigation: the app reads the server version at connect and
  says plainly when it needs a newer server; it degrades to the web view rather than breaking.
- **WebView session handling** is the fiddliest part (cookie injection, expiry, sign-out sync).
  Mitigation: one exchange endpoint, and the web view signs out when the device is disconnected.
- **Model cost/latency for looking at numbers.** Mitigation: the glance header reads server
  numbers without a model call.

## Success

- A new user pairs a phone in under a minute by QR, or two by password, with no docs.
- Asking Lucius a question and approving a write takes fewer taps than the web app on a phone.
- Revoking a device in Settings stops that phone on its next request.
- Every number the app shows matches the web app at the same moment.
- No credential is ever in a URL, a log, or a backup.

## Docs to write with the build

- `docs/product/getting-started/` — "Use Open Net Worth on your iPhone": pairing, reaching your
  server (Tailscale, Cloudflare Tunnel, LAN), Face ID, disconnecting.
- `docs/product/operations/` — Settings → Devices and revoking a phone.
- `docs/docs-map.json` — map `ios/**` and the device routes to those pages.
- An ADR for per-device tokens (how they authenticate, what a password change does, what they
  are not allowed to do).
