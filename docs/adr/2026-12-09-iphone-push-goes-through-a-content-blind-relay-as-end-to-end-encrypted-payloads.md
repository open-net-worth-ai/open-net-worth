---
title: iPhone push goes through a content-blind relay as end-to-end encrypted payloads
status: Accepted
date: 2026-12-09
deciders: orchestrating agent (Claude) + repo owner (to ratify)
---

# iPhone push goes through a content-blind relay as end-to-end encrypted payloads

## Context

The iOS app (`open-net-worth-ios`, mobile PRD `docs/design/mobile/PRD.md`) plans push for v0.3:
approval cards and the daily briefing on the lock screen. The PRD left this open: "Needs an ADR
choosing a relay model."

The forces:

- **APNs keys belong to the app's publisher.** Apple accepts a push for our bundle id only when
  it is signed with our team's APNs key. A self-hosted server cannot hold that key, so every push
  from every instance has to go through a relay that we run.
- **The relay and Apple see the whole payload.** Anything in `aps.alert`, or in a custom key,
  is readable by the relay operator, by Apple, and by anyone who compromises either of them. The
  content is a person's finances: amounts, payees, account names, what Lucius wants to do.
- **The server is often unreachable from the phone.** Most owners reach their server over LAN
  or Tailscale. A "wake, then fetch" push fails whenever the phone is off that network, and a
  Notification Service Extension (NSE) gets about 30 seconds.
- **Payloads are small.** APNs caps an alert payload at 4 KB.
- **Approvals are the most sensitive surface.** The PRD's top risk is "the phone becomes the
  easiest way to move money". A push must never be a way to approve something, or to fake a
  request for approval.
- **Pairing already mints one credential per device on the server.** The QR pairing flow
  gives us a trusted moment to exchange keys with no third party in the path.

## Decision

We will send iPhone push notifications through an open-source relay that holds our APNs key and
**cannot read what it forwards**. Each notification's content is end-to-end encrypted from the
owner's server to the paired device:

1. **Keys come from pairing.** The device generates an X25519 keypair and keeps the private key
   in a Keychain access group shared with its NSE. Over the pairing channel it gives the server
   the public key, and it pins the server's own static X25519 push key. The relay never sees
   either key.
2. **The server seals, the relay forwards.** The server encrypts the notification with HPKE
   (RFC 9180, Auth mode: `DHKEM(X25519, HKDF-SHA256)`, `HKDF-SHA256`, `ChaCha20-Poly1305`),
   authenticated by its pinned key. It pads the plaintext to a fixed size bucket and posts only
   ciphertext to the relay. The relay wraps that ciphertext in an APNs payload whose visible
   alert is constant ("Open Net Worth — New notification") with `mutable-content: 1`.
3. **The device opens.** The NSE decrypts, checks the sender, replay and freshness, then
   replaces the title, body and thread. If any check fails, the constant generic text is shown.
   It never shows partial or unverified content.
4. **A push never approves.** In v0.3, actions on a notification only open the app at the card.
   The card is approved there through the normal authenticated path. The relay carries nothing
   from the phone to the server. Approving inline from the lock screen is a separate, later
   decision.
5. **The relay knows as little as possible.** It stores only
   `registration_id → (APNs token, hash(send_token))`, rate limits per registration, and keeps
   no payloads and no request logs beyond aggregate counters. Its code is public, so the claim
   can be checked.

The wire format and endpoints are in `docs/design/mobile/PUSH_RELAY.md`.

## Consequences

### Positive

- The relay operator (us), Apple, and anyone who breaches either of them cannot read
  notification content. This holds by construction, not by policy.
- Push works when the server is unreachable from the phone, because the content travels inside
  the push.
- A compromised relay cannot forge a notification. It does not have the server's static key, so
  the NSE rejects anything it makes up. It can only drop, delay or replay ciphertext, and the
  NSE rejects replays.
- No new trust is needed: the keys ride on the pairing that already exists.

### Negative

- **Metadata still leaks.** The relay and Apple see which device gets a push, when, how often,
  and the sending server's IP address. Padding hides the length, not the timing.
- **More moving parts.** We need an NSE, a shared Keychain group, HPKE on both sides, a relay
  service to run and keep up, and key lifecycle tied to device revoke.
- **Content is limited to what fits in about 3 KB after padding.** Anything larger must be a
  pointer the app fetches when it opens.
- **We are on the hook for an always-on service.** A relay outage silences every instance's
  push. Delivery is best effort and must never be the only way a fact reaches the owner.
- **Self-hosting the relay is partial.** An owner can run their own relay only with an app built
  under their own APNs key. That covers the source, not the App Store build.

### Follow-ups

- Relay service: repo, hosting, App Attest–gated registration, rate limits, abuse handling.
- Backend: a phone push notify channel (`services/connector_catalog.py`), the server's static
  push keypair (a `connector_secrets` row), per-device public key + relay registration stored
  with the device token, and a delete at the relay on device revoke or password change.
- Python HPKE: check `cryptography`'s support against `pyhpke`, and pin test vectors shared
  with the Swift side.
- iOS: NSE target, Keychain access group, replay window store, `UNNotificationAction`s that
  open the app.
- Product doc: what a notification on the lock screen can show, and what the relay can and
  cannot see.
- Ratify this ADR (status → Accepted) before the build starts. Done 2026-12-10: the owner
  asked for the build ("build the push notification server and relay").

## Alternatives considered

- **Plaintext push through our relay.** Rejected: the relay operator and Apple would see
  amounts and payees, contradicting the project's privacy stance.
- **Content-free "wake" push, then the NSE fetches from the server.** Rejected as the primary
  path: it fails whenever the phone cannot reach the server (most LAN/Tailscale setups). It
  stays an option for content too large for a payload.
- **Each owner brings their own APNs key.** Rejected for the App Store build, because APNs
  keys must match the app's team. It remains possible for someone who builds the app themselves.
- **Silent background push (`content-available`).** Rejected: iOS throttles and drops these,
  so they cannot be relied on for approvals.
- **Symmetric key shared at pairing instead of HPKE.** Rejected: it does not separate the
  server's sending identity from the device's ability to open, and it makes per-device revoke
  and rotation messier. HPKE Auth mode does both with standard primitives (CryptoKit on iOS 17).
- **Third-party push services (OneSignal, Firebase).** Rejected: another party that sees
  metadata, with no gain over our own small relay.

## Agent provenance

- **Decided by:** orchestrating Claude agent, at the owner's request ("push it to our iOS app
  while still not being able to know user's content")
- **Lane / branch:** `docs/push-relay-adr` (worktree `.worktrees/push-relay-adr`)
- **Alternatives weighed:** plaintext relay, wake-and-fetch, owner APNs key, silent push,
  symmetric key, third-party push service
- **Driving artifacts:** `docs/design/mobile/PRD.md` (v0.3 — push; "Recommended: an
  open-source, content-blind relay")
- **Why this way (one line):** encrypting to a key exchanged at pairing makes the relay blind
  by construction, and keeps push working when the server is unreachable.

## Implementation (2026-12-10)

Built behind flag `phone_push` (default off). Where the build differs from the follow-ups above:

- **Where the secrets live.** The server's static push key and each phone's `send_token` are one
  namespace row, `phone_push`, in `secret_config` (`db/phone_push_store.py`), not a
  `connector_secrets` row. A paired phone is not a connector: it has no settings form, no Move,
  no tools. `secret_config` is already SECRET and NON-RESTORABLE and checkpoint-excluded, so the
  key and tokens never reach a backup, a restore or Lucius's SQL.
- **The channel.** `services/phone_push/channel.py` registers `phone_push` on `core.channels`
  at import (as `in_app` does), so every fan-out to all channels reaches the paired phones. While
  the flag is on it is also one entry of `connectors.notifiable_channels()` (id `phone_push`,
  label "iPhone", available once a phone is paired), so price, watch and news alerts can pick it
  per kind like a connector channel; the web marks it not-addable, since pairing is on the phone.
- **HPKE.** `cryptography` has Base mode only, so Auth mode is built from the RFC's primitives in
  `services/phone_push/hpke.py`. It is pinned by a payload the iPhone's own tests open
  (`tests/test_phone_push.py::test_opens_the_payload_the_iphone_opens`).
- **Registration.** As the iPhone app was built: `POST /v1/challenge`, then
  `POST /v1/registrations` with an App Attest *attestation* (not an assertion) over
  `SHA256(challenge)`. `PUSH_RELAY.md` is updated to match.
- **Revocation.** A password change, reset or removal unpairs every phone, beside the MCP OAuth
  revoke (`db/auth_store._revoke_connected_apps`). The relay registration is left to lapse.
- **The relay.** `push_relay/` in this repo, its own deployable (FastAPI, SQLite, HTTP/2 to
  APNs); its README lists what it stores and sees. Default address `https://push.opennetworth.ai`.
  Its App Attest check is tested against synthetic chains only until it runs against a real
  device.
- **Not yet:** approval cards as push (`kind: approval`) and the daily briefing as its own kind;
  today every push is `kind: alert`.

## Amendment (2026-12-11): Private Cloud only for now

The owner limited push to Private Cloud until the relay is running and self-hosters have a way
to use it. `services.phone_push.service.enabled()` is now the flag AND `private_cloud()`, which
is true when the instance runs behind our gateway (`ONW_GATEWAY_TOKEN` set). A self-hosted
server answers `enabled: false, private_cloud_only: true`, and refuses pairing and test pushes
with a message naming Private Cloud
(`tests/test_phone_push.py::test_a_self_hosted_server_never_offers_push`).

## Amendment (2026-12-13): every instance, self-hosted included

The relay now runs at `push.opennetworth.ai` (onw-cloud#181), and a self-hosted server needs
nothing from us to use it: it sends with the send token its paired phone handed over, and the
relay already rate-limits per registration. So the 2026-12-11 limit is lifted:
`services.phone_push.service.enabled()` is the `phone_push` flag alone, on any instance.
`private_cloud_only` stays in the status response, always false, for apps that still read it
(`tests/test_phone_push.py::test_a_self_hosted_server_offers_push_with_the_flag_on`).
