---
title: Lucius reaches the owner where they chose, through one setting and one notify_user tool
status: Accepted
date: 2026-12-15
deciders: Claude agents (design and build on feat/notify-user) + repo owner
---

# Lucius reaches the owner where they chose, through one setting and one notify_user tool

## Context

The iPhone app can receive push notifications (ADR
`2026-12-09-iphone-push-goes-through-a-content-blind-relay-as-end-to-end-encrypted-payloads`), but
Lucius could not send one. His only message tools were `telegram_send_message`,
`webhook_send_message` and `email_send_message`, and the starter skills and Automation templates
named Telegram or webhook. Someone with only the iPhone app got no briefing on the phone; someone
with both got system notices twice, because `notify()` with no channels and `external_channels()`
reach every registered channel.

Price, watch and news alerts already had a per-kind channel choice (`notify_routes`, ADR
`2026-09-30-notification-channels-per-kind-and-per-alert`). Lucius's own messages had none.

An earlier shared `notify(channels=[...])` tool was retired because allowing it for one channel
allowed all of them: the permission was on the tool, the reach was in an argument.

Shipped Automations and skills hold wording that names Telegram, and the shipped "message me"
permission entry allows only the Telegram and webhook tools. Flags may only add data
(`docs/FEATURE_FLAGS.md`), so nothing stored may be rewritten while the flag lives.

## Decision

We will give Lucius one destination setting and one tool, behind flag `notify_user` (default off,
remove by 2027-04-01):

- **The setting** is a fourth `notify_routes` kind, `lucius`, stored with the other three and
  shown as the **Lucius & Automations** row in Settings → Intelligence → Alerts (on iOS, under
  Settings → Notifications). It is stored only once chosen. Never chosen: every connected channel,
  **email only when nothing else is connected**. Chosen: exactly that list; an empty list means
  in-app only; a channel connected later is not added. Unreadable: every registered channel, so a
  notice is never lost. Patching another kind leaves an unchosen `lucius` unchosen — the web sends
  only the row that changed, and the server merges.
- **The tool** is `notify_user(message, artifact_id?)`. It takes no channel. It writes one in-app
  row titled "Lucius" and sends to each chosen channel that is available. Its default permission
  is Ask, like the other send tools.
- **System notices** (approval needed, Automation results, capture outcomes) follow the same
  setting and keep their own titles.
- **Skills and Automations** say "notify the user" and never name a channel unless the owner did.
  `telegram_send_message` stays for "send this on Telegram".
- **A push is plain text** and names what a tap opens (`open`); a push never approves anything.

**Existing data.** While the flag lives, nothing stored is rewritten. Instead, an Automation's run
*reads* a shipped instruction text as the new wording, and the shipped "message me" permission as
including `notify_user`. Every Automation read (web, iOS, `list_automations`) shows that same
wording, and an editor that echoes it back unchanged stores nothing new. Switching the flag off and
on is therefore always safe. The web and iOS
templates keep today's wording until then. **When the flag is removed**, one Alembic migration
makes the read-time wording permanent, once, so a later edit or revoke is never undone:

- in every Automation's instructions, each shipped "message me" sentence is swapped for its new
  wording by the same sentence-level substitution the run reads (`notify_wording.instructions`),
  not by matching the whole text: the vest, coupon and commitment texts are built per item, and an
  owner who edited other parts but kept the shipped sentence must not be flipped back to Telegram
  when the flag goes;
- a permission entry that is exactly the shipped "message me" one also gets `notify_user`, and
  keeps the Telegram and webhook tools so a user's own wording keeps working;
- a commitment reminder still in its original wording moves from `notify` (a tool that no longer
  exists) to `notify_user`.

Starter skills move through the existing superseded-body mechanism, which skips edited copies.
The template copies in the web and iOS apps change at the same time.

## Consequences

### Positive
- The owner chooses once; a new channel (Android, Slack) joins by registering, with no skill change.
- An iPhone-only owner gets briefings on the phone; an owner with several channels stops getting
  duplicates once they choose.
- Allowing `notify_user` means "may message me where I chose" — it cannot widen to a channel the
  owner did not pick, unlike the retired `notify(channels=…)`.
- The flag off is exactly today's behaviour, and no stored row changes until the flag is removed.

### Negative
- Email is a fallback, not a default: an owner with both email and Telegram stops getting system
  notices by email until they tick it.
- An owner with Telegram and a webhook gets briefings on both until they choose (today: Telegram
  first).
- While the flag lives, an Automation's stored text differs from what it does and shows; the
  read-time mapping swaps only whole shipped sentences, word for word, so a user's own wording is
  never reinterpreted.
- The shipped "message me" permission covers `notify_user` even on Automations the owner edited.
  Accepted because it can only reach places they chose.
- A plain-text push loses a table's layout: each row becomes a line.

### Follow-ups
- iOS: the tap handler for `open`, the same choice under Settings → Notifications, and its own
  template copies.
- At flag removal: the Alembic data migration above, the starter-skill superseded bodies, and the
  web/iOS template wording.

## Amendment 2026-12-19: a message to a named channel is copied to the iPhone

Owners wrote "message me on Telegram" because there was no other way to say "tell me". Read
literally, those Automations would never reach the phone. So with the flag on, when Lucius calls
`telegram_send_message` or `webhook_send_message`, `owner_message.copy_to_phone` also pushes the
message, titled "Lucius", with an in-app row for the tap to open.

- The copy follows the `lucius` route: no phone connected, or iPhone left unticked, means no copy.
- The same words or the same report push once a turn, whichever tools sent them.
- The named channel still gets its message, and its result alone decides `ok`; the copy is reported
  as `copied_to_iphone` and can never fail the send.
- **Accepted:** allowing Telegram or the webhook now also covers the owner's own phone. Neither tool
  takes a recipient, so a copy reaches only the owner, in a place they chose.
- **Never `email_send_message`**, which can write to other people.
- Unticking Telegram does not stop an Automation whose own text names Telegram.

## Amendment 2026-12-19: one main choice that every alert follows

The owner asked why a per-kind setting was needed at all. Now `lucius` is the **main** choice, shown
first as **Where to reach me**, and price, watch and news alerts follow it unless given their own
channels. This replaces "shown as the Lucius & Automations row" above, and, with the flag on, the
rule of ADR `2026-09-30-notification-channels-per-kind-and-per-alert` that a price alert never
follows a setting.

- **`[]` was ambiguous:** the untouched default and "in-app only" are stored the same. A kind set
  while the flag is on is listed in `notify_routes.chosen`; patching it to `null` removes it. A
  price alert stores `follows`.
- **Accepted:** a kind or alert left with no channels before the flag follows, because a deliberate
  "in-app only" can't be told from the default. Its owner starts getting it outside the app and can
  set it back. Any channel already picked is kept exactly.
- **Nothing stored is rewritten,** and following is worked out on read, so turning the flag off
  restores today's routes. An alert created as a follower stores the channels it had that day.
- An iOS build from before this sends every kind on each switch; the config route ignores the
  untouched empty ones (`notify_routes.without_echoes`).
- **Removing the per-kind rows** was rejected: with two channels connected everything arrives twice,
  and one kind (news, say) could not be quieted without silencing the rest.

## Alternatives considered

- **Add `push_send_message` beside the other send tools** — rejected: the smallest change, but
  every skill still has to choose a channel, and the same work repeats for each new channel.
- **Make `telegram_send_message` also push, instead of a setting and `notify_user`** — rejected as
  the whole answer: the name would lie, and every later channel would need the same trick. Adopted
  beside them as a transition (amendment 2026-12-19).
- **Bring back `notify(channels=[...])`** — rejected: allowing it for one channel allowed all of
  them, the reason it was retired.
- **Email as a default channel** — rejected: anyone with email set up would start getting every
  briefing by email too.
- **Rewrite stored Automations now** — rejected: a flag may only add data, and turning it off would
  leave the rewritten text behind.

## Agent provenance

- **Decided by:** the orchestrating Claude agent, with the owner (design review); recorded by the
  Task 6 implementer agent.
- **Lane / branch:** `feat/notify-user`, worktree `.worktrees/notify-user`.
- **Alternatives weighed:** one setting + `notify_user` vs. `push_send_message` vs. Telegram also
  pushing vs. the retired `notify(channels=…)`.
- **Driving artifacts:** the owner-reviewed design spec of 2026-12-15 (a local, untracked note,
  `docs/superpowers/specs/2026-12-15-notify-user-design.md`);
  flag `notify_user` in `backend/core/feature_flags.py`; `backend/services/notify_routes.py`.
- **Why this way (one line):** a tool with no channel argument can only reach where the owner
  chose, so allowing it never grants more than they picked.
