import type { ReactNode } from 'react'
import { Button, Stack, Text } from '../../ui'
import { PendingApprovals, type AccessPolicy, type PendingRow } from './ChatAccessPolicy'
import { useT } from '../../../i18n'
import { Trans } from '../../../i18n/Trans'

// The pieces of the Telegram setup that are not form fields: the numbered step frame, the
// bot's live status, and step 3 — getting yourself (or a friend) in once the bot is up.
//
// Step 3 is the reason this file exists. Setup used to end at Save with nothing on screen
// saying what came next: under Pairing the request box stayed invisible until a request
// arrived (and tapping Start in Telegram created none), under Allowlist you needed a chat ID
// from a bot that wasn't running yet. Now Save is the middle of the sequence, and the form
// shows the next move — a link to the bot and a visible "waiting" state — right where the
// approval will appear.

export type Connection = 'connected' | 'connecting' | 'off'

export function SetupStep({
  n,
  title,
  done = false,
  children,
}: {
  n: number
  title: string
  done?: boolean
  children: ReactNode
}) {
  return (
    <section className={`tg-step${done ? ' tg-step--done' : ''}`} aria-label={title}>
      <span className="tg-step__num" aria-hidden="true">
        {done ? '✓' : n}
      </span>
      <Stack gap="--space-3">
        <Text size="sm" weight={600} className="tg-step__title">
          {title}
        </Text>
        {children}
      </Stack>
    </section>
  )
}

function botLink(username: string): string {
  return `https://t.me/${encodeURIComponent(username)}`
}

function OpenBotLink({ username }: { username: string }) {
  const t = useT()
  if (!username) return null
  return (
    <a
      className="ui-btn ui-btn--sm tg-open-link"
      href={botLink(username)}
      target="_blank"
      rel="noreferrer"
    >
      {t('connectors.telegramSteps.openBot', { username })}
    </a>
  )
}

function StatusLine({
  tone,
  size = 'xs',
  badge = false,
  children,
}: {
  tone: 'good' | 'muted' | 'warn'
  size?: 'xs' | 'sm'
  badge?: boolean
  children: ReactNode
}) {
  return (
    <span
      role="status"
      className={`ui-text ui-text--${size} ui-text--${tone} tg-status${badge ? ' tg-status--badge' : ''}`}
    >
      {children}
    </span>
  )
}

/** One line under the token: is the bot actually up, and as whom. */
export function BotStatus({ connection, username }: { connection: Connection; username: string }) {
  const t = useT()
  if (connection === 'connected') {
    // A badge, not a caption: "your bot is live" is the moment setup turns the corner.
    return (
      <StatusLine tone="good" size="sm" badge>
        <span className="tg-status__dot" aria-hidden="true" />
        {username
          ? t('connectors.telegramSteps.onlineAs', { username })
          : t('connectors.telegramSteps.online')}
      </StatusLine>
    )
  }
  if (connection === 'connecting') {
    return (
      <StatusLine tone="muted">
        <span className="ui-btn__spinner" aria-hidden="true" />
        {t('connectors.telegramSteps.connecting')}
      </StatusLine>
    )
  }
  return <StatusLine tone="warn">{t('connectors.telegramSteps.notRunning')}</StatusLine>
}

function Waiting({ label }: { label: string }) {
  return (
    <StatusLine tone="muted">
      <span className="ui-btn__spinner" aria-hidden="true" />
      {label}
    </StatusLine>
  )
}

/** What Save will do — before the first one, so Save reads as "bring the bot online" rather
 *  than "finish"; on a running bot, that it switches who can chat. */
export function BeforeSaveHint({
  policy,
  firstSave,
}: {
  policy: AccessPolicy
  firstSave: boolean
}) {
  const t = useT()
  let text: string
  if (!firstSave) {
    // Switching to Allowlist needs no line here: its step shows how to get a chat ID instead.
    text = t('connectors.telegramSteps.switchToPairing')
  } else {
    text =
      policy === 'allowlist'
        ? t('connectors.telegramSteps.firstSaveAllowlist')
        : t('connectors.telegramSteps.firstSavePairing')
  }
  return (
    <Text size="sm" tone="faint">
      {text}
    </Text>
  )
}

export function ConnectStep({
  policy,
  username,
  peopleIn,
  justApproved,
  onApproved,
}: {
  policy: AccessPolicy
  username: string
  peopleIn: number
  justApproved: { who: string; welcomed: boolean } | null
  onApproved: (row: PendingRow, welcomed: boolean) => void
}) {
  const t = useT()
  const bot = username ? `@${username}` : t('connectors.telegramSteps.yourBot')
  if (policy === 'allowlist') {
    return (
      <div className="tg-callout">
        <Stack gap="--space-3">
          <Text size="sm">
            <Trans
              k="connectors.telegramSteps.allowlistHowTo"
              values={{ bot, cmd: (c) => <code>{c}</code> }}
            />
          </Text>
          <OpenBotLink username={username} />
        </Stack>
      </div>
    )
  }
  return (
    <Stack gap="--space-3">
      {justApproved && (
        <StatusLine tone="good" size="sm">
          {justApproved.welcomed
            ? t('connectors.telegramSteps.approvedWelcomed', { who: justApproved.who })
            : t('connectors.telegramSteps.approved', { who: justApproved.who })}
        </StatusLine>
      )}
      <PendingApprovals
        connector="telegram"
        active
        onApproved={onApproved}
        empty={
          <div className="tg-callout">
            <Stack gap="--space-3">
              <Text size="sm">
                {peopleIn === 0
                  ? t('connectors.telegramSteps.openAndStart', { bot })
                  : t('connectors.telegramSteps.addSomeone', { bot })}
              </Text>
              <OpenBotLink username={username} />
              {peopleIn === 0 && <Waiting label={t('connectors.telegramSteps.waitingFirst')} />}
            </Stack>
          </div>
        }
      />
    </Stack>
  )
}

/** Right under a token that isn't saved yet: the footer's Save is easy to miss, and nothing
 *  past step 1 can happen until the bot is running — so the next move sits where the eye is.
 *  On a bot that's already set up, a new token means switching bots: say what that does to
 *  the people already approved (their chat IDs carry over; Telegram won't let a bot message
 *  someone first, so each of them opens the new bot once). */
export function SaveTokenNudge({
  switching,
  saving,
  onSave,
}: {
  switching: boolean
  saving: boolean
  onSave: () => void
}) {
  const t = useT()
  return (
    <div className="tg-callout">
      <Stack gap="--space-3">
        <Text size="sm">
          {switching
            ? t('connectors.telegramSteps.switchingNudge')
            : t('connectors.telegramSteps.firstNudge')}
        </Text>
        <Button
          variant="primary"
          size="sm"
          loading={saving}
          onClick={onSave}
          className="tg-nudge-save"
        >
          {switching
            ? t('connectors.telegramSteps.saveAndSwitch')
            : t('connectors.telegramSteps.saveAndConnect')}
        </Button>
      </Stack>
    </div>
  )
}
