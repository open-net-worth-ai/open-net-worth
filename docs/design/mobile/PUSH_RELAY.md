# iPhone push relay: protocol sketch (v1, draft)

Status: **v1, built** (flag `phone_push`; relay in `push_relay/`) for ADR
`2026-12-09-iphone-push-goes-through-a-content-blind-relay-as-end-to-end-encrypted-payloads`.
The ADR is Accepted; this is the wire format the iPhone app and the relay speak.

## Parties

```
owner's server ──(HPKE ciphertext)──► push relay ──(APNs)──► Apple ──► iPhone NSE ──► lock screen
      ▲                                     ▲                                    │
      └──── pairing (QR, LAN/Tailscale) ────┼────────────── registration ────────┘
                                            └── App Attest
```

| Party | Holds | Sees |
|---|---|---|
| Owner's server | its static push keypair; each device's public key, `registration_id`, `send_token` | everything (it wrote the content) |
| Relay | APNs key; `registration_id → APNs token, hash(send_token)` | ciphertext, timing, sending IP |
| Apple | — | the APNs payload (ciphertext + constant alert), timing |
| Device (app + NSE) | its private key; the server's pinned public key | everything (after decrypting) |

## 1. Pairing (extends the existing QR flow)

1. The device generates `device_sk`/`device_pk` (X25519, CryptoKit `Curve25519.KeyAgreement`).
   `device_sk` goes into the Keychain, in the app's App Group access group,
   `kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly` (the NSE must read it while the phone is
   locked).
2. The device registers with the relay. Steps 2–3 run again whenever the APNs token changes:
   ```
   POST /v1/challenge  {}
   → 200 { "challenge": "<random, single use, 5 minutes>" }

   POST /v1/registrations
   { "apns_token": "<hex>", "environment": "production|sandbox",
     "app_attest": { "key_id": "<b64>", "attestation": "<b64 attestation object>",
                     "challenge": "<the challenge>" } }
   → 201 { "registration_id": "reg_<26 base32>", "send_token": "<32 random bytes, b64url>" }
   ```
   The attestation is made over `SHA256(challenge)`. The relay checks it against Apple's App
   Attestation root, the App ID and the declared environment, so only our app can register. It stores
   `sha256(send_token)`, never the token itself.
3. Over the authenticated device channel (`POST /api/phone-push/devices`), the device gives its
   own server `{ registration_id, device_pk (hex), send_token, name }`. The server returns `server_pk` (its static
   push public key), which the device pins.

The relay never learns which server a registration belongs to until that server first sends.

## 2. Sending

### Plaintext (server side, before sealing)

```json
{
  "v": 1,
  "kind": "approval" | "briefing" | "alert",
  "title": "Lucius needs an answer",
  "body": "Add 3 transactions to ACME Checking?",
  "thread": "session_<id>",
  "open": { "screen": "conversation", "session_id": "..." },
  "seq": 1842,
  "ts": "2026-12-09T08:00:00Z"
}
```

- `seq` increases per device. `ts` is the server's UTC clock.
- `open` (optional, flag `notify_user`) names what a tap opens. Every value is a string, and it
  is exactly one of:

  | `open` | A tap opens |
  |---|---|
  | `{ "screen": "message", "signal_id": "...", "session_id": "..." }` (`session_id` optional) | The in-app message, read with `GET /api/notification-log/{signal_id}`; its report when it has one that still exists |
  | `{ "screen": "conversation", "session_id": "..." }` | That conversation with Lucius |
  | `{ "screen": "story", "story_id": "..." }` | That Intelligence story |
  | `{ "screen": "intelligence" }` | Intelligence |
  | `{ "screen": "commitment", "commitment_id": "..." }` | That commitment |
  | `{ "screen": "account", "account_id": "..." }` | That account's page |

  A push whose id would be empty carries no `open`, and opens the app as before. An app that
  does not know a `screen` opens the app.
- With flag `notify_user` on, `body` is plain text: markdown marks are removed, a link keeps
  only its words, a list item starts with "•", a table row becomes one line, and a first line
  that only repeats `title` is dropped.
- The body is cut to fit, then serialized and **padded to the next bucket of 512, 1024 or
  2048 bytes**, which hides which `kind` it is.

### Sealing

HPKE (RFC 9180), **Auth mode**, `DHKEM(X25519, HKDF-SHA256)`, `HKDF-SHA256`, `ChaCha20-Poly1305`:

```
info = "onw-push-v1" || registration_id
(enc, ct) = SealAuth(pkR = device_pk, skS = server_sk, info, aad = "", pt = padded_plaintext)
```

### Server → relay

```
POST /v1/push
Authorization: Bearer <send_token>
{ "registration_id": "reg_...", "payload": "<b64url(enc || ct)>", "priority": 10 | 5 }
→ 202 | 404 (registration gone: server drops it) | 429 (rate limited)
```

There is no `collapse_id`, `thread-id` or category from the server. Each would be plaintext
metadata.

### Relay → APNs

```json
{
  "aps": {
    "alert": { "title": "Open Net Worth", "body": "New notification" },
    "mutable-content": 1,
    "sound": "default"
  },
  "e": "<b64url(enc || ct)>",
  "v": 1
}
```

`apns-push-type: alert`, `apns-priority` passed through, `apns-expiration` set to 24h.

## 3. Receiving (NSE)

1. Read `e`, split `enc`/`ct`, and `OpenAuth` with `device_sk` + pinned `server_pk`. A failure
   leaves the generic alert in place.
2. Unpad and parse. Reject `v != 1`, `ts` older than 7 days, or a `seq` already in the
   last-256 seen set (kept in the App Group container).
3. Set `title`, `body`, `threadIdentifier` and `categoryIdentifier` (by `kind`) and put `open` in
   `userInfo`.
4. Notification actions only **open the app** (`.foreground`) at `open`. The app then shows
   the card and resolves it through the normal authenticated path. Nothing is approved from the
   notification itself.

## 4. Lifecycle

| Event | Action |
|---|---|
| APNs token changes | Device re-registers (§1.2) and updates its server (§1.3) |
| Device revoked / password changed | Server deletes its record and calls `DELETE /v1/registrations/{id}` with the `send_token` |
| App deleted | APNs returns 410 to the relay, which deletes the registration; the server's next send gets 404 and drops it |
| Server push key rotated | Re-pair (v1 has no in-band rotation) |

## 5. Relay rules

- No payload storage and no request logs. Only aggregate counters (sends, 4xx, 5xx).
- Rate limit per registration (start at 120/hour, burst 20) and per source IP.
- `registration_id` and `send_token` are random. No user, email or instance id anywhere.
- The relay is open source. A self-hoster who builds the app under their own team can point it
  at their own relay.

## What is still visible

The relay and Apple see device ↔ time ↔ sending IP. Padding hides length. Neither of them can
read the content or forge it.

## Open questions for the iOS side

- Is an App Group + shared Keychain group acceptable for the current target layout?
- Is App Attest enough to gate registration, or do we also need a pairing-signed token?
- Should the 7-day `ts` window be shorter for `approval` (cards expire anyway)?
- Should the plaintext carry localized strings, or a key the app localizes (fewer bytes, and it
  follows the device language)?
