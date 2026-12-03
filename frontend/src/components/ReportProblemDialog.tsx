import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { fetchReportDraft, sendProblemReport } from '../api/problemReports'
import {
  closeReportProblem,
  currentReportRequest,
  subscribeReportProblem,
  type ReportRequest,
} from '../state/reportProblem'
import {
  COMMUNITY_URL,
  DISCORD_CHANNEL,
  discordText,
  emailHref,
  REPORT_LIMITS,
  reportText,
  SUPPORT_EMAIL,
  type ProblemReport,
} from '../utils/problemReport'
import { Button } from './ui/Button'
import { Checkbox } from './ui/Checkbox'
import { FormField } from './ui/FormField'
import { Modal } from './ui/Modal'
import { Loading } from './ui'
import { Stack } from './ui/Stack'
import { openExternal } from '../platform/desktop'
import { DiscordMark } from '../ui/DiscordMark'
import { useIsMobile } from '../hooks/useIsMobile'
import { Text } from './ui/Text'
import { TextArea } from './ui/TextArea'
import { TextField } from './ui/TextField'
import { Trans } from '../i18n/Trans'
import { useT } from '../i18n'

type Phase = 'loading' | 'editing' | 'sending' | 'sent'

// What the page can say for itself when the server does not answer (the boot-unreachable screen):
// no logs, no masking, and no way to send. The report can still be copied or emailed.
function offlineDraft(error: string | undefined): ProblemReport {
  return {
    description: '',
    contact_email: null,
    app_version: 'unknown (the server did not answer)', // i18n-ignore — sent in the report
    platform: window.navigator.userAgent.slice(0, 128),
    mode: 'web',
    screen: window.location.pathname.slice(0, REPORT_LIMITS.screen),
    error: error?.slice(0, REPORT_LIMITS.error) || null,
    logs: null,
  }
}

function ReportProblemDialog({
  trigger,
  onClose,
}: {
  trigger: ReportRequest
  onClose: () => void
}) {
  const t = useT()
  const [phase, setPhase] = useState<Phase>('loading')
  const [base, setBase] = useState<ProblemReport | null>(null)
  const [offline, setOffline] = useState(false)
  const [description, setDescription] = useState('')
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [screen, setScreen] = useState('')
  const [logs, setLogs] = useState('')
  const [includeLogs, setIncludeLogs] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  const [note, setNote] = useState<string | null>(null)
  // Set once Post on Discord was clicked: whether the message reached the clipboard, and the
  // message itself, shown only when it did not.
  const [discord, setDiscord] = useState<{ copied: boolean; text: string } | null>(null)
  const [reference, setReference] = useState<string | null>(null)
  const statusRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let live = true
    fetchReportDraft(trigger.error)
      .then((draft) => ({ draft, offline: false }))
      .catch(() => ({ draft: offlineDraft(trigger.error), offline: true }))
      .then(({ draft, offline: unreachable }) => {
        if (!live) return
        setBase(draft)
        setOffline(unreachable)
        setError(draft.error ?? '')
        setScreen(draft.screen)
        setLogs(draft.logs ?? '')
        setIncludeLogs(draft.logs !== null)
        setPhase('editing')
      })
    return () => {
      live = false
    }
  }, [trigger])

  // The message sits above the form; a Send pressed from the foot of a long form must still be answered in view.
  useEffect(() => {
    if (failure || note) statusRef.current?.scrollIntoView?.({ block: 'nearest' })
  }, [failure, note])
  // The thank-you view replaces the form inside the SAME dialog, so the dialog's open-focus step
  // doesn't run again: without this, focus stays on the card where the removed Send button was.
  useEffect(() => {
    if (phase === 'sent')
      document.querySelector<HTMLElement>('[data-report-close]')?.focus({ preventScroll: true })
  }, [phase])

  // The preview and the payload are one object: what the exact-data box shows is what Send posts.
  const report: ProblemReport | null = useMemo(
    () =>
      base && {
        description: description.trim(),
        contact_email: email.trim() || null,
        app_version: base.app_version,
        platform: base.platform,
        mode: base.mode,
        screen: screen.trim(),
        error: error.trim() || null,
        logs: includeLogs && logs.trim() ? logs.trim() : null,
      },
    [base, description, email, screen, error, logs, includeLogs],
  )

  const isMobile = useIsMobile()
  // A phone pastes by long-press, so it gets no shortcut to press.
  const pasteKey = isMobile ? null : /Mac|iPhone|iPad/.test(navigator.userAgent) ? '⌘V' : 'Ctrl+V'
  const busy = phase !== 'editing'
  const logsSent = Boolean(report?.logs)
  const ready = Boolean(report?.description) && !busy

  async function send() {
    if (!report || !ready) return
    setPhase('sending')
    setFailure(null)
    setNote(null)
    try {
      const sent = await sendProblemReport(report)
      setReference(sent.id)
      setPhase('sent')
    } catch (failed) {
      setFailure(failed instanceof Error ? failed.message : t('shell.report.couldNotSend'))
      setPhase('editing')
    }
  }

  async function copy() {
    if (!report) return
    try {
      await window.navigator.clipboard.writeText(reportText(report))
      setNote(t('shell.report.copied'))
    } catch {
      setNote(t('shell.report.copyBlocked'))
    }
  }

  // Discord has no link that fills in a message, so the message goes on the clipboard for the
  // user to paste in the channel the invite opens.
  async function postOnDiscord() {
    if (!report || !ready) return
    const text = discordText(report)
    let copied = true
    try {
      await window.navigator.clipboard.writeText(text)
    } catch {
      copied = false
    }
    setDiscord({ copied, text })
    void openExternal(COMMUNITY_URL)
  }

  async function mail() {
    if (!report) return
    let copied = true
    try {
      await window.navigator.clipboard.writeText(reportText(report))
    } catch {
      copied = false
    }
    window.location.href = emailHref(report)
    setNote(copied ? t('shell.report.mailCopied') : t('shell.report.mailOpened'))
  }

  if (phase === 'sent') {
    return (
      <Modal
        open
        onClose={onClose}
        title={t('shell.report.sentTitle')}
        size="sm"
        footer={
          <Button size="sm" variant="primary" data-report-close onClick={onClose}>
            {t('shell.report.close')}
          </Button>
        }
      >
        <Stack gap="--space-4">
          <Text as="p" size="sm">
            {t('shell.report.sentBody')}
          </Text>
          {reference && (
            <Text as="p" size="sm" tone="muted">
              <Trans
                k="shell.report.reference"
                values={{ ref: <span className="report-problem__mono">{reference}</span> }}
              />
            </Text>
          )}
        </Stack>
      </Modal>
    )
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={t('shell.report.title')}
      subtitle={t('shell.report.subtitle')}
      size="lg"
      footer={
        <>
          {/* On a phone the dialog is a bottom sheet the ✕, a tap outside or a drag closes, so
              Cancel only crowds the two real actions. */}
          {!isMobile && (
            <Button size="sm" variant="ghost" onClick={onClose} disabled={phase === 'sending'}>
              {t('shell.report.cancel')}
            </Button>
          )}
          {/* The fallbacks appear only once sending can't work (it failed, or the server is
              down); before that, Send is the one action. */}
          {(failure || offline) && report && (
            <>
              <Button size="sm" onClick={() => void copy()} disabled={!ready}>
                {t('shell.report.copyReport')}
              </Button>
              <Button size="sm" onClick={() => void mail()} disabled={!ready}>
                {t('shell.report.emailInstead')}
              </Button>
            </>
          )}
          {report && !offline && (
            <Button
              size="sm"
              loading={phase === 'sending'}
              disabled={!ready}
              onClick={() => void send()}
            >
              {t('shell.report.send')}
            </Button>
          )}
          {report && (
            <Button
              size="sm"
              variant="primary"
              iconLeft={<DiscordMark size={15} />}
              onClick={() => void postOnDiscord()}
              disabled={!ready}
            >
              {t('shell.report.postOnDiscord')}
            </Button>
          )}
        </>
      }
    >
      {phase === 'loading' || !report ? (
        <Loading label={t('shell.report.preparing')} />
      ) : (
        <Stack gap="--space-5">
          {offline && (
            <Text as="p" size="sm" tone="bad">
              <Trans
                k="shell.report.offline"
                values={{
                  email: <span className="report-problem__address">{SUPPORT_EMAIL}</span>,
                }}
              />
            </Text>
          )}
          <div ref={statusRef} className="report-problem__status" role="status" aria-live="polite">
            {failure && (
              <Text as="p" size="sm" tone="bad">
                {failure}{' '}
                <Trans
                  k="shell.report.failure"
                  values={{
                    email: <span className="report-problem__address">{SUPPORT_EMAIL}</span>,
                  }}
                />
              </Text>
            )}
            {!failure && note && (
              <Text as="p" size="sm" tone="muted">
                {note}
              </Text>
            )}
          </div>
          <FormField htmlFor="report-description">
            <TextArea
              id="report-description"
              aria-label={t('shell.report.feedbackLabel')}
              aria-required="true"
              placeholder={t('shell.report.feedbackPlaceholder')}
              rows={4}
              maxLength={REPORT_LIMITS.description}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              autoFocus
            />
          </FormField>
          <FormField
            label={t('shell.report.email')}
            htmlFor="report-email"
            help={t('shell.report.emailHelp')}
          >
            <TextField
              id="report-email"
              type="email"
              autoComplete="off"
              maxLength={REPORT_LIMITS.email}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </FormField>
          {/* Only a report opened from an error screen has one; from the sidebar it would be an
              empty, redundant second "what happened". */}
          {base?.error && (
            <FormField label={t('shell.report.error')} htmlFor="report-error">
              <TextArea
                id="report-error"
                rows={3}
                className="report-problem__mono"
                maxLength={REPORT_LIMITS.error}
                value={error}
                onChange={(event) => setError(event.target.value)}
              />
            </FormField>
          )}
          {/* Everything beyond what the user writes folds into one line that names it, so the
              dialog reads as two fields; opening it shows (and edits) exactly what is sent. */}
          <details className="report-problem__included">
            <summary>
              {logsSent ? t('shell.report.alsoSentLogs') : t('shell.report.alsoSent')}
            </summary>
            <Stack gap="--space-4" className="report-problem__included-body">
              <dl className="report-problem__meta" aria-label={t('shell.report.sentWith')}>
                <dt>{t('shell.report.version')}</dt>
                <dd>{report.app_version}</dd>
                <dt>{t('shell.report.platform')}</dt>
                <dd>{report.platform}</dd>
                <dt>{t('shell.report.mode')}</dt>
                <dd>{report.mode}</dd>
                {screen && (
                  <>
                    <dt>{t('shell.report.screen')}</dt>
                    <dd>{screen}</dd>
                  </>
                )}
              </dl>
              <Checkbox
                id="report-include-logs"
                label={t('shell.report.includeLogs')}
                description={base?.logs ? t('shell.report.logsMasked') : t('shell.report.noLogs')}
                checked={includeLogs}
                disabled={!base?.logs}
                onChange={(event) => setIncludeLogs(event.target.checked)}
              />
              <TextArea
                aria-label={t('shell.report.recentLogs')}
                rows={8}
                className="report-problem__mono"
                maxLength={REPORT_LIMITS.logs}
                spellCheck={false}
                value={logs}
                disabled={!includeLogs}
                onChange={(event) => setLogs(event.target.value)}
              />
              <details className="report-problem__exact">
                <summary>{t('shell.report.showExact')}</summary>
                <pre>{JSON.stringify(report, null, 2)}</pre>
              </details>
            </Stack>
          </details>
          {/* Says what Post on Discord does before the click, and what to do next after it, beside
              the button itself. Discord has no link that fills in a message. */}
          <div className="report-problem__discord" role="status" aria-live="polite">
            {!discord && t('shell.report.discordHint', { channel: DISCORD_CHANNEL })}
            {discord?.copied &&
              (pasteKey
                ? t('shell.report.discordCopiedKey', { key: pasteKey, channel: DISCORD_CHANNEL })
                : t('shell.report.discordCopied', { channel: DISCORD_CHANNEL }))}
            {discord && !discord.copied && (
              <>
                {t('shell.report.discordManual', { channel: DISCORD_CHANNEL })}
                <pre className="report-problem__discord-text">{discord.text}</pre>
              </>
            )}
          </div>
        </Stack>
      )}
    </Modal>
  )
}

/** Mounted once at the root, outside the error boundary, so a crashed app can still be reported. */
export function ReportProblemHost() {
  const trigger = useSyncExternalStore(subscribeReportProblem, currentReportRequest)
  return trigger ? <ReportProblemDialog trigger={trigger} onClose={closeReportProblem} /> : null
}
