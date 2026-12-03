import { useCallback, useEffect, useState } from 'react'
import { authFetch } from '../../../api/client'
import { Stack, Text, FormField, TextField, PasswordField, Select, useSecretReveal } from '../../ui'
import { unrevealed, useConnectorSave, useTouched } from './formSave'
import { revealConnectorSecret } from './secrets'
import { useT, type TFunction } from '../../../i18n'
import { Trans } from '../../../i18n/Trans'

// Yodlee (Envestnet | Yodlee) aggregation connector config over /api/yodlee/*.
//
// Auth model: cobrand login (client_id + secret → cobrand session token) then
// user login (username + password + cobrand token → user session token). Both
// sessions are short-lived (~30min) and refreshed on every sync — the user never
// sees them.
//
// client_id is surfaced (not secret); a blank secret/password field leaves the
// saved value unchanged and the GET echoes only a `has_*` flag — the saved value
// is read back through each field's own eye (GET /api/connectors/yodlee/secret/
// {secret|password}). Save lives in the modal footer — see ./formSave.

interface YodleeStatus {
  configured: boolean
  enabled: boolean
  api_endpoint: string
  has_secret: boolean
  client_id: string
  has_user_credentials: boolean
  username: string
  last_synced_at: string | null
  last_status: string
  last_error: string | null
}

function timeAgo(iso: string | null, t: TFunction): string {
  if (!iso) return t('connectors.yodleeSection.never')
  const ms = Date.now() - new Date(iso).getTime()
  if (Number.isNaN(ms)) return t('connectors.yodleeSection.never')
  const mins = Math.floor(ms / 60000)
  if (mins < 1) return t('connectors.yodleeSection.justNow')
  if (mins < 60) return t('connectors.yodleeSection.minutesAgo', { n: mins })
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return t('connectors.yodleeSection.hoursAgo', { n: hrs })
  return t('connectors.yodleeSection.daysAgo', { n: Math.floor(hrs / 24) })
}

const ENDPOINT_OPTIONS = [
  { value: 'sandbox', labelKey: 'connectors.yodleeSection.endpointSandbox' },
  { value: 'production', labelKey: 'connectors.yodleeSection.endpointProduction' },
]

interface YodleeForm {
  client_id: string
  secret: string
  username: string
  password: string
  api_endpoint: string
}

/** The form as the server last returned it — both the seed for `load()` and the baseline
 *  the footer's Save compares against, so the two can never drift apart. */
function yodleeFormOf(c: YodleeStatus): YodleeForm {
  return {
    client_id: c.client_id || '',
    secret: '',
    username: c.username || '',
    password: '',
    api_endpoint: c.api_endpoint || 'sandbox',
  }
}

export function YodleeSection() {
  const t = useT()
  const [cfg, setCfg] = useState<YodleeStatus | null>(null)
  const [form, setForm] = useState<YodleeForm | null>(null)
  const [error, setError] = useState(false)

  const [saving, setSaving] = useState(false)
  const [saveErr, setSaveErr] = useState<string | null>(null)

  function load() {
    setError(false)
    authFetch('/api/yodlee/status')
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((c: YodleeStatus) => {
        setCfg(c)
        setForm(yodleeFormOf(c))
      })
      .catch(() => setError(true))
  }

  useEffect(load, [])

  async function save(): Promise<boolean> {
    if (!form || !cfg) return false
    setSaving(true)
    setSaveErr(null)
    try {
      const body: Record<string, unknown> = {
        enabled: cfg.configured ? cfg.enabled : true,
        client_id: form.client_id.trim(),
        username: form.username.trim(),
        api_endpoint: form.api_endpoint,
      }
      if (form.secret.trim()) body.secret = form.secret.trim()
      if (form.password.trim()) body.password = form.password.trim()

      const r = await authFetch('/api/yodlee/config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      if (!r.ok) {
        const d = await r.json().catch(() => ({}))
        setSaveErr(d.detail || t('connectors.yodleeSection.saveCredentialsError'))
        return false
      }
      setForm((f) => f && { ...f, secret: '', password: '' })
      load()
      return true
    } catch {
      setSaveErr(t('connectors.yodleeSection.saveUnreachable'))
      return false
    } finally {
      setSaving(false)
    }
  }

  const setSecret = useCallback((v: string) => setForm((f) => f && { ...f, secret: v }), [])
  const secretReveal = useSecretReveal({
    saved: !!cfg?.has_secret,
    value: form?.secret ?? '',
    onChange: setSecret,
    reveal: useCallback(() => revealConnectorSecret('yodlee', 'secret'), []),
  })

  const setPassword = useCallback((v: string) => setForm((f) => f && { ...f, password: v }), [])
  const passwordReveal = useSecretReveal({
    saved: !!cfg?.has_user_credentials,
    value: form?.password ?? '',
    onChange: setPassword,
    reveal: useCallback(() => revealConnectorSecret('yodlee', 'password'), []),
  })

  // Yodlee needs BOTH credential pairs to sync at all (mirrors `YodleeConfigStore.
  // is_configured`: has_secret = client_id + secret, has_user_credentials = username +
  // password). `api_endpoint` has a sane default ('sandbox') and isn't part of that gate, so
  // it stays optional. Typed fresh OR already-saved both count as valid, same as Email's
  // password.
  const clientIdValid = !form || !!form.client_id.trim()
  const secretValid = !form || !!form.secret.trim() || !!cfg?.has_secret
  const usernameValid = !form || !!form.username.trim()
  const passwordValid = !form || !!form.password.trim() || !!cfg?.has_user_credentials
  const clientIdTouched = useTouched()
  const secretTouched = useTouched()
  const usernameTouched = useTouched()
  const passwordTouched = useTouched()

  useConnectorSave({
    ready: !!form && !!cfg && clientIdValid && secretValid && usernameValid && passwordValid,
    values: form && {
      ...form,
      secret: unrevealed(form.secret, secretReveal),
      password: unrevealed(form.password, passwordReveal),
    },
    baseline: cfg ? yodleeFormOf(cfg) : form,
    saving,
    error: saveErr,
    save,
  })

  if (error) {
    return (
      <Text size="sm" tone="bad">
        {t('connectors.yodleeSection.loadError')}
      </Text>
    )
  }
  if (!cfg || !form) {
    return (
      <Text size="sm" tone="faint">
        {t('connectors.common.loading')}
      </Text>
    )
  }

  const set = <K extends keyof YodleeForm>(k: K, v: YodleeForm[K]) =>
    setForm((f) => f && { ...f, [k]: v })

  return (
    <Stack gap="--space-4">
      <Text size="sm" tone="faint">
        <Trans
          k="connectors.yodleeSection.intro"
          values={{
            link: (c) => (
              <a href="https://developer.envestnet.com/yodlee" target="_blank" rel="noreferrer">
                {c}
              </a>
            ),
          }}
        />
      </Text>

      {cfg.configured && !cfg.enabled && (
        <Text size="xs" tone="warn">
          {t('connectors.yodleeSection.pausedNote')}
        </Text>
      )}

      {cfg.configured && (
        <Text size="xs" tone="faint">
          {t('connectors.yodleeSection.lastSynced', { when: timeAgo(cfg.last_synced_at, t) })}
        </Text>
      )}
      {cfg.configured && cfg.last_error && (
        <Text size="xs" tone="bad">
          {t('connectors.common.lastError')} {cfg.last_error}
        </Text>
      )}

      <Text size="sm" tone="ink" weight={600}>
        {t('connectors.yodleeSection.cobrandHeading')}
      </Text>

      <FormField
        label={t('connectors.yodleeSection.clientIdLabel')}
        htmlFor="conn-yodlee-id"
        required
        help={t('connectors.yodleeSection.clientIdHelp')}
        error={
          clientIdTouched.touched && !clientIdValid
            ? t('connectors.yodleeSection.clientIdRequired')
            : undefined
        }
      >
        <TextField
          id="conn-yodlee-id"
          value={form.client_id}
          placeholder="yodlee-client-id"
          onChange={(e) => set('client_id', e.target.value)}
          onBlur={clientIdTouched.onBlur}
        />
      </FormField>

      <FormField
        label={t('connectors.yodleeSection.secretLabel')}
        htmlFor="conn-yodlee-secret"
        required
        help={secretReveal.caption || t('connectors.yodleeSection.secretHelp')}
        error={
          secretReveal.error ||
          (secretTouched.touched && !secretValid
            ? t('connectors.yodleeSection.secretRequired')
            : undefined)
        }
      >
        <PasswordField
          id="conn-yodlee-secret"
          value={form.secret}
          placeholder={
            cfg.has_secret ? '••••••••' : t('connectors.yodleeSection.secretPlaceholder')
          }
          onChange={(e) => set('secret', e.target.value)}
          onBlur={secretTouched.onBlur}
          {...secretReveal.fieldProps}
        />
      </FormField>

      <Text size="sm" tone="ink" weight={600}>
        {t('connectors.yodleeSection.userHeading')}
      </Text>

      <FormField
        label={t('connectors.yodleeSection.usernameLabel')}
        htmlFor="conn-yodlee-user"
        required
        help={t('connectors.yodleeSection.usernameHelp')}
        error={
          usernameTouched.touched && !usernameValid
            ? t('connectors.yodleeSection.usernameRequired')
            : undefined
        }
      >
        <TextField
          id="conn-yodlee-user"
          value={form.username}
          placeholder="yodlee-login-name"
          onChange={(e) => set('username', e.target.value)}
          onBlur={usernameTouched.onBlur}
        />
      </FormField>

      <FormField
        label={t('connectors.yodleeSection.passwordLabel')}
        htmlFor="conn-yodlee-pass"
        required
        help={passwordReveal.caption || t('connectors.yodleeSection.passwordHelp')}
        error={
          passwordReveal.error ||
          (passwordTouched.touched && !passwordValid
            ? t('connectors.yodleeSection.passwordRequired')
            : undefined)
        }
      >
        <PasswordField
          id="conn-yodlee-pass"
          value={form.password}
          placeholder={
            cfg.has_user_credentials
              ? '••••••••'
              : t('connectors.yodleeSection.passwordPlaceholder')
          }
          onChange={(e) => set('password', e.target.value)}
          onBlur={passwordTouched.onBlur}
          {...passwordReveal.fieldProps}
        />
      </FormField>

      <FormField
        label={t('connectors.yodleeSection.endpointLabel')}
        htmlFor="conn-yodlee-endpoint"
        help={t('connectors.yodleeSection.endpointHelp')}
      >
        <Select
          id="conn-yodlee-endpoint"
          value={form.api_endpoint}
          onChange={(e) => set('api_endpoint', e.target.value)}
          options={ENDPOINT_OPTIONS.map((o) => ({ value: o.value, label: t(o.labelKey) }))}
        />
      </FormField>

      {saveErr && (
        <Text size="xs" tone="bad">
          {saveErr}
        </Text>
      )}
    </Stack>
  )
}
