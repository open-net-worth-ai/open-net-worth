import { useEffect, useRef, useState } from 'react'
import { Check, Copy } from 'lucide-react'
import { Button, CollapsibleSection, Stack, Text } from '../ui'
import { useT } from '../../i18n'
import { Trans } from '../../i18n/Trans'

export type CliHostPlatform = 'macos' | 'windows' | 'linux' | 'other'
export type CliSignInState = 'signed_in' | 'not_signed_in' | 'unknown'
export interface CliSubscriptionHelpProps {
  provider: 'claude_cli' | 'codex_cli'
  platform?: CliHostPlatform
  detected: boolean
  /** What the CLI itself says about its login. Found is not signed in. */
  signIn?: CliSignInState
  /** The app runs in a container, so the sign-in has to go through `docker exec`. */
  inContainer?: boolean
  onCheck: () => Promise<unknown>
  /** Private Cloud: the sign-in happens in the in-app Terminal on the server, not on this computer. */
  terminal?: { onOpen: () => void }
  /** Bumped by the parent to open the steps — e.g. "Use this" was pressed before signing in. */
  openRequest?: number
  /** Open the sign-in steps on their own the first time the CLI reads as signed out. */
  openWhenSignedOut?: boolean
}

const PROVIDERS = {
  claude_cli: {
    label: 'Claude Code', // i18n-ignore — product name
    unix: 'curl -fsSL https://claude.ai/install.sh | bash',
    windows: 'irm https://claude.ai/install.ps1 | iex',
    login: 'claude auth login',
    instructions: 'https://code.claude.com/docs/en/setup',
    signInKey: 'shared.cli.signInClaude',
  },
  codex_cli: {
    label: 'Codex', // i18n-ignore — product name
    unix: 'curl -fsSL https://chatgpt.com/codex/install.sh | sh',
    windows:
      'powershell -ExecutionPolicy ByPass -c "irm https://chatgpt.com/codex/install.ps1 | iex"',
    login: 'codex login',
    instructions: 'https://developers.openai.com/codex/cli',
    signInKey: 'shared.cli.signInCodex',
  },
} as const

function CopyCommand({ command, label }: { command: string; label: string }) {
  const t = useT()
  const [copied, setCopied] = useState(false)
  const [failed, setFailed] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current)
    },
    [],
  )

  async function copy() {
    if (timer.current) clearTimeout(timer.current)
    setCopied(false)
    setFailed(false)
    try {
      await navigator.clipboard.writeText(command)
      setCopied(true)
      timer.current = setTimeout(() => setCopied(false), 2000)
    } catch {
      setFailed(true)
    }
  }

  return (
    <Stack gap="--space-2">
      <div className="cli-subscription-command-row">
        <code className="cli-subscription-command">{command}</code>
        <button
          type="button"
          className="cli-subscription-copy"
          aria-label={label}
          title={copied ? t('shared.cli.copied') : t('shared.cli.copy')}
          data-copied={copied || undefined}
          onClick={() => void copy()}
        >
          {copied ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />}
          <span className="sr-only">{copied ? t('shared.cli.copied') : t('shared.cli.copy')}</span>
        </button>
      </div>
      <span role="status" className="sr-only">
        {copied ? t('shared.cli.commandCopied') : ''}
      </span>
      {failed && (
        <div role="status">
          <Text as="p" size="sm" tone="muted">
            {t('shared.cli.copyFailed')}
          </Text>
        </div>
      )}
    </Stack>
  )
}

function InstallationSteps({
  provider,
  platform,
}: Pick<CliSubscriptionHelpProps, 'provider' | 'platform'>) {
  const t = useT()
  const details = PROVIDERS[provider]
  const knownPlatform = platform === 'windows' || platform === 'macos' || platform === 'linux'
  const command = platform === 'windows' ? details.windows : details.unix
  return (
    <Stack gap="--space-5">
      {knownPlatform && (
        <>
          <Stack gap="--space-2">
            <Text as="p" size="sm" weight={600}>
              {t('shared.cli.installStep', {
                tool: details.label,
                shell: platform === 'windows' ? 'PowerShell' : t('shared.cli.terminalApp'),
              })}
            </Text>
            <CopyCommand
              key={command}
              command={command}
              label={t('shared.cli.copyInstall', { tool: details.label })}
            />
          </Stack>
          <Stack gap="--space-2">
            <Text as="p" size="sm" weight={600}>
              {t('shared.cli.signInStep')}
            </Text>
            <CopyCommand
              key={details.login}
              command={details.login}
              label={t('shared.cli.copySignIn', { tool: details.label })}
            />
            <Text as="p" size="sm" tone="muted">
              {t(details.signInKey)} {t('shared.cli.planLimits')}
            </Text>
          </Stack>
        </>
      )}
      {!knownPlatform && (
        <a
          className="cli-subscription-link"
          href={details.instructions}
          target="_blank"
          rel="noreferrer"
        >
          {t('shared.cli.officialInstructions', { tool: details.label })}
        </a>
      )}
    </Stack>
  )
}

// The browser sign-in returns to the container's own 127.0.0.1, which nothing outside can reach.
const CONTAINER_LOGIN = {
  claude_cli: 'docker exec -it open-net-worth claude auth login',
  codex_cli: 'docker exec -it open-net-worth codex login --device-auth',
} as const

function SignInSteps({
  provider,
  inContainer,
}: Pick<CliSubscriptionHelpProps, 'provider' | 'inContainer'>) {
  const t = useT()
  const details = PROVIDERS[provider]
  const command = inContainer ? CONTAINER_LOGIN[provider] : details.login
  const signIn =
    inContainer && provider === 'codex_cli'
      ? t('shared.cli.deviceCodeContainer')
      : t(details.signInKey)
  return (
    <Stack gap="--space-3">
      <Text as="p" size="sm">
        {inContainer
          ? t('shared.cli.runsInContainer', { tool: details.label })
          : t('shared.cli.runOnComputer')}
      </Text>
      <CopyCommand command={command} label={t('shared.cli.copySignIn', { tool: details.label })} />
      <Text as="p" size="sm" tone="muted">
        {signIn} {t('shared.cli.updatesOnItsOwn')}
      </Text>
    </Stack>
  )
}

function TerminalSteps({
  provider,
  onOpen,
}: Pick<CliSubscriptionHelpProps, 'provider'> & { onOpen: () => void }) {
  const t = useT()
  const details = PROVIDERS[provider]
  // The terminal runs on the server: Codex's default sign-in sends the browser to the server's
  // own 127.0.0.1, which this browser cannot reach. Its device-code sign-in works from anywhere.
  const command = provider === 'claude_cli' ? 'claude' : 'codex login --device-auth'
  const signIn =
    provider === 'claude_cli' ? t(details.signInKey) : t('shared.cli.deviceCodeTerminal')
  return (
    <Stack gap="--space-3">
      <Text as="p" size="sm">
        <Trans
          k="shared.cli.terminalRun"
          values={{ command: <code className="cli-subscription-command">{command}</code>, signIn }}
        />
      </Text>
      <Text as="p" size="sm" tone="muted">
        {t('shared.privateCloud.terminalNotice')}
      </Text>
      <div>
        <Button variant="secondary" onClick={onOpen}>
          {t('shared.cli.openTerminal')}
        </Button>
      </div>
    </Stack>
  )
}

// While the help is open, re-check on its own: when the window regains focus (back from the
// terminal) and every few seconds. There is no button to press.
const RECHECK_MS = 4000

export function CliSubscriptionHelp({
  provider,
  platform,
  detected,
  signIn,
  inContainer,
  onCheck,
  terminal,
  openRequest,
  openWhenSignedOut,
}: CliSubscriptionHelpProps) {
  const t = useT()
  const [open, setOpen] = useState(false)
  // A new request opens the steps — adjusted during render, React's pattern for a prop change.
  const [seenRequest, setSeenRequest] = useState(openRequest ?? 0)
  if ((openRequest ?? 0) !== seenRequest) {
    setSeenRequest(openRequest ?? 0)
    if (openRequest) setOpen(true)
  }
  // Once only: a reader who closes the steps keeps them closed across the 4s re-checks.
  const [autoOpened, setAutoOpened] = useState(false)
  if (openWhenSignedOut && !autoOpened && detected && signIn === 'not_signed_in') {
    setAutoOpened(true)
    setOpen(true)
  }
  const check = useRef(onCheck)
  useEffect(() => {
    check.current = onCheck
  }, [onCheck])

  // Private Cloud asks nothing to be opened: a CLI not signed in shows one line, re-checked the same way.
  const watching = open || Boolean(terminal && detected && signIn === 'not_signed_in')
  useEffect(() => {
    if (!watching) return
    let busy = false
    const recheck = () => {
      if (busy) return
      busy = true
      void check
        .current()
        .catch(() => {})
        .finally(() => {
          busy = false
        })
    }
    window.addEventListener('focus', recheck)
    const timer = setInterval(recheck, RECHECK_MS)
    return () => {
      window.removeEventListener('focus', recheck)
      clearInterval(timer)
    }
  }, [watching])

  // Help is for a tool that isn't there yet, or can't sign in yet. A found tool with no word
  // against its login needs no row; one found while the help is open (installed just now) keeps
  // it open, since found is not signed in.
  const needsSignIn = detected && signIn === 'not_signed_in'
  const justSignedIn = detected && signIn === 'signed_in'
  if (detected && !open && !needsSignIn) return null
  if (terminal && detected) {
    if (!needsSignIn) return null
    const command = provider === 'claude_cli' ? 'claude' : 'codex login --device-auth'
    return (
      <div className="cli-terminal-hint rd-help">
        <span>
          <Trans k="shared.cli.runToSignIn" values={{ command: <code>{command}</code> }} />
        </span>
        <button type="button" className="rd-btn secondary xs" onClick={terminal.onOpen}>
          {t('shared.cli.openTerminal')}
        </button>
      </div>
    )
  }

  return (
    <CollapsibleSection
      className="cli-subscription-help"
      title={
        terminal
          ? t('shared.cli.titleTerminal')
          : needsSignIn
            ? t('shared.cli.titleSignIn')
            : t('shared.cli.titleInstall')
      }
      open={open}
      onOpenChange={setOpen}
      actions={
        <span role="status">
          <Text size="sm" tone="muted">
            {!detected
              ? t('shared.cli.notInstalled')
              : needsSignIn
                ? t('shared.cli.notSignedIn')
                : justSignedIn
                  ? t('shared.cli.signedIn')
                  : t('shared.cli.detected')}
          </Text>
        </span>
      }
    >
      {justSignedIn ? (
        <Text as="p" size="sm">
          {t('shared.cli.signedInReady')}
        </Text>
      ) : terminal ? (
        <TerminalSteps provider={provider} onOpen={terminal.onOpen} />
      ) : needsSignIn ? (
        <SignInSteps provider={provider} inContainer={inContainer} />
      ) : (
        <Stack gap="--space-5">
          <Text as="p" size="sm" tone="muted">
            {t('shared.cli.runTheseOnComputer')}
          </Text>
          <InstallationSteps provider={provider} platform={platform} />
        </Stack>
      )}
    </CollapsibleSection>
  )
}
