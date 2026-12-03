import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { authFetch } from '../../../api/client'
import {
  clearEnableBankingReturnError,
  enableBankingReturnUrl,
  openBankPageTab,
  peekEnableBankingReturnError,
  useFinishingBankLink,
} from './bankPage'
import {
  Stack,
  Cluster,
  Text,
  Button,
  FormField,
  TextField,
  PasswordField,
  TextArea,
  Select,
  useSecretReveal,
  Loading,
} from '../../ui'
import { unrevealed, useConnectorSave, useTouched } from './formSave'
import { revealConnectorSecret } from './secrets'
import { ConnectorStatusLine } from './ConnectorStatusLine'
import { BankHandoff } from './BankHandoff'
import { ConnectorAccountsList } from './ConnectorAccountsList'
import { Icons } from './icons'
import { EnableBankingBanks } from './EnableBankingBanks'
import { accessEnded, type EnableBankingBank } from './enableBankingBank'
import { SetupStep, type SetupStepState } from './SetupStep'
import { useLocale, useT } from '../../../i18n'
import { Trans } from '../../../i18n/Trans'

// Enable Banking (EU PSD2 open banking) connector config over /api/enable-banking/* (per-
// provider plane), mirroring PlaidSection. A blank private-key field leaves the saved creds
// unchanged and the GET echoes only `has_credentials` — the saved key is read back through
// the field's own eye (GET /api/connectors/enable_banking/secret/private_key).
// The bank LINK flow opens an Enable-Banking-returned consent URL in a new tab where the user
// authenticates at their bank; the post-consent authorization code is then pasted back here to
// complete the session. This form owns the config fields (creds / bank / enable) + Link +
// Complete; fetching transactions is now Lucius's job via a template (see
// the connector page's Automate button) — the unified /api/connectors PATCH owns the card-header enable
// toggle. Save lives in the modal footer — see ./formSave.

interface EnableBankingStatus {
  configured: boolean
  enabled: boolean
  has_credentials: boolean
  application_id: string
  aspsp: string
  country: string
  has_session: boolean
  banks: EnableBankingBank[]
  last_synced_at: string | null
  last_status: string
  last_error: string | null
  last_caution?: string | null
}

interface Institution {
  id: string
  name: string
  country: string | null
  logo: string | null
}

// Enable Banking covers the EEA and the UK; names come from the browser, in the user's language.
const COUNTRY_CODES = [
  'AT',
  'BE',
  'BG',
  'HR',
  'CY',
  'CZ',
  'DK',
  'EE',
  'FI',
  'FR',
  'DE',
  'GR',
  'HU',
  'IS',
  'IE',
  'IT',
  'LV',
  'LI',
  'LT',
  'LU',
  'MT',
  'NL',
  'NO',
  'PL',
  'PT',
  'RO',
  'SK',
  'SI',
  'ES',
  'SE',
  'GB',
]

// Country NAMES follow the interface language; the option values stay the ISO codes.
function countryName(code: string, locale: string): string {
  try {
    return new Intl.DisplayNames([locale], { type: 'region' }).of(code) || code
  } catch {
    return code
  }
}

function countryOptions(locale: string) {
  return COUNTRY_CODES.map((code) => ({
    value: code,
    label: countryName(code, locale),
  })).sort((a, b) => a.label.localeCompare(b.label, locale))
}

interface EnableBankingForm {
  application_id: string
  private_key: string
}

/** The form as the server last returned it — both the seed for `load()` and the baseline
 *  the footer's Save compares against, so the two can never drift apart. */
function enableBankingFormOf(c: EnableBankingStatus): EnableBankingForm {
  return {
    application_id: c.application_id || '',
    private_key: '',
  }
}

export function EnableBankingSection({ initialCountry }: { initialCountry?: string }) {
  const t = useT()
  const locale = useLocale()
  const countryOpts = useMemo(() => countryOptions(locale), [locale])
  const nameOfCountry = useCallback((code: string) => countryName(code, locale), [locale])
  const [cfg, setCfg] = useState<EnableBankingStatus | null>(null)
  const [form, setForm] = useState<EnableBankingForm | null>(null)
  const [error, setError] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveErr, setSaveErr] = useState<string | null>(null)

  // Bank-link flow state.
  const startCountry = useRef((initialCountry || 'FI').toUpperCase())
  const [country, setCountry] = useState(startCountry.current)
  const [institutions, setInstitutions] = useState<Institution[]>([])
  const [aspsp, setAspsp] = useState('')
  const [loadingBanks, setLoadingBanks] = useState(false)
  // A failed return from the bank lands here with its reason (ConnectorsTab keeps it).
  const [linkErr, setLinkErr] = useState<string | null>(peekEnableBankingReturnError)
  // Listing a country's banks has its own line: loading them on open must not wipe the reason
  // a bank return failed.
  const [banksErr, setBanksErr] = useState<string | null>(null)
  // Shown once: the reason from a failed bank return stays in this form, not the next one.
  useEffect(() => clearEnableBankingReturnError(), [])
  const [linking, setLinking] = useState(false)
  // After Link bank: whether the bank will bring the user back here (the app's URL is
  // registered), or to the old https://localhost/connectors page they copy the code from.
  const [returnsToApp, setReturnsToApp] = useState<boolean | null>(null)
  // The bank's consent page, kept on screen once a link starts: a blocked tab, a mini-window
  // browser or an iOS home-screen app leaves no tab, so the link is the way to the bank.
  const [bankLink, setBankLink] = useState<{ url: string; opened: boolean; bank: string } | null>(
    null,
  )
  // Enable Banking refused this app's address. Step 1 holds the address to add; this keeps the
  // bank to retry with a code.
  const [unregistered, setUnregistered] = useState<{ target?: EnableBankingBank } | null>(null)
  const redirectRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (unregistered) redirectRef.current?.scrollIntoView?.({ block: 'center', behavior: 'smooth' })
  }, [unregistered])
  const [copied, setCopied] = useState(false)
  const [showPaste, setShowPaste] = useState(false)
  const [editingSetup, setEditingSetup] = useState(false)
  const [renewingKey, setRenewingKey] = useState<string | null>(null)
  // Post-consent code → session exchange.
  const [authCode, setAuthCode] = useState('')
  const [completing, setCompleting] = useState(false)

  function load() {
    setError(false)
    authFetch('/api/enable-banking/status')
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((c: EnableBankingStatus) => {
        setCfg(c)
        setForm(enableBankingFormOf(c))
        const code = c.country || startCountry.current
        if (c.country) setCountry(c.country)
        if (c.has_credentials) void loadBanks(code, c.aspsp)
      })
      .catch(() => setError(true))
  }

  useEffect(load, [])

  // Back from the bank, this page opens while the link is still being finished; once it is,
  // re-read the banks (the Accounts list below re-reads with them).
  const finishing = useFinishingBankLink('enable_banking')
  const wasFinishing = useRef(finishing)
  useEffect(() => {
    if (wasFinishing.current && !finishing) load()
    wasFinishing.current = finishing
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finishing])

  async function save(): Promise<boolean> {
    if (!form || !cfg) return false
    setSaving(true)
    setSaveErr(null)
    try {
      const body: Record<string, unknown> = {
        enabled: cfg.configured ? cfg.enabled : true,
        application_id: form.application_id.trim(),
      }
      if (form.private_key.trim()) body.private_key = form.private_key.trim()
      const r = await authFetch('/api/enable-banking/config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      if (!r.ok) {
        const d = await r.json().catch(() => ({}))
        setSaveErr(d.detail || t('connectors.enableBankingSection.saveFailed'))
        return false
      }
      setForm((f) => f && { ...f, private_key: '' })
      load()
      return true
    } catch {
      setSaveErr(t('connectors.enableBankingSection.saveUnreachable'))
      return false
    } finally {
      setSaving(false)
    }
  }

  async function loadBanks(code: string, keep?: string) {
    setLoadingBanks(true)
    setBanksErr(null)
    setInstitutions([])
    setAspsp('')
    try {
      const r = await authFetch(
        `/api/enable-banking/institutions?country=${encodeURIComponent(code)}`,
      )
      if (!r.ok) {
        const d = await r.json().catch(() => ({}))
        setBanksErr(d.detail || t('connectors.enableBankingSection.listFailed'))
        return
      }
      const data = (await r.json()) as { institutions: Institution[] }
      const banks = data.institutions || []
      setInstitutions(banks)
      const pick = banks.find((i) => i.id === keep) ?? banks[0]
      if (pick) setAspsp(pick.id)
    } finally {
      setLoadingBanks(false)
    }
  }

  function chooseCountry(code: string) {
    setCountry(code)
    if (cfg?.has_credentials) void loadBanks(code)
  }

  /** Start a consent: for the picked bank, or — Renew on a listed one — for that bank.
   *  `withCode`: the user chose to link by pasting the code (no address of ours is sent). */
  async function linkBank(target?: EnableBankingBank, withCode = false) {
    const bank = target ? target.aspsp : aspsp
    const code = target ? target.country : country
    if (!bank) return
    const tab = openBankPageTab()
    let opened = false
    setLinking(true)
    setRenewingKey(target?.key ?? null)
    setLinkErr(null)
    setUnregistered(null)
    setBankLink(null)
    try {
      const r = await authFetch('/api/enable-banking/link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          aspsp: bank,
          country: code,
          redirect: withCode ? '' : enableBankingReturnUrl(),
        }),
      })
      if (!r.ok) {
        const d = await r.json().catch(() => ({}))
        if (d.detail?.code === 'redirect_not_registered') {
          setUnregistered({ target })
          // The code field would be a second way round; the link below is the one offered.
          setShowPaste(false)
          setReturnsToApp(null)
          return
        }
        setLinkErr(
          (typeof d.detail === 'string' ? d.detail : d.detail?.message) ||
            t('connectors.enableBankingSection.startFailed'),
        )
        return
      }
      const data = (await r.json()) as { url: string; returns_to_app?: boolean }
      setReturnsToApp(data.returns_to_app === true)
      if (data.url) {
        opened = tab.go(data.url)
        setBankLink({ url: data.url, opened, bank })
      }
      load()
    } finally {
      if (!opened) tab.cancel()
      setLinking(false)
      setRenewingKey(null)
    }
  }

  async function completeLink() {
    if (!authCode.trim()) return
    setCompleting(true)
    setLinkErr(null)
    try {
      const r = await authFetch('/api/enable-banking/complete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: authCode.trim() }),
      })
      if (!r.ok) {
        const d = await r.json().catch(() => ({}))
        setLinkErr(d.detail || t('connectors.enableBankingSection.completeFailed'))
        return
      }
      setAuthCode('')
      load()
    } finally {
      setCompleting(false)
    }
  }

  const setPrivateKey = useCallback(
    (v: string) => setForm((f) => f && { ...f, private_key: v }),
    [],
  )
  const privateKeyReveal = useSecretReveal({
    saved: !!cfg?.has_credentials,
    value: form?.private_key ?? '',
    onChange: setPrivateKey,
    reveal: useCallback(() => revealConnectorSecret('enable_banking', 'private_key'), []),
  })

  const applicationIdValid = !form || !!form.application_id.trim()
  const privateKeyValid = !form || !!form.private_key.trim() || !!cfg?.has_credentials
  const applicationIdTouched = useTouched()
  const privateKeyTouched = useTouched()

  useConnectorSave({
    ready: !!form && !!cfg && applicationIdValid && privateKeyValid,
    values: form && { ...form, private_key: unrevealed(form.private_key, privateKeyReveal) },
    baseline: cfg ? enableBankingFormOf(cfg) : form,
    saving,
    error: saveErr,
    save,
  })

  if (error) {
    return (
      <Text size="sm" tone="bad">
        {t('connectors.enableBankingSection.loadFailed')}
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

  // The paste fallback stays folded away unless asked for, or unless this link chose it.
  const pasteOpen = showPaste || returnsToApp === false
  const banks = cfg.banks ?? []
  // Picking a bank that is already listed renews it (the server swaps the consent in).
  const renewing = banks.some((b) => b.aspsp === aspsp && b.country === country)
  // A consent past its end date, or a fetch the bank refused: access has run out somewhere.
  const consentExpired =
    banks.some((b) => accessEnded(b)) ||
    (cfg.has_session && /401|403|expired|unauthori[sz]ed|consent/i.test(cfg.last_error || ''))
  const appChanged = banks.filter((b) => b.access_ended === 'app_changed').length
  // Typing another app's ID while banks are linked under this one: say what Save will do.
  const switchingApp =
    !!form &&
    !!cfg.application_id &&
    !!form.application_id.trim() &&
    form.application_id.trim() !== cfg.application_id &&
    banks.some((b) => !b.access_ended)
  // What the last fetch couldn't read, less what a bank row below already says.
  const flagged = banks.filter((b) => accessEnded(b)).map((b) => b.aspsp)
  const caution = (cfg.last_caution ?? '')
    .split('; ')
    .filter((part) => part && !flagged.some((name) => name && part.startsWith(name)))
    .join('; ')
  // Step 1 stays open until its keys are saved, while being edited, or when Enable Banking
  // refused its Redirect URL (then only that field shows, unless the keys are being edited).
  const setupOpen = !cfg.has_credentials || editingSetup || Boolean(unregistered)
  const onlyRedirect = Boolean(unregistered) && cfg.has_credentials && !editingSetup
  // Keys saved but Enable Banking doesn't know the address: step 1 isn't done after all.
  const keysState: SetupStepState = cfg.has_credentials && !unregistered ? 'done' : 'current'
  const linkState: SetupStepState = cfg.has_session
    ? 'done'
    : cfg.has_credentials
      ? 'current'
      : 'todo'
  const redirectUrl = enableBankingReturnUrl()
  function copyRedirect() {
    // Absent over plain http on another host: the value is on screen and selectable anyway.
    navigator.clipboard?.writeText(redirectUrl).catch(() => {})
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1500)
  }

  const redirectField = (
    <div ref={redirectRef}>
      <FormField
        label={t('connectors.enableBankingSection.redirectUrl')}
        help={t('connectors.enableBankingSection.redirectHelp')}
        error={
          unregistered ? (
            <Trans
              k="connectors.enableBankingSection.redirectUnknown"
              values={{
                link: (c) => (
                  <a
                    href="https://enablebanking.com/cp/applications"
                    target="_blank"
                    rel="noreferrer"
                  >
                    {c}
                  </a>
                ),
              }}
            />
          ) : undefined
        }
      >
        <Cluster gap="--space-2" align="center" wrap={false}>
          <code className="eb-url">{redirectUrl}</code>
          <Button
            size="sm"
            aria-label={t('connectors.enableBankingSection.copyRedirect')}
            onClick={copyRedirect}
          >
            {copied ? <Icons.check /> : <Icons.copy />}
            {copied ? t('connectors.common.copied') : t('connectors.common.copy')}
          </Button>
        </Cluster>
      </FormField>
    </div>
  )

  const set = <K extends keyof EnableBankingForm>(k: K, v: EnableBankingForm[K]) =>
    setForm((f) => f && { ...f, [k]: v })

  return (
    <Stack gap="--space-4" className="gc-form">
      <Text size="sm" tone="faint">
        {t('connectors.enableBankingSection.intro')}
      </Text>

      {cfg.configured && !cfg.enabled && (
        <Text size="xs" tone="warn">
          {t('connectors.enableBankingSection.paused')}
        </Text>
      )}
      <ConnectorStatusLine lastSyncedAt={cfg.last_synced_at} lastStatus={cfg.last_status} />
      {cfg.last_error && !consentExpired && (
        <Text size="xs" tone="bad">
          {t('connectors.common.lastError')} {cfg.last_error}
        </Text>
      )}
      {caution && (
        <Text size="xs" tone="warn">
          {t('connectors.enableBankingSection.caution', { caution })}
        </Text>
      )}

      <SetupStep
        n={1}
        title={t('connectors.enableBankingSection.stepRegister')}
        state={keysState}
        aside={
          cfg.has_credentials && !setupOpen ? (
            <Button size="sm" variant="ghost" onClick={() => setEditingSetup(true)}>
              {t('connectors.common.edit')}
            </Button>
          ) : undefined
        }
      >
        {onlyRedirect ? (
          redirectField
        ) : setupOpen ? (
          <Stack gap="--space-3">
            <Text size="xs" tone="muted">
              <Trans
                k="connectors.enableBankingSection.createApp"
                values={{
                  link: (c) => (
                    <a
                      href="https://enablebanking.com/cp/applications"
                      target="_blank"
                      rel="noreferrer"
                    >
                      {c}
                    </a>
                  ),
                }}
              />
            </Text>
            {redirectField}
            <FormField
              label={t('connectors.enableBankingSection.applicationId')}
              htmlFor="conn-eb-id"
              required
              error={
                applicationIdTouched.touched && !applicationIdValid
                  ? t('connectors.enableBankingSection.applicationIdRequired')
                  : undefined
              }
            >
              <TextField
                id="conn-eb-id"
                value={form.application_id}
                placeholder="00000000-0000-0000-0000-000000000000"
                onChange={(e) => set('application_id', e.target.value)}
                onBlur={applicationIdTouched.onBlur}
              />
            </FormField>
            {switchingApp && (
              <Text size="xs" tone="warn">
                {t('connectors.enableBankingSection.switchingApp')}
              </Text>
            )}
            <FormField
              label={t('connectors.enableBankingSection.privateKey')}
              htmlFor="conn-eb-key"
              required
              help={
                privateKeyReveal.caption ||
                (switchingApp
                  ? t('connectors.enableBankingSection.privateKeyNewApp')
                  : cfg.has_credentials
                    ? t('connectors.enableBankingSection.privateKeySaved')
                    : t('connectors.enableBankingSection.privateKeyPaste'))
              }
              error={
                privateKeyReveal.error ||
                (privateKeyTouched.touched && !privateKeyValid
                  ? t('connectors.enableBankingSection.privateKeyRequired')
                  : undefined)
              }
            >
              {cfg.has_credentials ? (
                // The eye belongs on this branch only — it's the one with a saved value to
                // reveal. A revealed PEM key is multi-line; that's acceptable in this
                // single-line input (it scrolls), and switching to a TextArea on reveal would
                // remount the field and drop focus.
                <PasswordField
                  id="conn-eb-key"
                  value={form.private_key}
                  placeholder="••••••••"
                  onChange={(e) => set('private_key', e.target.value)}
                  onBlur={privateKeyTouched.onBlur}
                  {...privateKeyReveal.fieldProps}
                />
              ) : (
                <TextArea
                  id="conn-eb-key"
                  rows={4}
                  value={form.private_key}
                  placeholder="-----BEGIN PRIVATE KEY----- …" // i18n-ignore
                  onChange={(e) => set('private_key', e.target.value)}
                  onBlur={privateKeyTouched.onBlur}
                />
              )}
            </FormField>
            {!cfg.has_credentials && (
              <Text size="xs" tone="faint">
                {t('connectors.enableBankingSection.clickSave')}
              </Text>
            )}
            {saveErr && (
              <Text size="xs" tone="bad">
                {saveErr}
              </Text>
            )}
          </Stack>
        ) : (
          <Text size="xs" tone="muted">
            {t('connectors.enableBankingSection.setupSummary', {
              id: cfg.application_id.slice(0, 8),
            })}
          </Text>
        )}
      </SetupStep>

      <SetupStep n={2} title={t('connectors.enableBankingSection.stepLink')} state={linkState}>
        <Stack gap="--space-3">
          {consentExpired && (
            <Text size="xs" tone="warn">
              {appChanged > 1 && appChanged === banks.length
                ? t('connectors.enableBankingSection.allAppChanged')
                : appChanged
                  ? t('connectors.enableBankingSection.someAppChanged', { count: appChanged })
                  : t('connectors.enableBankingSection.accessEnded')}
            </Text>
          )}
          {banks.length > 0 ? (
            <>
              <EnableBankingBanks
                banks={banks}
                countryName={nameOfCountry}
                renewing={renewingKey}
                busy={linking}
                onRenew={(bank) => void linkBank(bank)}
                onChanged={load}
              />
              <Text size="xs" tone="muted">
                {t('connectors.enableBankingSection.accessLasts')}
              </Text>
            </>
          ) : (
            <Text size="xs" tone={cfg.has_credentials ? 'muted' : 'faint'}>
              {cfg.has_credentials
                ? t('connectors.enableBankingSection.pickBank')
                : t('connectors.enableBankingSection.saveFirst')}
            </Text>
          )}

          <Cluster gap="--space-2" align="end" wrap className="gc-pick-row">
            <FormField
              label={t('connectors.enableBankingSection.country')}
              htmlFor="conn-eb-country"
            >
              <Select
                id="conn-eb-country"
                value={country}
                options={countryOpts}
                disabled={!cfg.has_credentials || linking}
                onChange={(e) => chooseCountry(e.target.value)}
              />
            </FormField>
            <div className="gc-bank-pick">
              <FormField label={t('connectors.enableBankingSection.bank')} htmlFor="conn-eb-bank">
                <Select
                  id="conn-eb-bank"
                  value={aspsp}
                  placeholder={
                    loadingBanks
                      ? t('connectors.enableBankingSection.loadingBanks')
                      : cfg.has_credentials
                        ? t('connectors.enableBankingSection.noBanks')
                        : t('connectors.enableBankingSection.chooseBank')
                  }
                  options={institutions.map((i) => ({ value: i.id, label: i.name }))}
                  disabled={!institutions.length || linking}
                  onChange={(e) => setAspsp(e.target.value)}
                />
              </FormField>
            </div>
            <Button
              size="sm"
              variant="primary"
              loading={linking && renewingKey === null}
              disabled={!aspsp || !cfg.has_credentials || linking}
              onClick={() => void linkBank()}
            >
              {renewing
                ? t('connectors.enableBankingSection.renewLink')
                : banks.length
                  ? t('connectors.enableBankingSection.addBank')
                  : t('connectors.enableBankingSection.linkBank')}
            </Button>
          </Cluster>

          {banksErr && (
            <Text size="xs" tone="bad">
              {banksErr}
            </Text>
          )}
          {linkErr && (
            <Text size="xs" tone="bad">
              {linkErr}
            </Text>
          )}
          {returnsToApp === true && bankLink && (
            <BankHandoff bank={bankLink.bank} url={bankLink.url} opened={bankLink.opened} />
          )}
          {unregistered && (
            <Text size="xs" tone="warn">
              {t('connectors.enableBankingSection.addRedirectFirst')}
            </Text>
          )}
          {returnsToApp === false && bankLink && (
            <BankHandoff bank={bankLink.bank} url={bankLink.url} opened={bankLink.opened}>
              {t('connectors.enableBankingSection.errorPageExpected')}
            </BankHandoff>
          )}

          {pasteOpen ? (
            <Cluster gap="--space-2" align="end" wrap className="gc-pick-row">
              <div className="gc-bank-pick">
                <FormField
                  label={t('connectors.enableBankingSection.codeLabel')}
                  htmlFor="conn-eb-code"
                >
                  <TextField
                    id="conn-eb-code"
                    value={authCode}
                    placeholder={t('connectors.enableBankingSection.codePlaceholder')}
                    onChange={(e) => setAuthCode(e.target.value)}
                  />
                </FormField>
              </div>
              <Button
                size="sm"
                loading={completing}
                disabled={!authCode.trim() || !cfg.has_credentials}
                onClick={completeLink}
              >
                {t('connectors.enableBankingSection.completeLink')}
              </Button>
            </Cluster>
          ) : (
            cfg.has_credentials && (
              <div>
                {/* One way round the redirect at a time: while the address isn't registered,
                    linking with a code is it; otherwise, entering a code the bank showed. */}
                {unregistered ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="eb-link"
                    onClick={() => void linkBank(unregistered.target, true)}
                  >
                    {t('connectors.enableBankingSection.linkWithCode')}
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="eb-link"
                    onClick={() => setShowPaste(true)}
                  >
                    {t('connectors.enableBankingSection.enterCode')}
                  </Button>
                )}
              </div>
            )
          )}
        </Stack>
      </SetupStep>

      {/* Re-read when a bank is added, renewed or removed — like PlaidSection's banksVersion —
          so a removed bank's accounts never linger in the list. */}
      {finishing ? (
        <Loading label={t('connectors.enableBankingSection.finishing')} />
      ) : (
        <ConnectorAccountsList
          key={banks.map((b) => b.key).join(',')}
          provider="enable_banking"
          providerLabel="Enable Banking"
        />
      )}
    </Stack>
  )
}
