import { useCallback, useEffect, useState } from 'react'
import { authFetch } from '../../../api/client'
import {
  Stack,
  Text,
  Button,
  FormField,
  TextField,
  PasswordField,
  SegmentedControl,
  useSecretReveal,
} from '../../ui'
import { unrevealed, useConnectorSave, useTouched } from './formSave'
import { revealConnectorSecret } from './secrets'
import { ConnectorStatusLine } from './ConnectorStatusLine'
import { ConnectorAccountsList } from './ConnectorAccountsList'
import { SetupStep, type SetupStepState } from './SetupStep'
import { usePlaidLink } from './usePlaidLink'
import { ConnectorNextStep } from './ConnectorNextStep'
import { PlaidBanksStep, type PlaidBank } from './PlaidBanksStep'
import { useT } from '../../../i18n'
import { Trans } from '../../../i18n/Trans'

// Plaid connector setup over /api/plaid/* — three numbered steps, in the order a new user must
// follow: ① the API keys (client_id + write-only secret + environment), ② link a bank (Hosted
// Link, see ./usePlaidLink — "Link bank" saves unsaved keys first, so there is no "Save or Link
// first?" question), ③ choose which of the bank's accounts to track (ConnectorAccountsList).
// The secret is read back through its own eye (GET /api/connectors/plaid/secret/secret); the
// access token stays write-only. Fetching/booking transactions is Lucius's job (the list's
// "Next" step opens the sync Automation). The footer Save (./formSave) stays for editing keys
// later; the unified /api/connectors PATCH owns the card-header enable toggle.

interface PlaidStatus {
  configured: boolean
  enabled: boolean
  environment: string
  has_secret: boolean
  client_id: string
  has_access_token: boolean
  last_synced_at: string | null
  last_status: string
  last_error: string | null
  /** The last fetch reached some banks but not others — which, and why. */
  last_caution?: string | null
  banks: PlaidBank[]
}

interface PlaidForm {
  client_id: string
  secret: string
  environment: string
}

/** The server's values as a form — the seed for `load()` AND the baseline the footer's
 *  Save compares against, so the two can never drift apart. */
function plaidFormOf(c: PlaidStatus): PlaidForm {
  return {
    client_id: c.client_id || '',
    secret: '',
    environment: c.environment || 'sandbox',
  }
}

const ENV_OPTIONS = [
  { value: 'sandbox', labelKey: 'connectors.plaidSection.envSandbox' },
  { value: 'production', labelKey: 'connectors.plaidSection.envProduction' },
]

const ENV_HELP: Record<string, string> = {
  sandbox: 'connectors.plaidSection.envSandboxHelp',
  production: 'connectors.plaidSection.envProductionHelp',
}

export function PlaidSection() {
  const t = useT()
  const [cfg, setCfg] = useState<PlaidStatus | null>(null)
  const [form, setForm] = useState<PlaidForm | null>(null)
  const [error, setError] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveErr, setSaveErr] = useState<string | null>(null)
  const [editingKeys, setEditingKeys] = useState(false)
  // Step ③'s list reports how many of the bank's accounts are linked — step ④ depends on it.
  const [counts, setCounts] = useState({ linked: 0, total: 0, live: false })
  // Bumped when a bank is removed, so step ③ re-reads the accounts that are left.
  const [banksVersion, setBanksVersion] = useState(0)

  function load() {
    setError(false)
    authFetch('/api/plaid/status')
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((c: PlaidStatus) => {
        setCfg(c)
        setForm(plaidFormOf(c))
      })
      .catch(() => setError(true))
  }

  useEffect(load, [])
  const link = usePlaidLink(load)

  async function save(): Promise<boolean> {
    if (!form || !cfg) return false
    setSaving(true)
    setSaveErr(null)
    try {
      const body: Record<string, unknown> = {
        enabled: cfg.configured ? cfg.enabled : true,
        client_id: form.client_id.trim(),
        environment: form.environment,
      }
      if (form.secret.trim()) body.secret = form.secret.trim()
      const r = await authFetch('/api/plaid/config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      if (!r.ok) {
        const d = await r.json().catch(() => ({}))
        setSaveErr(d.detail || t('connectors.plaidSection.saveFailed'))
        return false
      }
      setForm((f) => f && { ...f, secret: '' })
      setEditingKeys(false)
      load()
      return true
    } catch {
      setSaveErr(t('connectors.plaidSection.saveUnreachable'))
      return false
    } finally {
      setSaving(false)
    }
  }

  const setSecret = useCallback((v: string) => setForm((f) => f && { ...f, secret: v }), [])
  const secret = useSecretReveal({
    saved: !!cfg?.has_secret,
    value: form?.secret ?? '',
    onChange: setSecret,
    reveal: useCallback(() => revealConnectorSecret('plaid', 'secret'), []),
  })

  const clientIdValid = !form || !!form.client_id.trim()
  const secretValid = !form || !!form.secret.trim() || !!cfg?.has_secret
  const secretTouched = useTouched()

  useConnectorSave({
    ready: !!form && !!cfg && clientIdValid && secretValid,
    values: form && { ...form, secret: unrevealed(form.secret, secret) },
    baseline: cfg ? plaidFormOf(cfg) : form,
    saving,
    error: saveErr,
    save,
  })

  if (error) {
    return (
      <Text size="sm" tone="bad">
        {t('connectors.plaidSection.loadFailed')}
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

  const keysEntered = !!form.client_id.trim() && (!!form.secret.trim() || cfg.has_secret)
  const keysDirty =
    form.client_id.trim() !== (cfg.client_id || '') ||
    form.environment !== cfg.environment ||
    !!form.secret.trim()
  const keysSaved = cfg.has_secret && !keysDirty
  const showKeyFields = !cfg.has_secret || editingKeys || keysDirty
  // A link this page just completed counts at once — not only after the status reload lands.
  const linked = cfg.has_access_token || link.justLinked

  /** Link bank saves unsaved keys first — never a "Save or Link first?" choice. */
  async function linkBank() {
    if (!keysSaved && !(await save())) return
    await link.start()
  }

  const keysState: SetupStepState = keysSaved ? 'done' : 'current'
  const linkState: SetupStepState = linked ? 'done' : keysEntered ? 'current' : 'todo'
  const hasLinkedAccount = counts.live && counts.linked > 0
  const accountsState: SetupStepState = hasLinkedAccount ? 'done' : linked ? 'current' : 'todo'
  const syncState: SetupStepState = hasLinkedAccount ? 'current' : 'todo'
  const set = <K extends keyof PlaidForm>(k: K, v: PlaidForm[K]) =>
    setForm((f) => f && { ...f, [k]: v })

  return (
    <Stack gap="--space-4">
      <Text size="sm" tone="muted">
        <Trans
          k="connectors.plaidSection.intro"
          values={{
            link: (c) => (
              <a href="https://dashboard.plaid.com" target="_blank" rel="noreferrer">
                {c}
              </a>
            ),
          }}
        />
      </Text>

      {cfg.configured && !cfg.enabled && (
        <Text size="xs" tone="warn">
          {t('connectors.plaidSection.paused')}
        </Text>
      )}
      {cfg.last_error && (
        <Text size="xs" tone="bad">
          {t('connectors.common.lastError')} {cfg.last_error}
        </Text>
      )}

      <SetupStep
        n={1}
        title={t('connectors.plaidSection.stepKeys')}
        state={keysState}
        aside={
          !showKeyFields && (
            <Button size="sm" variant="ghost" onClick={() => setEditingKeys(true)}>
              {t('connectors.plaidSection.editKeys')}
            </Button>
          )
        }
      >
        {showKeyFields ? (
          <Stack gap="--space-3">
            <Text size="xs" tone="faint">
              {t('connectors.plaidSection.keysWhere')}
            </Text>
            <FormField
              label={t('connectors.plaidSection.clientId')}
              htmlFor="conn-plaid-id"
              required
            >
              <TextField
                id="conn-plaid-id"
                value={form.client_id}
                placeholder={t('connectors.plaidSection.clientIdPlaceholder')}
                onChange={(e) => set('client_id', e.target.value)}
              />
            </FormField>
            <FormField
              label={t('connectors.plaidSection.secret')}
              htmlFor="conn-plaid-secret"
              required
              help={secret.caption || undefined}
              error={
                secret.error ||
                (secretTouched.touched && !secretValid
                  ? t('connectors.plaidSection.secretRequired')
                  : undefined)
              }
            >
              <PasswordField
                id="conn-plaid-secret"
                value={form.secret}
                placeholder={
                  cfg.has_secret ? '••••••••' : t('connectors.plaidSection.secretPlaceholder')
                }
                onChange={(e) => set('secret', e.target.value)}
                onBlur={secretTouched.onBlur}
                {...secret.fieldProps}
              />
            </FormField>
            <Stack gap="--space-1">
              <Text size="xs" tone="ink" weight={500}>
                {t('connectors.plaidSection.environment')}
              </Text>
              <SegmentedControl
                ariaLabel={t('connectors.plaidSection.environment')}
                options={ENV_OPTIONS.map((o) => ({ value: o.value, label: t(o.labelKey) }))}
                value={form.environment}
                onChange={(v) => set('environment', v)}
              />
              <Text size="xs" tone="faint">
                {ENV_HELP[form.environment] ? t(ENV_HELP[form.environment] ?? '') : undefined}
              </Text>
            </Stack>
            {saveErr && (
              <Text size="xs" tone="bad">
                {saveErr}
              </Text>
            )}
          </Stack>
        ) : (
          <Text size="xs" tone="muted">
            {t('connectors.plaidSection.keysSummary', {
              env:
                cfg.environment === 'production'
                  ? t('connectors.plaidSection.envProduction')
                  : t('connectors.plaidSection.envSandbox'),
              last4: cfg.client_id.slice(-4),
            })}
          </Text>
        )}
      </SetupStep>

      <PlaidBanksStep
        banks={cfg.banks ?? []}
        caution={cfg.last_caution ?? null}
        state={linkState}
        link={link}
        keysEntered={keysEntered}
        saving={saving}
        onLink={() => void linkBank()}
        onChanged={() => {
          load()
          setBanksVersion((v) => v + 1)
        }}
      />

      <SetupStep n={3} title={t('connectors.plaidSection.stepAccounts')} state={accountsState}>
        <Stack gap="--space-3">
          <ConnectorAccountsList
            key={`${link.linkCount}-${banksVersion}`}
            provider="plaid"
            providerLabel="Plaid"
            embedded
            onCounts={(c) => {
              setCounts(c)
              // The list's live read is what discovers a bank whose sign-in expired — re-read
              // the status so its Reconnect shows now, not on the next visit.
              load()
            }}
            notConfiguredText={{
              title: t('connectors.plaidSection.noBankTitle'),
              body: t('connectors.plaidSection.noBankBody'),
            }}
          />
        </Stack>
      </SetupStep>

      <SetupStep n={4} title={t('connectors.plaidSection.stepSync')} state={syncState}>
        <Stack gap="--space-2">
          {hasLinkedAccount ? (
            <ConnectorNextStep
              provider="plaid"
              providerLabel="Plaid"
              linkedCount={counts.linked}
              unlinkedCount={counts.total - counts.linked}
              bare
            />
          ) : (
            <Text size="xs" tone="muted">
              {t('connectors.plaidSection.linkAccountFirst')}
            </Text>
          )}
          {cfg.last_synced_at && (
            <ConnectorStatusLine lastSyncedAt={cfg.last_synced_at} lastStatus={cfg.last_status} />
          )}
        </Stack>
      </SetupStep>
    </Stack>
  )
}
