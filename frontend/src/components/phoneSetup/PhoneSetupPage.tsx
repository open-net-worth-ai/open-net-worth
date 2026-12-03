// /phone-setup?t=… — the page a phone opens from the QR in Settings → Phone shortcuts.
//
// Rendered BEFORE the sign-in gate (main.tsx): the phone has no session, the ticket in the URL
// is its credential, and GET /api/shortcuts/setup is what it unlocks (bound to this device on
// first open, dead after 10 minutes or a token rotation). There is no Lucius on this page, so
// showing the setup code as text is fine here — it never is inside the app.
import { useEffect, useState } from 'react'
import { useBrand } from '../../brand-context'
import { openShortcutInstall } from '../../utils/openShortcutInstall'
import {
  Badge,
  Button,
  Container,
  ErrorState,
  List,
  Loading,
  PageHeader,
  Panel,
  SegmentedControl,
  Stack,
  Text,
  TextArea,
} from '../ui'
import { iosMajor } from '../tabs/settings/sections/phoneShortcuts'
import { loadSetup, type SetupData, type SetupShortcut } from './setupData'
import { t as translateNow, useT } from '../../i18n'
import { Trans } from '../../i18n/Trans'

type Load =
  | { state: 'loading' }
  | { state: 'gone'; message: string }
  | { state: 'ready'; data: SetupData }

export function PhoneSetupPage() {
  const t = useT()
  const brand = useBrand()
  const [load, setLoad] = useState<Load>({ state: 'loading' })

  useEffect(() => {
    // The page URL carries the ticket — never pass it on as a Referer.
    const meta = document.createElement('meta')
    meta.name = 'referrer'
    meta.content = 'no-referrer'
    document.head.appendChild(meta)
    let live = true
    const ticket = new URLSearchParams(window.location.search).get('t') ?? ''
    loadSetup(ticket)
      .then((data) => live && setLoad({ state: 'ready', data }))
      .catch(
        () => live && setLoad({ state: 'gone', message: translateNow('shell.phoneSetup.gone') }),
      )
    return () => {
      live = false
      meta.remove()
    }
  }, [])

  return (
    <main className="phone-setup">
      <Container size="narrow">
        <Stack gap="--space-6">
          <Text size="sm" weight={700} tone="faint">
            {brand.app_name.toUpperCase()}
          </Text>
          <PageHeader
            title={t('shell.phoneSetup.title')}
            subtitle={
              load.state === 'ready'
                ? t('shell.phoneSetup.expires', {
                    minutes: Math.round(load.data.expires_in / 60),
                  })
                : undefined
            }
          />
          {load.state === 'loading' ? <Loading label={t('shell.phoneSetup.opening')} /> : null}
          {load.state === 'gone' ? (
            <ErrorState title={t('shell.phoneSetup.goneTitle')} message={load.message} />
          ) : null}
          {load.state === 'ready' ? <Steps data={load.data} /> : null}
        </Stack>
      </Container>
    </main>
  )
}

type Ios = '27' | '26'
const IOS_OPTIONS = [
  { value: '27' as const, labelKey: 'shell.phoneSetup.ios27' },
  { value: '26' as const, labelKey: 'shell.phoneSetup.ios26' },
]

/** The version the QR was made for (``?ios=``), else this phone's own, else iOS 27. */
function initialIos(): Ios {
  const fromLink = new URLSearchParams(window.location.search).get('ios')
  if (fromLink === '27' || fromLink === '26') return fromLink
  const major = iosMajor()
  return major !== null && major <= 26 ? '26' : '27'
}

function Steps({ data }: { data: SetupData }) {
  const t = useT()
  const [ios, setIos] = useState<Ios>(initialIos)
  const applePay = data.shortcuts.find(
    (s) => s.slug === (ios === '27' ? 'log-apple-pay' : 'log-apple-pay-ios26'),
  )
  const notifications = data.shortcuts.find((s) => s.slug === 'log-notifications')
  return (
    <>
      <SegmentedControl
        ariaLabel={t('shell.phoneSetup.iosVersion')}
        options={IOS_OPTIONS.map((o) => ({ value: o.value, label: t(o.labelKey) }))}
        value={ios}
        onChange={setIos}
      />
      <Panel title={t('shell.phoneSetup.setupCode')} subtitle={t('shell.phoneSetup.setupCodeSub')}>
        <CopyCode code={data.setup_code} />
      </Panel>
      {applePay ? (
        <OptionPanel
          title={t('shell.phoneSetup.applePayTitle')}
          what={t('shell.phoneSetup.applePayWhat')}
          shortcut={applePay}
          trigger={
            ios === '27' ? (
              <Trans k="shell.phoneSetup.applePayTrigger27" values={{ b: bold }} />
            ) : (
              <Trans k="shell.phoneSetup.applePayTrigger26" values={{ b: bold }} />
            )
          }
        />
      ) : null}
      {ios === '27' && notifications ? (
        <>
          <OptionPanel
            title={t('shell.phoneSetup.notificationsTitle')}
            what={t('shell.phoneSetup.notificationsWhat')}
            shortcut={notifications}
            trigger={<Trans k="shell.phoneSetup.notificationsTrigger" values={{ b: bold }} />}
          />
        </>
      ) : null}
    </>
  )
}

const bold = (c: React.ReactNode) => <strong>{c}</strong>

/** One way to log — what it catches, Install, then its two steps after installing. */
function OptionPanel({
  title,
  what,
  shortcut,
  trigger,
}: {
  title: string
  what: string
  shortcut: SetupShortcut
  trigger: React.ReactNode
}) {
  const t = useT()
  return (
    <Panel title={title} subtitle={what}>
      <Stack gap="--space-5">
        <Install shortcut={shortcut} label={t('shell.phoneSetup.install')} />
        <List ordered>
          <li>{t('shell.phoneSetup.step1')}</li>
          <li>{trigger}</li>
        </List>
      </Stack>
    </Panel>
  )
}

function CopyCode({ code }: { code: string }) {
  const t = useT()
  const [copied, setCopied] = useState<boolean | null>(null)

  async function copy() {
    try {
      await navigator.clipboard.writeText(code)
      setCopied(true)
    } catch {
      // navigator.clipboard needs a secure context, which a plain http:// Tailscale address
      // is not — fall back to a selection the user can copy.
      const box = document.getElementById('phone-setup-code') as HTMLTextAreaElement | null
      box?.focus()
      box?.select()
      setCopied(document.execCommand?.('copy') ?? false)
    }
  }

  return (
    <Stack gap="--space-4">
      <TextArea
        id="phone-setup-code"
        mono
        readOnly
        rows={3}
        value={code}
        aria-label={t('shell.phoneSetup.setupCode')}
        onFocus={(e) => e.currentTarget.select()}
      />
      <Button variant="secondary" fullWidth className="tap-target" onClick={() => void copy()}>
        {copied === null
          ? t('shell.phoneSetup.copy')
          : copied
            ? t('shell.phoneSetup.copied')
            : t('shell.phoneSetup.copyManual')}
      </Button>
    </Stack>
  )
}

function Install({
  shortcut,
  secondary = false,
  label,
}: {
  shortcut: SetupShortcut
  secondary?: boolean
  label?: string
}) {
  const t = useT()
  if (!shortcut.install_url) {
    return (
      <Text as="p" size="md" tone="muted">
        <Badge tone="warn">{t('shell.phoneSetup.notSigned')}</Badge>{' '}
        {t('shell.phoneSetup.notSignedBody', { name: shortcut.name })}
      </Text>
    )
  }
  const href = shortcut.install_url
  return (
    <Button
      variant={secondary ? 'secondary' : 'primary'}
      fullWidth
      className="tap-target"
      onClick={() => openShortcutInstall(href)}
    >
      {label ?? t('shell.phoneSetup.installNamed', { name: shortcut.name })}
    </Button>
  )
}
