# Open Net Worth push relay

Apple delivers a push to our iPhone app only when it is signed with our team's APNs key, so a
self-hosted Open Net Worth server cannot call APNs itself. It sends through this relay instead.
The relay is **content-blind**: the server seals every notification (HPKE) to the phone's key
before it leaves, and the relay only wraps the ciphertext in an APNs payload with constant
visible text. Design: `docs/design/mobile/PUSH_RELAY.md` and the push-relay ADR.

This folder is a separate deployable. It is not part of the main app's wheel, packaging or
import-linter contracts.

## What it stores, and what it can see

| | |
|---|---|
| Stored per registration | `registration_id`, APNs device token, `sandbox`/`production`, `sha256(send_token)`, creation time |
| Stored briefly | a hash of each open challenge (5 minutes, single use) |
| Never stored | the send token itself, payloads, anything about the sending server, request logs |
| Sees while a push passes through | ciphertext (opaque), its size (up to 2900 bytes), timing, the sending IP |
| Cannot do | read or forge content: it has no HPKE key |

Logs carry no token, payload, device token or registration id: only startup, attestation refusal
reason codes and APNs status codes. `/healthz` returns aggregate counters since boot and the
registration count, nothing else. Source IPs and registration ids exist only in the in-memory
rate limiter. Request logging is off, so run uvicorn with `--no-access-log` (the Docker command
does).

## API

| Call | Result |
|---|---|
| `POST /v1/challenge` `{}` | `{"challenge"}`, single use, valid 5 minutes |
| `POST /v1/registrations` `{apns_token, environment, app_attest: {key_id, attestation, challenge}}` | 201 `{registration_id, send_token}`; 400 bad body or challenge; 403 attestation refused |
| `POST /v1/push` (Bearer send token) `{registration_id, payload, priority: 10\|5}` | 202 sent; 400 malformed or payload over 2900 bytes decoded; 404 unknown registration or wrong token (indistinguishable), also when Apple reports the device gone (the registration is deleted); 429 rate limited; 502 APNs failure |
| `DELETE /v1/registrations/{id}` (Bearer send token) | 204; 404 as above |
| `GET /healthz` | 200, aggregate counters |

Errors are `{"error": "<code>"}`. A missing or non-Bearer `Authorization` header is 401.

Rate limits: per registration 120/hour with burst 20 (charged only after the token checks out,
so a stranger cannot drain someone's bucket); per source IP 600/hour burst 60 on push/delete and
60/hour burst 10 on challenge/registration. All configurable.

## App Attest

Registration is accepted only from our app on a genuine device, verified per Apple's
"Validating apps that connect to your server": chain to the Apple App Attestation Root CA, nonce
`SHA256(authData || SHA256(challenge))` in the leaf extension `1.2.840.113635.100.8.2`, key id
equals `SHA256` of the leaf's public key, RP id hash equals `SHA256("<team>.<bundle>")`, sign
count 0, AAGUID matching the declared environment, credential id equal to the key id. The
receipt is not evaluated.

**The Apple root certificate is not bundled.** Download
`https://www.apple.com/certificateauthority/Apple_App_Attestation_Root_CA.pem`, check its
fingerprint against Apple's published value, and point `RELAY_ATTEST_ROOT_CA_PATH` at it. The relay
refuses to start without it.

## Configuration (environment only)

| Variable | Default | |
|---|---|---|
| `RELAY_APNS_KEY_PATH` | required | the `.p8` APNs auth key |
| `RELAY_APNS_KEY_ID` | required | its key id |
| `RELAY_ATTEST_ROOT_CA_PATH` | required | Apple App Attestation Root CA, PEM |
| `RELAY_TEAM_ID` | `5XC4J7HSAC` | Apple team id (APNs `iss`, App Attest app id) |
| `RELAY_BUNDLE_ID` | `ai.opennetworth.ios` | also the `apns-topic` |
| `RELAY_DB_PATH` | `/data/relay.db` | SQLite file |
| `RELAY_REGISTRATION_RATE_PER_HOUR` / `RELAY_REGISTRATION_BURST` | 120 / 20 | per registration |
| `RELAY_IP_PUSH_RATE_PER_HOUR` / `RELAY_IP_PUSH_BURST` | 600 / 60 | per source IP, push and delete |
| `RELAY_IP_REGISTER_RATE_PER_HOUR` / `RELAY_IP_REGISTER_BURST` | 60 / 10 | per source IP, challenge and registration |
| `RELAY_TRUSTED_PROXY_HOPS` | 0 | behind N reverse proxies, take the source IP from `X-Forwarded-For` (Nth from the right); 0 ignores the header |

A self-hoster who builds the app under their own team sets their own team id, bundle id, key and
points their build at their own relay.

## Run

```bash
pip3 install -r push_relay/requirements.txt
cd push_relay
RELAY_APNS_KEY_PATH=... RELAY_APNS_KEY_ID=... RELAY_ATTEST_ROOT_CA_PATH=... RELAY_DB_PATH=./relay.db \
  uvicorn onw_relay.main:create_app_from_env --factory --port 8080 --no-access-log
```

Put TLS in front of it. Run a single process: rate-limit buckets and counters are in memory.

### Docker

```bash
docker build -t onw-push-relay push_relay
docker run -d --name onw-push-relay -p 8080:8080 \
  -v relay-data:/data -v /secure/keys:/keys:ro \
  -e RELAY_APNS_KEY_PATH=/keys/AuthKey.p8 -e RELAY_APNS_KEY_ID=ABC123DEFG \
  -e RELAY_ATTEST_ROOT_CA_PATH=/keys/Apple_App_Attestation_Root_CA.pem \
  onw-push-relay
```

## Tests

```bash
pip3 install -r push_relay/requirements.txt pytest
python3 -m pytest push_relay/tests -q
```

All offline: App Attest is tested against a synthetic CA chain generated in the test, and APNs
against an injected sender or `httpx.MockTransport`.
