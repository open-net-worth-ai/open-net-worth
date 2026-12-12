---
title: Private Cloud MCP OAuth consent is the portal session, freshly confirmed
status: Accepted
date: 2026-12-11
deciders: repo owner + Claude
---

# Private Cloud MCP OAuth consent is the portal session, freshly confirmed

## Context

ADR 2026-11-16 turned the inbound MCP OAuth server off in gateway mode ("Gateway (Private Cloud)
support is a follow-up"): consent there is a password typed per request, a Private Cloud owner signs
in at the portal and may have no app password, and claude.ai / ChatGPT can never send the gateway
token or a portal cookie. Private Cloud owners were left with the API token only.

## Decision

Under flag `mcp_oauth`, a gateway instance runs the same OAuth server:

- **Consent authority** is `gateway_authenticated` AND `X-Onw-Session-Started` within 10 minutes
  (`authorize.portal_signed_in`) — the window of the password cookie it replaces, not the Terminal's
  two hours, so a stale portal tab cannot approve a link an attacker started. Otherwise the consent
  API answers `401 {"code": "fresh_session_required"}` and the page sends the owner through
  `/_gateway/refresh`, the Terminal's fresh sign-in. `POST /api/oauth/consent/sign-in` is a 404.
- **Availability** skips `no_password`, `auth_disabled`, `loopback_trusted` (a pass-through request is
  never loopback and never opened by the stored switches) and keeps `demo` and `desktop`. The public
  address is `ONW_PUBLIC_URL` only; a stored value is ignored and cannot be edited.
- **Proxy contract**: OAuth discovery, token, revoke and `/mcp` reach the app as `none`; authorize,
  the consent page and `/api/oauth/consent*` as `session`; every request still carries the gateway
  token, so the gateway's "token on every request" rule is untouched.
- **Rate limits** key on `X-Onw-Client-Ip` (a literal IP, believed on any token-valid request) so one
  caller does not exhaust the proxy's shared address.

## Consequences

- No second flag: `mcp_oauth` alone turns it on, gateway or not. Self-host, demo and desktop paths are not touched.
- Consent phishing is narrowed as before (request id, 10-minute window, read-only default, notice,
  Revoke) with the portal re-confirmation standing in for the typed password.
- The proxy must route the two path groups above and may send `X-Onw-Client-Ip`; without it callers
  share the proxy's rate-limit bucket.
- DCR is still a follow-up.
