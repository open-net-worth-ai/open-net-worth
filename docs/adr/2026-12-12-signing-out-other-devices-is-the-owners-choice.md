---
title: Signing out other devices is the owner's choice, and needs no new password
status: Accepted
date: 2026-12-12
deciders: repo owner + Claude
---

# Signing out other devices is the owner's choice, and needs no new password

## Context

A password change always rotated the session signing key (RFC P3-AUTH §10), so it was also the
only way to sign other devices out. Two things followed: an owner who simply wanted a new password
was signed out everywhere, and an owner who lost a phone had to invent a new password to cut it off.

## Decision

- `POST /api/auth/change-password` takes `sign_out_others` (default **true**). True is the old
  behaviour (`AuthStore.replace_password`: new key, connected apps and paired phones revoked).
  False writes the hash only (`AuthStore.change_password_keeping_sessions`): every session,
  connected app and paired phone stays. The first password ever set always rotates.
- `POST /api/auth/sign-out-others` rotates the signing key (`AuthStore.rotate_session_key`),
  revokes open phone-setup links and re-issues the caller's cookie, password unchanged. It needs
  a signed-in caller and `X-Requested-With` (the same CSRF guard as the other auth writes), and
  is refused with 409 when no password is set. API tokens and Private Cloud's gateway sign-in are
  not sessions and are untouched. Locked in the public demo.
- Clients default the switch ON: most people change a password because someone else may have it.
- The device making the change stays signed in either way: the server re-issues its cookie, and
  the iPhone app signs straight back in with the new password.

## Consequences

Amends ADR `2026-11-16-hosted-ai-apps-connect-to-mcp-through-the-apps-own-oauth-server` only in
that a password change with the switch off no longer revokes connected apps: the owner chose to
keep every sign-in. Tests: `tests/test_auth.py` (keep/sign-out on change, sign-out-others).
