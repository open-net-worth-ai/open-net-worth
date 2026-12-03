import { useCallback, useEffect, useState } from 'react'
import { authFetch } from '../../../api/client'
import { FormField, PasswordField, Stack, Text, TextField, useSecretReveal } from '../../ui'
import { restartCall } from '../../chat/lucius/voiceCall'
import { page, saveNeedsReload } from '../../chat/lucius/voicePagePolicy'
import { unrevealed, useConnectorSave, useTouched } from './formSave'
import { revealConnectorSecret } from './secrets'
import { Badge } from '../../ui/Badge'
import {
  sttHears,
  DEFAULT_NOISE_FILTER,
  freeMinutesEstimate,
  isolationStandInLine,
  languageOptions,
  languagePatch,
  noiseFilterOptions,
  noiseFilterHelp,
  onLiveKitCloud,
  voiceCostLine,
  voiceIdAfterChange,
  voiceOptions,
} from './voiceOptions'
import { FieldSelect, VoicePicker } from './VoicePicker'
import { useT, type TFunction } from '../../../i18n'
import { Trans } from '../../../i18n/Trans'

// Voice calls over /api/voice/config (the `voice_calls` flag). Two layers on a call: a fast
// FRONT voice holds the conversation, Lucius does the work behind it (ADR
// 2026-11-03-voice-calls-are-a-fast-front-voice-over-lucius). The LiveKit key and secret are
// write-only like every connector secret: blank keeps the saved one, the eye reads it back.
// Like Telegram's form, this one passes `enabled` through — Pause/Resume on the card owns it.

interface WorkerStatus {
  flag_on: boolean
  libraries_installed: boolean
  /** Why calls can't run here for want of the voice libraries; "" when installed. */
  libraries_problem?: string
  /** Which Krisp filters this install has; a call runs without one that's missing. */
  noise_installed?: Record<string, boolean>
  running: boolean
  error: string
}

interface VoiceConfig {
  enabled: boolean
  ready: boolean
  livekit_url: string
  front_model: string
  stt_model: string
  tts_model: string
  tts_voice: string
  language: string
  noise_filter: string
  isolation_standard_until?: string
  has_api_key: boolean
  has_api_secret: boolean
  worker: WorkerStatus
}

interface VoiceForm {
  livekit_url: string
  api_key: string
  api_secret: string
  front_model: string
  stt_model: string
  tts_model: string
  tts_voice: string
  language: string
  noise_filter: string
}

// LiveKit Cloud's built-in models — no extra key. The front voice must answer in about a
// second. Gemma is what LiveKit names in place of the retired Gemini 2.5 models; in testing it
// asked what a bare "sure" was agreeing to rather than inventing an instruction.
function frontOptions(t: TFunction) {
  return [
    { value: 'google/gemma-4-31b-it', label: t('connectors.voiceSection.frontGemma') },
    { value: 'openai/gpt-4.1-mini', label: 'GPT-4.1 mini' }, // i18n-ignore — a model name
    { value: 'openai/gpt-4.1-nano', label: 'GPT-4.1 nano' }, // i18n-ignore — a model name
  ]
}
function sttOptions(t: TFunction) {
  return [
    { value: 'auto', label: t('connectors.voiceSection.sttAuto') },
    {
      value: 'assemblyai/universal-streaming',
      label: t('connectors.voiceSection.sttAssemblyEnglish'),
    },
    {
      value: 'assemblyai/universal-streaming-multilingual',
      label: t('connectors.voiceSection.sttAssemblyMultilingual'),
    },
    { value: 'deepgram/nova-3', label: 'Deepgram Nova-3' }, // i18n-ignore — a model name
  ]
}

function withVoiceModel(f: VoiceForm, tts_model: string) {
  return { tts_model, tts_voice: voiceIdAfterChange(f.tts_model, tts_model, f.tts_voice) }
}

function formOf(c: VoiceConfig): VoiceForm {
  return {
    livekit_url: c.livekit_url || '',
    api_key: '',
    api_secret: '',
    front_model: c.front_model,
    stt_model: c.stt_model,
    tts_model: c.tts_model,
    tts_voice: c.tts_voice || '',
    language: c.language || 'en',
    noise_filter: c.noise_filter || DEFAULT_NOISE_FILTER,
  }
}

/** A filter chosen but missing from this install: calls still run, without it, and you're told. */
export function noiseMissing(c: VoiceConfig, choice: string, t: TFunction): string {
  if (choice === 'off' || c.worker.noise_installed?.[choice] !== false) return ''
  return t('connectors.voiceSection.krispMissing')
}

function workerLine(
  c: VoiceConfig,
  t: TFunction,
): { tone: 'faint' | 'warn' | 'good'; text: string } {
  if (c.worker.running) return { tone: 'good', text: t('connectors.voiceSection.workerReady') }
  if (!c.worker.libraries_installed)
    return {
      tone: 'warn',
      text: c.worker.libraries_problem || t('connectors.voiceSection.workerLibrariesMissing'),
    }
  if (c.worker.error) return { tone: 'warn', text: c.worker.error }
  if (!c.ready) return { tone: 'faint', text: t('connectors.voiceSection.workerNotReady') }
  return { tone: 'faint', text: t('connectors.voiceSection.workerPaused') }
}

export function VoiceSection() {
  const t = useT()
  const [cfg, setCfg] = useState<VoiceConfig | null>(null)
  const [form, setForm] = useState<VoiceForm | null>(null)
  const [error, setError] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveErr, setSaveErr] = useState<string | null>(null)

  function load() {
    setError(false)
    authFetch('/api/voice/config')
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((c: VoiceConfig) => {
        setCfg(c)
        setForm(formOf(c))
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
        enabled: cfg.has_api_key ? cfg.enabled : true,
        livekit_url: form.livekit_url.trim(),
        front_model: form.front_model,
        stt_model: form.stt_model,
        tts_model: form.tts_model,
        tts_voice: form.tts_voice.trim(),
        language: form.language,
        noise_filter: form.noise_filter,
      }
      if (form.api_key.trim()) body.api_key = form.api_key.trim()
      if (form.api_secret.trim()) body.api_secret = form.api_secret.trim()
      const put = () =>
        authFetch('/api/voice/config', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        })
      let r!: Response
      // A call reads these once, when it starts: a new one restarts a call that's on.
      if (form.language !== cfg.language || form.noise_filter !== cfg.noise_filter) {
        await restartCall(async () => {
          r = await put()
        })
      } else {
        r = await put()
      }
      if (!r.ok) {
        const d = await r.json().catch(() => ({}))
        setSaveErr(d.detail || t('connectors.voiceSection.saveFailed'))
        return false
      }
      // This page's security policy still names the old server: without a reload, Call is refused.
      if (saveNeedsReload(cfg.livekit_url, form.livekit_url)) {
        page.reload()
        return true
      }
      setForm((f) => f && { ...f, api_key: '', api_secret: '' })
      load()
      return true
    } catch {
      setSaveErr(t('connectors.voiceSection.saveUnreachable'))
      return false
    } finally {
      setSaving(false)
    }
  }

  const setKey = useCallback((v: string) => setForm((f) => f && { ...f, api_key: v }), [])
  const setSecret = useCallback((v: string) => setForm((f) => f && { ...f, api_secret: v }), [])
  const key = useSecretReveal({
    saved: !!cfg?.has_api_key,
    value: form?.api_key ?? '',
    onChange: setKey,
    reveal: useCallback(() => revealConnectorSecret('voice', 'api_key'), []),
  })
  const secret = useSecretReveal({
    saved: !!cfg?.has_api_secret,
    value: form?.api_secret ?? '',
    onChange: setSecret,
    reveal: useCallback(() => revealConnectorSecret('voice', 'api_secret'), []),
  })
  const urlTouched = useTouched()
  const urlValid = !form || /^wss?:\/\/\S+$/.test(form.livekit_url.trim())
  const keysValid =
    !form ||
    ((!!form.api_key.trim() || !!cfg?.has_api_key) &&
      (!!form.api_secret.trim() || !!cfg?.has_api_secret))

  useConnectorSave({
    ready: !!form && !!cfg && urlValid && keysValid,
    values: form && {
      ...form,
      api_key: unrevealed(form.api_key, key),
      api_secret: unrevealed(form.api_secret, secret),
    },
    baseline: cfg ? formOf(cfg) : form,
    saving,
    error: saveErr,
    save,
  })

  if (error) {
    return (
      <Text size="sm" tone="bad">
        {t('connectors.voiceSection.loadFailed')}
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

  const set = <K extends keyof VoiceForm>(k: K, v: VoiceForm[K]) =>
    setForm((f) => f && { ...f, [k]: v })
  // Another language beside a model that hears only English would mishear every word:
  // move to Automatic with it (the owner can still pick another model that hears it).
  const pickLanguage = (language: string) =>
    setForm((f) => f && { ...f, language, ...languagePatch(f, language) })
  const pickVoice = (model: string) => setForm((f) => f && { ...f, ...withVoiceModel(f, model) })
  const status = workerLine(cfg, t)
  const onCloud = onLiveKitCloud(form.livekit_url)
  const standIn =
    cfg.noise_filter === 'isolation' && form.noise_filter === 'isolation'
      ? isolationStandInLine(cfg.isolation_standard_until ?? '', undefined, t)
      : ''
  const estimate = onCloud ? freeMinutesEstimate(form, t) : undefined

  return (
    <Stack gap="--space-4">
      <Text size="sm" tone="faint">
        <Trans
          k="connectors.voiceSection.intro"
          values={{
            link: (c) => (
              <a href="https://cloud.livekit.io" target="_blank" rel="noreferrer">
                {c}
              </a>
            ),
          }}
        />
      </Text>
      <Text size="xs" tone={status.tone}>
        {status.text}
      </Text>

      <FormField
        label={t('connectors.voiceSection.urlLabel')}
        htmlFor="conn-voice-url"
        required
        help={t('connectors.voiceSection.urlHelp')}
        error={urlTouched.touched && !urlValid ? t('connectors.voiceSection.urlError') : undefined}
      >
        <TextField
          id="conn-voice-url"
          value={form.livekit_url}
          placeholder="wss://my-project.livekit.cloud" // i18n-ignore — an address shape
          onChange={(e) => set('livekit_url', e.target.value)}
          onBlur={urlTouched.onBlur}
        />
      </FormField>
      <FormField
        label={t('connectors.voiceSection.apiKey')}
        htmlFor="conn-voice-key"
        required
        help={key.caption || t('connectors.voiceSection.apiKeyHelp')}
        error={key.error}
      >
        <PasswordField
          id="conn-voice-key"
          value={form.api_key}
          placeholder={cfg.has_api_key ? '••••••••' : 'API…'} // i18n-ignore — the key's prefix
          onChange={(e) => set('api_key', e.target.value)}
          {...key.fieldProps}
        />
      </FormField>
      <FormField
        label={t('connectors.voiceSection.apiSecret')}
        htmlFor="conn-voice-secret"
        required
        help={secret.caption}
        error={secret.error}
      >
        <PasswordField
          id="conn-voice-secret"
          value={form.api_secret}
          placeholder={
            cfg.has_api_secret ? '••••••••' : t('connectors.voiceSection.apiSecretPlaceholder')
          }
          onChange={(e) => set('api_secret', e.target.value)}
          {...secret.fieldProps}
        />
      </FormField>

      <FormField
        label={t('connectors.voiceSection.frontVoice')}
        htmlFor="conn-voice-front"
        help={t('connectors.voiceSection.frontVoiceHelp')}
      >
        <FieldSelect
          id="conn-voice-front"
          value={form.front_model}
          options={frontOptions(t)}
          onChange={(e) => set('front_model', e.target.value)}
        />
      </FormField>
      <FormField
        label={
          <span className="lx-beta-label">
            {t('connectors.voiceSection.language')}{' '}
            <Badge>{t('connectors.voiceSection.beta')}</Badge>
          </span>
        }
        htmlFor="conn-voice-language"
        help={t('connectors.voiceSection.languageHelp')}
      >
        <FieldSelect
          id="conn-voice-language"
          value={form.language}
          options={languageOptions(t)}
          onChange={(e) => pickLanguage(e.target.value)}
        />
      </FormField>
      <FormField
        label={t('connectors.voiceSection.speechToText')}
        htmlFor="conn-voice-stt"
        error={
          !sttHears(form.stt_model, form.language)
            ? t('connectors.voiceSection.sttCantHear')
            : undefined
        }
      >
        <FieldSelect
          id="conn-voice-stt"
          value={form.stt_model}
          options={sttOptions(t)}
          onChange={(e) => set('stt_model', e.target.value)}
        />
      </FormField>
      {onCloud && (
        <FormField
          label={t('connectors.voiceSection.noiseCancelling')}
          htmlFor="conn-voice-noise"
          help={
            noiseMissing(cfg, form.noise_filter, t) ||
            standIn ||
            noiseFilterHelp(form.noise_filter, t)
          }
        >
          <FieldSelect
            id="conn-voice-noise"
            value={form.noise_filter}
            options={noiseFilterOptions(t)}
            onChange={(e) => set('noise_filter', e.target.value)}
          />
        </FormField>
      )}
      <FormField
        label={t('connectors.voiceSection.voiceModel')}
        htmlFor="conn-voice-tts"
        help={voiceCostLine(form.tts_model, t)}
      >
        <FieldSelect
          id="conn-voice-tts"
          value={form.tts_model}
          options={voiceOptions(form.language, form.tts_model, t)}
          onChange={(e) => pickVoice(e.target.value)}
        />
      </FormField>
      <VoicePicker
        key={form.tts_model}
        model={form.tts_model}
        voiceId={form.tts_voice}
        onChange={(voiceId) => set('tts_voice', voiceId)}
      />
      {estimate && (
        <Stack gap="--space-1">
          <Text size="sm">{estimate.headline}</Text>
          <Text size="xs" tone="faint">
            {estimate.detail}
          </Text>
        </Stack>
      )}

      {saveErr && (
        <Text size="xs" tone="bad">
          {saveErr}
        </Text>
      )}
    </Stack>
  )
}
