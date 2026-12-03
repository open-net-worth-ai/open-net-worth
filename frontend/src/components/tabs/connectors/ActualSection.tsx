import { useEffect, useState } from 'react'
import { authFetch } from '../../../api/client'
import { t, useT } from '../../../i18n'
import { Trans } from '../../../i18n/Trans'
import { invalidateQueryCache, useQueryCache } from '../../../state/queryCache'
import {
  Button,
  FormField,
  PasswordField,
  SegmentedControl,
  Stack,
  Text,
  TextArea,
  TextField,
} from '../../ui'
import { ACTUAL_APP } from '../automations/datasync/budgetApps'
import { PlanPicker } from '../imports/YnabImport'
import { usePlans } from '../imports/plans'
import { detailOf } from '../imports/runs'
import { ActualCertField, certLooksRight } from './ActualCertField'
import { ActualCheck } from './ActualCheck'
import { ConnectorStatusLine } from './ConnectorStatusLine'
import { useConnectorSave, useTouched } from './formSave'
import { CONNECTORS_KEY } from './useConnectors'

// The Actual connector's form: the address of the person's own server, how they sign in to it, and
// which budget. Every secret is write-only: unlike YNAB's token, nothing here reads one back, so a
// saved one shows as a placeholder and a blank field keeps it. Save lives in the modal footer. The
// budget list doubles as the connection test, so it only loads once a sign-in is saved.

const STATUS_KEY = '/api/actual-budget/status'

interface ActualStatus {
  configured: boolean
  enabled: boolean
  available: boolean
  has_password: boolean
  has_token: boolean
  has_encryption_password: boolean
  has_server_url: boolean
  has_proxy_headers: boolean
  proxy_header_names: string[]
  server_certificate_fingerprints?: string[]
  server_host: string | null
  server_scheme: string | null
  server_plain_http: boolean
  budget_id: string | null
  budget_name: string | null
  last_synced_at: string | null
  last_status: string
  last_error: string | null
}

type SignIn = 'password' | 'token'
const SIGN_IN_LABEL_KEY: Record<SignIn, string> = {
  password: 'connectors.actualSection.password',
  token: 'connectors.actualSection.token',
}

const parsedUrl = (value: string) => {
  try {
    return new URL(value)
  } catch {
    return null
  }
}

function isServerUrl(value: string) {
  const url = parsedUrl(value)
  return !!url && (url.protocol === 'http:' || url.protocol === 'https:') && !!url.hostname
}

/** Each non-blank line is `Name: value`; the server checks the rest. */
function headersWellFormed(value: string) {
  return value
    .split('\n')
    .filter((line) => line.trim())
    .every((line) => /^[^:\s]+\s*:\s*\S/.test(line.trim()))
}

/** Plain http to anything but this computer; the server applies the same rule to a saved one. */
function isPlainHttpRemote(value: string) {
  const url = parsedUrl(value)
  if (url?.protocol !== 'http:') return false
  const host = url.hostname.toLowerCase()
  return !(
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    /^127\.\d+\.\d+\.\d+$/.test(host) ||
    host === '[::1]'
  )
}

export function ActualSection() {
  const tr = useT()
  const status = useQueryCache<ActualStatus>(STATUS_KEY, async () => {
    const r = await authFetch(STATUS_KEY)
    if (r.status === 403) return { available: false } as ActualStatus // locked on the public demo
    if (!r.ok) throw new Error(await detailOf(r, t('connectors.actualSection.loadFailed')))
    return (await r.json()) as ActualStatus
  })
  if (status.error && !status.data) {
    return (
      <Text size="sm" tone="bad">
        {tr('connectors.actualSection.loadFailed')}
      </Text>
    )
  }
  if (!status.data) {
    return (
      <Text size="sm" tone="faint">
        {tr('connectors.common.loading')}
      </Text>
    )
  }
  if (!status.data.available) {
    return (
      <Text size="sm" tone="muted">
        {tr('connectors.actualSection.unavailable')}
      </Text>
    )
  }
  return <ActualForm cfg={status.data} refresh={() => void status.refresh()} />
}

function ActualForm({ cfg, refresh }: { cfg: ActualStatus; refresh: () => void }) {
  const tr = useT()
  const [url, setUrl] = useState('')
  const [signIn, setSignIn] = useState<SignIn>(
    cfg.has_token && !cfg.has_password ? 'token' : 'password',
  )
  const [password, setPassword] = useState('')
  const [token, setToken] = useState('')
  const [encryption, setEncryption] = useState('')
  const [headers, setHeaders] = useState('')
  const [clearHeaders, setClearHeaders] = useState(false)
  const [cert, setCert] = useState('')
  const [clearCert, setClearCert] = useState(false)
  // Only what was picked here: the rest follows the server, or a stale read would be saved back.
  const [pick, setPick] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [saveErr, setSaveErr] = useState<string | null>(null)
  const urlTouched = useTouched()
  const passwordTouched = useTouched()
  const tokenTouched = useTouched()

  // While paused nothing talks to the server, so there's no list to read, and none held from before
  // may start a pick that a save would then be refused for.
  const paused = cfg.configured && !cfg.enabled
  const budgets = usePlans(ACTUAL_APP, cfg.configured && !paused)
  const list = paused ? [] : (budgets.data ?? [])
  const budgetId = pick ?? cfg.budget_id ?? ''
  const picked = list.find((b) => b.id === budgetId)
  if (pick !== null && pick === cfg.budget_id) setPick(null)
  if (!budgetId && list.length === 1) setPick(list[0]!.id)

  // A read that was refused, or stopped being, changes the connector's status elsewhere on screen.
  const readOutcome = budgets.error ? 'refused' : budgets.data ? 'read' : null
  useEffect(() => {
    if (readOutcome) invalidateQueryCache(CONNECTORS_KEY)
  }, [readOutcome])

  const secret = signIn === 'password' ? password : token
  const urlTyped = url.trim()
  const urlValid = urlTyped ? isServerUrl(urlTyped) : cfg.has_server_url
  // The server clears a saved sign-in when the address moves, so here it no longer counts as saved.
  const moved =
    !!urlTyped &&
    urlValid &&
    cfg.has_server_url &&
    parsedUrl(urlTyped)?.origin !== parsedUrl(`${cfg.server_scheme}://${cfg.server_host}`)?.origin
  const secretSaved = !moved && (signIn === 'password' ? cfg.has_password : cfg.has_token)
  const secretValid = !!secret.trim() || secretSaved
  const needsEncryption = !!picked?.encrypted && !cfg.has_encryption_password && !encryption.trim()
  const budgetChange = picked && budgetId !== cfg.budget_id ? budgetId : ''
  const headersTyped = headers.trim()
  const headersValid = !headersTyped || headersWellFormed(headersTyped)
  const headersSaved = cfg.has_proxy_headers && !moved && !clearHeaders
  const plainHttp = urlTyped ? isPlainHttpRemote(urlTyped) : cfg.server_plain_http

  async function save(): Promise<boolean> {
    setSaving(true)
    setSaveErr(null)
    try {
      const body: Record<string, string | boolean> = {}
      if (urlTyped) body.server_url = urlTyped
      if (secret.trim()) body[signIn] = secret.trim()
      if (encryption.trim()) body.encryption_password = encryption.trim()
      if (headersTyped) body.proxy_headers = headersTyped
      else if (clearHeaders) body.clear_proxy_headers = true
      if (cert.trim()) body.server_certificate = cert.trim()
      else if (clearCert) body.clear_server_certificate = true
      if (budgetChange) body.budget_id = budgetChange
      const r = await authFetch('/api/actual-budget/config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      if (!r.ok) {
        setSaveErr(await detailOf(r, tr('connectors.actualSection.saveFailed')))
        return false
      }
      setUrl('')
      setPassword('')
      setToken('')
      setEncryption('')
      setHeaders('')
      setClearHeaders(false)
      setCert('')
      setClearCert(false)
      invalidateQueryCache('/api/actual-budget/budgets')
      return true
    } catch {
      setSaveErr(tr('connectors.actualSection.saveUnreachable'))
      return false
    } finally {
      // Refused or not: the sign-in is saved before the budget pick is checked.
      refresh()
      setSaving(false)
    }
  }

  useConnectorSave({
    ready: urlValid && secretValid && !needsEncryption && headersValid && certLooksRight(cert),
    values: {
      url: urlTyped,
      secret: secret.trim(),
      encryption: encryption.trim(),
      headers: headersTyped,
      clearHeaders,
      cert: cert.trim(),
      clearCert,
      budgetChange,
    },
    baseline: {
      url: '',
      secret: '',
      encryption: '',
      headers: '',
      clearHeaders: false,
      cert: '',
      clearCert: false,
      budgetChange: '',
    },
    saving,
    error: saveErr,
    save,
  })

  const isPassword = signIn === 'password'
  const secretTouched = signIn === 'password' ? passwordTouched : tokenTouched
  return (
    <Stack gap="--space-4">
      <Text size="sm" tone="faint">
        <Trans
          k="connectors.actualSection.intro"
          values={{
            link: (c) => (
              <a href="https://actualbudget.org" target="_blank" rel="noreferrer">
                {c}
              </a>
            ),
          }}
        />
      </Text>

      {paused && (
        <Text size="xs" tone="warn">
          {tr('connectors.actualSection.paused')}
        </Text>
      )}
      {cfg.last_synced_at && (
        <ConnectorStatusLine lastSyncedAt={cfg.last_synced_at} lastStatus={cfg.last_status} />
      )}
      {cfg.last_error && (
        <Text size="xs" tone="bad">
          {tr('connectors.common.lastError')} {cfg.last_error}
        </Text>
      )}

      <FormField
        label={tr('connectors.actualSection.serverAddress')}
        htmlFor="conn-actual-url"
        required
        help={
          plainHttp ? (
            <Text size="sm" tone="warn">
              {tr('connectors.actualSection.plainHttp')}
            </Text>
          ) : cfg.has_server_url ? (
            tr('connectors.actualSection.urlSaved')
          ) : (
            tr('connectors.actualSection.urlHelp')
          )
        }
        error={
          urlTouched.touched && !urlValid
            ? urlTyped
              ? tr('connectors.actualSection.urlInvalid')
              : tr('connectors.actualSection.urlRequired')
            : undefined
        }
      >
        <TextField
          id="conn-actual-url"
          value={url}
          placeholder={cfg.server_host ?? 'https://actual.example.com'}
          autoComplete="off"
          spellCheck={false}
          autoCapitalize="none"
          inputMode="url"
          onChange={(e) => setUrl(e.target.value)}
          onBlur={urlTouched.onBlur}
        />
      </FormField>

      <FormField label={tr('connectors.actualSection.signInWith')}>
        <SegmentedControl
          ariaLabel={tr('connectors.actualSection.signInWith')}
          value={signIn}
          onChange={setSignIn}
          options={(['password', 'token'] as const).map((value) => ({
            value,
            label: tr(SIGN_IN_LABEL_KEY[value]),
          }))}
        />
      </FormField>

      <FormField
        key={signIn}
        label={tr(SIGN_IN_LABEL_KEY[signIn])}
        htmlFor={`conn-actual-${signIn}`}
        required
        help={
          moved
            ? isPassword
              ? tr('connectors.actualSection.movedPassword')
              : tr('connectors.actualSection.movedToken')
            : secretSaved
              ? isPassword
                ? tr('connectors.actualSection.savedPassword')
                : tr('connectors.actualSection.savedToken')
              : isPassword
                ? tr('connectors.actualSection.passwordHelp')
                : tr('connectors.actualSection.tokenHelp')
        }
        error={
          secretTouched.touched && !secretValid
            ? isPassword
              ? tr('connectors.actualSection.requiredPassword')
              : tr('connectors.actualSection.requiredToken')
            : undefined
        }
      >
        <PasswordField
          id={`conn-actual-${signIn}`}
          value={secret}
          placeholder={secretSaved ? '••••••••' : undefined}
          autoComplete="new-password"
          onChange={(e) => (signIn === 'password' ? setPassword : setToken)(e.target.value)}
          onBlur={secretTouched.onBlur}
        />
      </FormField>

      {paused ? (
        <FormField label={tr('connectors.actualSection.budget')}>
          <Text size="sm" tone="faint">
            {cfg.budget_name
              ? tr('connectors.actualSection.pausedBudgetNamed', { name: cfg.budget_name })
              : tr('connectors.actualSection.pausedBudget')}
          </Text>
        </FormField>
      ) : cfg.configured ? (
        <PlanPicker
          app={ACTUAL_APP}
          plans={budgets}
          planId={picked ? budgetId : ''}
          onChange={setPick}
          id="conn-actual-budget"
          label={tr('connectors.actualSection.budget')}
          framed
          help={
            cfg.budget_id && !list.some((b) => b.id === cfg.budget_id) ? (
              <Text size="sm" tone="warn">
                {cfg.budget_name
                  ? tr('connectors.actualSection.budgetGoneNamed', { name: cfg.budget_name })
                  : tr('connectors.actualSection.budgetGone')}
              </Text>
            ) : (
              tr('connectors.actualSection.connectedTo', { host: cfg.server_host ?? '' })
            )
          }
        />
      ) : (
        <FormField label={tr('connectors.actualSection.budget')}>
          <Text size="sm" tone="faint">
            {tr('connectors.actualSection.budgetsAfterSave')}
          </Text>
        </FormField>
      )}
      {cfg.configured && !paused && (
        <ActualCheck
          unsaved={
            !!(urlTyped || secret.trim() || encryption.trim() || headersTyped || cert.trim()) ||
            clearHeaders ||
            clearCert ||
            !!budgetChange
          }
        />
      )}

      <FormField
        label={tr('connectors.actualSection.encryption')}
        htmlFor="conn-actual-encryption"
        required={needsEncryption}
        help={
          cfg.has_encryption_password
            ? tr('connectors.actualSection.encryptionSaved')
            : tr('connectors.actualSection.encryptionHelp')
        }
        error={
          needsEncryption
            ? tr('connectors.actualSection.encryptionNeeded', { name: picked?.name ?? '' })
            : undefined
        }
      >
        <PasswordField
          id="conn-actual-encryption"
          value={encryption}
          placeholder={cfg.has_encryption_password ? '••••••••' : undefined}
          autoComplete="new-password"
          onChange={(e) => setEncryption(e.target.value)}
        />
      </FormField>

      <FormField
        label={tr('connectors.actualSection.proxyHeaders')}
        htmlFor="conn-actual-headers"
        help={
          moved && cfg.has_proxy_headers ? (
            tr('connectors.actualSection.headersMoved')
          ) : clearHeaders ? (
            <>
              {tr('connectors.actualSection.removedOnSave')}{' '}
              <Button size="sm" variant="ghost" onClick={() => setClearHeaders(false)}>
                {tr('connectors.actualSection.keepThem')}
              </Button>
            </>
          ) : headersSaved ? (
            <>
              {tr('connectors.actualSection.headersSaved', {
                names: cfg.proxy_header_names.join(', '),
              })}{' '}
              <Button size="sm" variant="ghost" onClick={() => setClearHeaders(true)}>
                {tr('connectors.common.remove')}
              </Button>
            </>
          ) : (
            tr('connectors.actualSection.headersHelp')
          )
        }
        error={headersValid ? undefined : tr('connectors.actualSection.headersInvalid')}
      >
        <TextArea
          id="conn-actual-headers"
          mono
          rows={2}
          value={headers}
          placeholder={headersSaved ? '••••••••' : 'X-Example-Token: …'} // i18n-ignore
          autoComplete="off"
          spellCheck={false}
          autoCapitalize="none"
          invalid={!headersValid}
          onChange={(e) => {
            setHeaders(e.target.value)
            if (e.target.value.trim()) setClearHeaders(false)
          }}
        />
      </FormField>

      <ActualCertField
        value={cert}
        onChange={setCert}
        fingerprints={cfg.server_certificate_fingerprints ?? []}
        moved={moved}
        clearing={clearCert}
        onClear={setClearCert}
      />

      {saveErr && (
        <Text size="xs" tone="bad">
          {saveErr}
        </Text>
      )}
    </Stack>
  )
}
