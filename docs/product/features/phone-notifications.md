---
title: Notifications on your iPhone
description: Get Open Net Worth's notifications on your iPhone's Lock Screen, end-to-end encrypted so the push relay and Apple can't read them.
category: features
order: 155
audience: [user, operator]
status: beta
related: [features/settings, features/phone-shortcuts, operations/security-and-privacy]
keywords: [iphone, ios, push, notifications, lock screen, relay, apns, encrypted, end-to-end]
---

# Notifications on your iPhone

The Open Net Worth iPhone app can show your notifications on the Lock Screen. Each one is
encrypted on your instance for that phone alone. The push relay and Apple carry it without being
able to read it.

Notifications on your iPhone are available on **Private Cloud** for now. A server you run
yourself doesn't offer them yet, even with the flag on: the push relay is ours and signs with
our Apple developer account.

## Turn it on

1. On your instance, turn on **Settings → Developer → Experimental → Notifications on your
   iPhone** (flag `phone_push`). The iPhone app can also do this for you: **Settings →
   Notifications → Turn on for your server**.
2. In the iPhone app, open **Settings → Notifications** and switch on **Push notifications**.
   iOS asks to allow notifications; say yes.
3. Tap **Send a test notification**. It should arrive within a few seconds.

## What reaches the phone

- **Automation results and "Lucius needs your approval" notices.** These go to every channel
  you have, so they reach a paired phone as soon as it's paired.
- **Price, watch and news alerts.** These go only to the channels you pick for each kind. Once a
  phone is paired, **iPhone** appears in that list (Settings → Intelligence → Alerts, and on each
  price alert). Tick it to get those alerts on the phone.

*Experimental: with **Lucius reaches you where you choose** on (**Settings → Developer →
Experimental**, flag `notify_user`), you choose once, on the **Where to reach me** row of
**Settings → Intelligence → Alerts**. Lucius's messages, briefings and reports,
Automation results, reminders, "Lucius needs your approval" notices and notices that an app
connected or disconnected go only to the channels ticked there, iPhone included. Until you tick anything, they go to every connected channel, and
to email only when nothing else is connected. Unticking every channel keeps them in the app only.
Price, watch and news alerts go to the same places, so a paired phone gets them without ticking
anything. A kind or a price alert you gave its own channels keeps them. One that had none ticked
before now follows: to keep it in the app only, tick a channel on its row and untick it again.*

*With it on, when Lucius sends a message to Telegram or a webhook because your Automation says so,
your iPhone gets a copy too, as long as iPhone is one of the places he reaches you. The same message
sent to both is one notification. Leave iPhone unticked to stop the copies. Unticking Telegram
doesn't stop an Automation whose instructions name Telegram: change them to "message me" for that.
Emails Lucius sends are never copied.*

*With it on, a notification on the phone is plain text, without markdown marks or raw links, and
an alert is titled by what it is, e.g. "Price alert — ACME". A message from Lucius is titled
"Lucius".*

Each phone pairs on its own, up to ten. The same page lists every phone that gets notifications.

The phone needs to reach your instance only while you pair it. After that a notification gets
through wherever the phone is, even when your instance is only on your home network or a VPN.

## What the relay and Apple can see

Apple delivers a notification only when it comes from the app's publisher, so every
notification goes through one push relay we run (its code is in the `push_relay/` folder of
this repository). To keep it from reading anything:

- Pairing makes a key on the phone that never leaves it. Your instance seals each notification
  to that key, and signs it with its own key, before it leaves.
- The relay and Apple get only that sealed text, padded to one of three fixed sizes, plus the
  words "Open Net Worth: New notification". That's what shows if the phone can't open one.
- The phone opens it, checks it came from your instance, and shows it once. A copy replayed
  later, or one more than a week old, keeps the generic text.

What they can see: that a phone got a notification, when, and the address your instance sent
it from. Not what it says.

## What a notification can do

Tapping one opens the app. Nothing is approved, booked or changed from a notification. If
Lucius needs an answer, you give it in the app.

*Experimental: with **Lucius reaches you where you choose** on, each notification also says what
it's about. From the next iOS app update, a tap goes straight there:*

| Notification | A tap opens |
|---|---|
| A report from Lucius | The report |
| Any other message from Lucius | The full message, with **Open conversation** |
| "Lucius needs your approval" | That conversation |
| A price, watch or news alert | Its Intelligence story |
| A roundup of several stories | Intelligence |
| A commitment reminder | That commitment |
| A card payment reminder | That card's page |

*Anything else, and every tap in an older version of the app, just opens the app.*

## When notifications stop

- **You changed, reset or removed your password.** Every phone is unpaired. Turn push
  notifications on again on each phone.
- **You deleted the app.** The relay forgets the phone the next time your instance tries to
  send to it, and your instance stops sending.
- **The flag is off.** Nothing is sealed or sent; the phones stay paired for when it's back on.
- **The relay is down.** The notification is lost, not queued. It's still in the app's own
  notification list, which never depends on the relay.
