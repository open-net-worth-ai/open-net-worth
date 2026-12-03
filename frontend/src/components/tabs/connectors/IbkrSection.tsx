import { useCallback, useEffect, useState } from 'react'
import { authFetch } from '../../../api/client'
import { Stack, Text, FormField, PasswordField, TextField, useSecretReveal } from '../../ui'
import { unrevealed, useConnectorSave, useTouched } from './formSave'
import { revealConnectorSecret } from './secrets'
import { ConnectorStatusLine } from './ConnectorStatusLine'
import { ConnectorAccountsList } from './ConnectorAccountsList'
import { useT } from '../../../i18n'
import { Trans } from '../../../i18n/Trans'

// IBKR (Interactive Brokers) Flex Web Service connector config over /api/ibkr/*.
// The Flex token is a secret — GET only echoes `has_token`; a blank token field leaves the
// saved value unchanged, and the saved token is read back through the eye (GET
// /api/connectors/ibkr/secret/flex_token). The query ID (not a secret) is shown/editable.
// S1 is read-only by construction: the Flex token cannot place orders. Fetching activity is
// now Lucius's job via a template (see the connector page's Automate button).

interface IbkrStatus {
  configured: boolean
  has_token: boolean
  flex_query_id: string
  enabled: boolean
  last_synced_at: string | null
  last_status: string
  last_error: string | null
}

interface IbkrForm {
  flex_token: string
  flex_query_id: string
}

/** The form as the server last returned it — both the seed for `load()` and the baseline
 *  the footer's Save compares against, so the two can never drift apart. */
function ibkrFormOf(c: IbkrStatus): IbkrForm {
  return {
    flex_token: '',
    flex_query_id: c.flex_query_id || '',
  }
}

export function IbkrSection() {
  const t = useT()
  const [cfg, setCfg] = useState<IbkrStatus | null>(null)
  const [form, setForm] = useState<IbkrForm | null>(null)
  const [error, setError] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveErr, setSaveErr] = useState<string | null>(null)

  function load() {
    setError(false)
    authFetch('/api/ibkr/status')
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((c: IbkrStatus) => {
        setCfg(c)
        setForm(ibkrFormOf(c))
      })
      .catch(() => setError(true))
  }

  useEffect(load, [])

  async function save(): Promise<boolean> {
    if (!form || !cfg) return false
    setSaving(true)
    setSaveErr(null)
    try {
      const body: Record<string, unknown> = { enabled: cfg.configured ? cfg.enabled : true }
      const token = form.flex_token.trim()
      const qid = form.flex_query_id.trim()
      if (token) body.flex_token = token
      if (qid) body.flex_query_id = qid

      const r = await authFetch('/api/ibkr/config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      if (!r.ok) {
        const d = await r.json().catch(() => ({}))
        setSaveErr(d.detail || t('connectors.ibkrSection.saveError'))
        return false
      }
      setForm((f) => f && { ...f, flex_token: '' })
      load()
      return true
    } catch {
      setSaveErr(t('connectors.ibkrSection.saveUnreachable'))
      return false
    } finally {
      setSaving(false)
    }
  }

  const setToken = useCallback((v: string) => setForm((f) => f && { ...f, flex_token: v }), [])
  const token = useSecretReveal({
    saved: !!cfg?.has_token,
    value: form?.flex_token ?? '',
    onChange: setToken,
    reveal: useCallback(() => revealConnectorSecret('ibkr', 'flex_token'), []),
  })

  const tokenValid = !form || !!form.flex_token.trim() || !!cfg?.has_token
  const flexQueryIdValid = !form || !!form.flex_query_id.trim()
  const tokenTouched = useTouched()
  const flexQueryIdTouched = useTouched()

  useConnectorSave({
    ready: !!form && !!cfg && tokenValid && flexQueryIdValid,
    values: form && { ...form, flex_token: unrevealed(form.flex_token, token) },
    baseline: cfg ? ibkrFormOf(cfg) : form,
    saving,
    error: saveErr,
    save,
  })

  if (error) {
    return (
      <Text size="sm" tone="bad">
        {t('connectors.ibkrSection.loadError')}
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

  const set = <K extends keyof IbkrForm>(k: K, v: IbkrForm[K]) =>
    setForm((f) => f && { ...f, [k]: v })

  return (
    <Stack gap="--space-4">
      <Text size="sm" tone="faint">
        <Trans
          k="connectors.ibkrSection.intro"
          values={{
            link: (c) => (
              <a href="https://www.interactivebrokers.com/" target="_blank" rel="noreferrer">
                {c}
              </a>
            ),
            b: (c) => <strong>{c}</strong>,
          }}
        />
      </Text>

      {cfg.configured && !cfg.enabled && (
        <Text size="xs" tone="warn">
          {t('connectors.ibkrSection.pausedNote')}
        </Text>
      )}

      <ConnectorStatusLine lastSyncedAt={cfg.last_synced_at} lastStatus={cfg.last_status} />
      {cfg.last_error && (
        <Text size="xs" tone="bad">
          {t('connectors.common.lastError')} {cfg.last_error}
        </Text>
      )}

      <FormField
        label={t('connectors.ibkrSection.tokenLabel')}
        htmlFor="conn-ibkr-token"
        required
        help={token.caption || t('connectors.ibkrSection.tokenHelp')}
        error={
          token.error ||
          (tokenTouched.touched && !tokenValid
            ? t('connectors.ibkrSection.tokenRequired')
            : undefined)
        }
      >
        <PasswordField
          id="conn-ibkr-token"
          value={form.flex_token}
          placeholder={cfg.has_token ? '••••••••' : t('connectors.ibkrSection.tokenPlaceholder')}
          onChange={(e) => set('flex_token', e.target.value)}
          onBlur={tokenTouched.onBlur}
          {...token.fieldProps}
        />
      </FormField>

      <FormField
        label={t('connectors.ibkrSection.queryIdLabel')}
        htmlFor="conn-ibkr-queryid"
        required
        help={t('connectors.ibkrSection.queryIdHelp')}
        error={
          flexQueryIdTouched.touched && !flexQueryIdValid
            ? t('connectors.ibkrSection.queryIdRequired')
            : undefined
        }
      >
        <TextField
          id="conn-ibkr-queryid"
          value={form.flex_query_id}
          placeholder={t('connectors.ibkrSection.queryIdPlaceholder')}
          onChange={(e) => set('flex_query_id', e.target.value)}
          onBlur={flexQueryIdTouched.onBlur}
        />
      </FormField>

      {saveErr && (
        <Text size="xs" tone="bad">
          {saveErr}
        </Text>
      )}

      <ConnectorAccountsList provider="ibkr" providerLabel="Interactive Brokers" />

      <Text size="xs" tone="faint">
        {t('connectors.ibkrSection.readOnlyNote')}
      </Text>
    </Stack>
  )
}
