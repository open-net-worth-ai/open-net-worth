---
title: Ticker logos are fetched one at a time from our own host
status: Accepted
date: 2026-12-15
deciders: repo owner (source, default, per-logo fetch), Claude agent (the rest)
---

# Ticker logos are fetched one at a time from our own host

## Context

Holdings showed a colour dot or a ticker's letters. The owner wanted company logos on the web and in
the iPhone widgets. The page's CSP allows same-origin images only, a ticker symbol is not unique
across exchanges, and a book's list of tickers is private.

## Decision

1. **We host the files.** The `open-net-worth-logos` repo (`build.py`) converts a checkout of
   [nvstly/icons](https://github.com/nvstly/icons) to 96px WebP for `https://logos.opennetworth.ai/v2/`.
   The artwork is never committed here. The credit and the licence file are published beside it.
   Cloudflare serves the folder as static assets. The same repo holds our own artwork, which wins
   where both have one.
2. **The app server fetches one logo on first need and keeps it** (`services/ticker_logos.py`).
   Browsers and phones ask only their own server (`GET /api/instruments/{id}/logo`), so the CSP is
   unchanged and the logo host sees a server's address and a ticker, never a person's device. A
   kept logo is not fetched again; a new set gets a new version path. A missing logo is asked about
   again after a day, and a failing host is left alone for ten minutes.
3. **On by default, with a lasting switch** (Settings → Appearance, `company_logos_enabled`). Off
   also stops every request to the logo host.
4. **No logo rather than a wrong one.** The set is keyed by bare US ticker, so only a US listing
   priced by Yahoo in USD, or a coin, is looked up there. A fund or a share listed elsewhere is asked
   for by its exact Yahoo symbol under `listings/`, which holds only artwork we drew or added. A new
   one needs an upload, not an app release.
5. **Anything without a logo shows its ticker on a colour** fixed by that ticker, most funds included
   (the company set has no ETFs). Gold funds wear gold bars we drew. The web (`TickerLogo.tsx`) and the widgets (`TickerBadgeRule`) share the
   letters and colours.
6. **The server's image is the finished tile**, background included, so the web and the widgets only
   round and outline it. There is one per theme (`?theme=light|dark`): a white tile on light screens
   and a dark one on dark screens. Where part of a logo would be lost on its tile, a one-colour mark
   is redrawn in black or white, and any other logo keeps the other tile (`build.choose`).
7. **The iPhone widgets keep their own files.** A widget can't load an image while it draws, so its
   timeline fetches them into the App Group for 30 days. Sign-out and the switch clear them.

## Licence

The stock logos are published under CC BY-NC-SA 4.0 (© 2021 Trade Hub Development); the coin folder
has no licence file. The non-commercial term may not cover a project with a paid hosted service. The
owner knows this, chose to start with this set, and will ask for written permission. If it is
refused, take the files off the host and publish another set under a new version; `_VERSION` and
the logo repo are the only places that know the source. Servers keep what they already fetched
until the version changes. The logos themselves are their companies' trademarks.

## Alternatives considered

- **Every server downloads the whole pack.** Rejected by the owner: over 5,000 files for a book that
  holds a dozen.
- **Browsers load from the logo host directly.** It would open the CSP and show each device's
  address and holdings to the host.
- **Logo.dev.** Its terms don't allow keeping images served from its CDN.

- **Our own index badges ("500", "STI", a globe).** Built, then dropped by the owner: the ticker is
  clearer than a symbol that has to be explained.
- **Fund issuers' logos (Vanguard, iShares).** More third-party artwork, and every fund of one issuer
  would look the same.

## Agent provenance

- **Decided by:** repo owner and Claude agent
- **Lane / branch:** `feat/ticker-logos` (here and in the iPhone app's repository)
