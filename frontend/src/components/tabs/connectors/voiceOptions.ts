import { fDate } from '../../../utils/format'
import { t as i18nT, type TFunction } from '../../../i18n'

// The voices offered for a call, with what each costs. Mirrors the backend's
// connectors/voice/tts_models.py for which languages each speaks.
// Prices: LiveKit Inference on the Build and Ship plans, per million characters (livekit.com/pricing/
// inference, read 2026-11-05). ElevenLabs is gone from the list: LiveKit lists it as a plugin needing
// its own key, not an Inference voice, and has no price for it here. A setting saved with one stays.

interface Speaker {
  id: string
  name: string
  /** Only where the docs state it: never guessed from a name. */
  gender?: 'female' | 'male'
}

interface VoiceModel {
  value: string
  name: string
  /** The model new settings start on, marked "(default)" in the list. */
  isDefault?: boolean
  pricePerMillion: number
  /** Only for a voice that speaks fewer than all of the app's languages. */
  speaks?: readonly string[]
  /** The voices LiveKit's and the provider's docs name (read 2026-11-06), a sample of each library. */
  voices?: readonly Speaker[]
  /** What a blank voice id gets; matches the backend's tts_models.py. None: LiveKit chooses. */
  defaultVoice?: string
}

// Inworld describes Dennis as "smooth, calm and friendly", the nearest any doc comes to a wealth
// manager (owner, 2026-11-06). Its public page lists Victor and Theodore without stating a gender.
const INWORLD_VOICES: readonly Speaker[] = [
  { id: 'Dennis', name: 'Dennis', gender: 'male' },
  { id: 'Edward', name: 'Edward', gender: 'male' },
  { id: 'Diego', name: 'Diego', gender: 'male' },
  { id: 'Victor', name: 'Victor' },
  { id: 'Theodore', name: 'Theodore' },
  { id: 'Ashley', name: 'Ashley', gender: 'female' },
  { id: 'Olivia', name: 'Olivia', gender: 'female' },
]

const CARTESIA_SONIC_3_6_VOICES: readonly Speaker[] = [
  { id: '47c38ca4-5f35-497b-b1a3-415245fb35e1', name: 'Daniel', gender: 'male' },
  { id: 'ef191366-f52f-447a-a398-ed8c0f2943a1', name: 'Archie', gender: 'male' },
  { id: '9626c31c-bec5-4cca-baa8-f8ba9e84c8bc', name: 'Jacqueline', gender: 'female' },
  { id: 'db6b0ed5-d5d3-463d-ae85-518a07d3c2b4', name: 'Skylar', gender: 'female' },
  { id: '62ae83ad-4f6a-430b-af41-a9bede9286ca', name: 'Gemma', gender: 'female' },
]

// The cheapest voice that speaks every language; matches the backend's CONFIG_DEFAULTS.
export const DEFAULT_VOICE_MODEL = 'inworld/inworld-tts-2-flash'

const VOICE_MODELS: readonly VoiceModel[] = [
  {
    value: DEFAULT_VOICE_MODEL,
    name: 'Inworld 2.0 Flash',
    isDefault: true,
    pricePerMillion: 15,
    voices: INWORLD_VOICES,
    defaultVoice: 'Dennis',
  },
  {
    value: 'inworld/inworld-tts-2',
    name: 'Inworld 2.0',
    pricePerMillion: 25,
    voices: INWORLD_VOICES,
    defaultVoice: 'Dennis',
  },
  {
    value: 'cartesia/sonic-3',
    name: 'Cartesia Sonic 3',
    pricePerMillion: 50,
    voices: [
      ...CARTESIA_SONIC_3_6_VOICES,
      { id: 'a167e0f3-df7e-4d52-a9c3-f949145efdab', name: 'Blake', gender: 'male' },
      { id: '5c5ad5e7-1020-476b-8b91-fdcbe9cc313c', name: 'Daniela', gender: 'female' },
      { id: 'f31cc6a7-c1e8-4764-980c-60a361443dd1', name: 'Robyn', gender: 'female' },
    ],
    defaultVoice: '47c38ca4-5f35-497b-b1a3-415245fb35e1',
  },
  {
    value: 'cartesia/sonic-3.6',
    name: 'Cartesia Sonic 3.6',
    pricePerMillion: 50,
    voices: CARTESIA_SONIC_3_6_VOICES,
    defaultVoice: '47c38ca4-5f35-497b-b1a3-415245fb35e1',
  },
  {
    value: 'assemblyai/assemblyai-tts-1',
    name: 'AssemblyAI TTS 1',
    pricePerMillion: 15,
    speaks: ['en', 'es', 'de', 'fr', 'pt'],
    voices: [{ id: '49c443a4-8a1d-5f7e-b70b-98bdbd9823c3', name: 'Audrey' }],
    defaultVoice: '49c443a4-8a1d-5f7e-b70b-98bdbd9823c3',
  },
  {
    value: 'fishaudio/s2.1-pro',
    name: 'Fish Audio S2.1 Pro',
    pricePerMillion: 15,
    speaks: ['en', 'zh', 'ja', 'ko', 'es', 'fr', 'de', 'pt'],
    voices: [
      { id: 'bf322df2096a46f18c579d0baa36f41d', name: 'Adrian', gender: 'male' },
      { id: 'b347db033a6549378b48d00acb0d06cd', name: 'Selene', gender: 'female' },
      { id: 'e3cd384158934cc9a01029cd7d278634', name: 'Laura', gender: 'female' },
      { id: '536d3a5e000945adb7038665781a4aca', name: 'Ethan' },
      { id: '9a9cf47702da476aa4629e2506d4a857', name: 'Hannah' },
      { id: '79d0bd3e4e5444b18f7b6d89b5927bf1', name: 'Jordan' },
      { id: '933563129e564b19a115bedd57b7406a', name: 'Sarah' },
    ],
    defaultVoice: 'bf322df2096a46f18c579d0baa36f41d',
  },
]

// Where to find a voice the list doesn't name; each library is far longer than our sample.
const VOICE_LIBRARIES: Record<string, { name: string; url: string }> = {
  cartesia: { name: 'Cartesia', url: 'https://play.cartesia.ai/voices' },
  inworld: { name: 'Inworld', url: 'https://docs.inworld.ai/docs/tts/tts-playground' },
  assemblyai: { name: 'AssemblyAI', url: 'https://www.assemblyai.com/docs/tts/voices' },
  fishaudio: { name: 'Fish Audio', url: 'https://fish.audio/app/discovery/' },
}

export const OTHER_VOICE = 'other'

function speakerLabel(speaker: Speaker, isDefault: boolean, t: TFunction): string {
  const gender =
    speaker.gender === 'male'
      ? t('connectors.voiceOptions.male')
      : speaker.gender === 'female'
        ? t('connectors.voiceOptions.female')
        : ''
  const details = [gender, isDefault && t('connectors.voiceOptions.default')].filter(Boolean)
  return details.length
    ? t('connectors.voiceOptions.speakerWithDetails', {
        name: speaker.name,
        details: details.join(', '),
      })
    : speaker.name
}

/** The voices to pick from on this model: its default first, then "another voice" for the rest.
 *  `t` defaults to the current language; a component passes its own `useT()`. */
export function speakerOptions(model: string, t: TFunction = i18nT) {
  const { voices = [], defaultVoice } = VOICE_MODELS.find((m) => m.value === model) ?? {}
  const standing = voices.find((s) => s.id === defaultVoice)
  return [
    {
      value: '',
      label: standing
        ? speakerLabel(standing, true, t)
        : t('connectors.voiceOptions.defaultLiveKitChooses'),
    },
    ...voices
      .filter((s) => s !== standing)
      .map((s) => ({ value: s.id, label: speakerLabel(s, false, t) })),
    { value: OTHER_VOICE, label: t('connectors.voiceOptions.anotherVoice') },
  ]
}

/** Which menu entry a saved voice id is. An id we don't name is "another voice", and stays. */
export function speakerChoice(model: string, voiceId: string, typing: boolean): string {
  if (typing) return OTHER_VOICE
  const { voices = [], defaultVoice } = VOICE_MODELS.find((m) => m.value === model) ?? {}
  const id = voiceId.trim()
  if (!id || id === defaultVoice) return ''
  return voices.some((s) => s.id === id) ? id : OTHER_VOICE
}

export function voiceLibrary(model: string) {
  return VOICE_LIBRARIES[model.split('/')[0] ?? '']
}

// Measured on one LiveKit project, November 2026: 77 call minutes spoke 511 characters a minute,
// and hearing plus the front voice cost $0.005 a minute. A call that talks more costs more.
const CHARS_PER_CALL_MINUTE = 511
// LiveKit's free Build plan, per month (livekit.com/pricing, read 2026-11-08). Each allowance is a
// hard cap. Its WebRTC minutes last far longer than the credit, so they never decide the estimate.
const BUILD_PLAN_CREDIT = 2.5
const BUILD_PLAN_ISOLATION_MINUTES = 100
// LiveKit Inference on Build, per minute (livekit.com/pricing/inference, read 2026-11-08). Automatic
// hears with Nova-3 (stt_hints.py).
const NOVA_3_COST_PER_MINUTE = 0.0048
const HEARING_COST_PER_MINUTE: Record<string, number> = {
  auto: NOVA_3_COST_PER_MINUTE,
  'deepgram/nova-3': NOVA_3_COST_PER_MINUTE,
  'assemblyai/universal-streaming': 0.0025,
  'assemblyai/universal-streaming-multilingual': 0.0025,
}
// The measurement doesn't say which hearing model that project used. Assuming the cheapest leaves
// the most for the front voice, the cautious split: $0.0025 a minute. The others scale with their
// input price, which is most of a short reply's cost.
const GEMMA_COST_PER_MINUTE = 0.0025
const FRONT_COST_PER_MINUTE: Record<string, number> = {
  'google/gemma-4-31b-it': GEMMA_COST_PER_MINUTE,
  'openai/gpt-4.1-mini': GEMMA_COST_PER_MINUTE,
  'openai/gpt-4.1-nano': 0.000625,
}

export function voiceSpeaks(model: string, language: string): boolean {
  const speaks = VOICE_MODELS.find((m) => m.value === model)?.speaks
  return !speaks || speaks.includes(language)
}

/** The voices for this language, cost in the label, plus a saved model no longer on the list. */
export function voiceOptions(language: string, current: string, t: TFunction = i18nT) {
  const options = VOICE_MODELS.filter((m) => voiceSpeaks(m.value, language)).map((m) => ({
    value: m.value,
    label: t('connectors.voiceOptions.modelPrice', {
      name: m.isDefault ? t('connectors.voiceOptions.defaultModel', { name: m.name }) : m.name,
      price: m.pricePerMillion,
    }),
  }))
  return VOICE_MODELS.some((m) => m.value === current)
    ? options
    : [...options, { value: current, label: current }]
}

function voiceCostPerMinute(model: string): number | undefined {
  const voice = VOICE_MODELS.find((m) => m.value === model)
  return voice && (voice.pricePerMillion * CHARS_PER_CALL_MINUTE) / 1_000_000
}

function cents(dollars: number): string {
  return `${(dollars * 100).toFixed(1)}¢`
}

/** What Lucius's voice comes to, in the words a person budgets with. */
export function voiceCostLine(model: string, t: TFunction = i18nT): string | undefined {
  const perMinute = voiceCostPerMinute(model)
  if (perMinute === undefined) return undefined
  return t('connectors.voiceOptions.costLine', { cents: cents(perMinute) })
}

export const DEFAULT_NOISE_FILTER = 'standard'

const NOISE_FILTERS = [
  { value: 'off', labelKey: 'connectors.voiceOptions.noiseOff' },
  { value: DEFAULT_NOISE_FILTER, labelKey: 'connectors.voiceOptions.noiseStandard' },
  { value: 'isolation', labelKey: 'connectors.voiceOptions.noiseIsolation' },
]

export function noiseFilterOptions(t: TFunction = i18nT) {
  return NOISE_FILTERS.map((o) => ({ value: o.value, label: t(o.labelKey) }))
}

const NOISE_FILTER_HELP: Record<string, { helpKey: string }> = {
  off: { helpKey: 'connectors.voiceOptions.noiseOffHelp' },
  standard: { helpKey: 'connectors.voiceOptions.noiseStandardHelp' },
  isolation: { helpKey: 'connectors.voiceOptions.noiseIsolationHelp' },
}

export function noiseFilterHelp(choice: string, t: TFunction = i18nT): string | undefined {
  const help = NOISE_FILTER_HELP[choice]
  return help && t(help.helpKey, { minutes: BUILD_PLAN_ISOLATION_MINUTES })
}

const DAY_MS = 24 * 60 * 60 * 1000

/** Says so when LiveKit refused voice isolation and new calls are on Standard for now. */
export function isolationStandInLine(
  until: string,
  now: number = Date.now(),
  t: TFunction = i18nT,
): string {
  const retry = Date.parse(until)
  if (!until || Number.isNaN(retry)) return ''
  return retry - now < DAY_MS
    ? t('connectors.voiceOptions.standInWithinHour')
    : t('connectors.voiceOptions.standInOnDate', {
        date: fDate(until.slice(0, 10), 'short', 'always'),
      })
}

/** Both Krisp filters need LiveKit Cloud. No address yet reads as Cloud, what the form suggests. */
export function onLiveKitCloud(url: string): boolean {
  try {
    const host = new URL(url.trim()).hostname.toLowerCase()
    return host === 'livekit.cloud' || host.endsWith('.livekit.cloud')
  } catch {
    return true
  }
}

interface CallChoices {
  stt_model: string
  tts_model: string
  front_model: string
  noise_filter: string
}

/** Roughly how long LiveKit's free plan lasts on these settings, in the words a person budgets
 *  with, and what runs out first. None for a voice we have no price for. */
export function freeMinutesEstimate(
  choices: CallChoices,
  t: TFunction = i18nT,
): { headline: string; detail: string } | undefined {
  const voice = voiceCostPerMinute(choices.tts_model)
  if (voice === undefined) return undefined
  const perMinute =
    voice +
    (HEARING_COST_PER_MINUTE[choices.stt_model] ?? NOVA_3_COST_PER_MINUTE) +
    (FRONT_COST_PER_MINUTE[choices.front_model] ?? GEMMA_COST_PER_MINUTE)
  const minutes = Math.round(BUILD_PLAN_CREDIT / perMinute / 10) * 10
  // New calls step down to Standard when voice isolation runs out, so it never ends the free calls.
  const isolation =
    choices.noise_filter === 'isolation' && minutes > BUILD_PLAN_ISOLATION_MINUTES
      ? ' ' +
        t('connectors.voiceOptions.estimateIsolation', { minutes: BUILD_PLAN_ISOLATION_MINUTES })
      : ''
  return {
    headline: t('connectors.voiceOptions.estimateHeadline', { minutes }),
    detail: t('connectors.voiceOptions.estimateDetail', {
      credit: BUILD_PLAN_CREDIT.toFixed(2),
      cents: cents(perMinute),
      isolation,
    }),
  }
}

/** A voice id belongs to one provider: carried to another, the call would have no voice. */
export function voiceIdAfterChange(from: string, to: string, voiceId: string): string {
  return from.split('/')[0] === to.split('/')[0] ? voiceId : ''
}

// Codes as LiveKit Inference takes them; mirrors backend LANGUAGES (db/voice_config_store.py).
const LANGUAGES = [
  { value: 'en', labelKey: 'connectors.voiceOptions.langEn' },
  { value: 'vi', labelKey: 'connectors.voiceOptions.langVi' },
  { value: 'zh', labelKey: 'connectors.voiceOptions.langZh' },
  { value: 'ja', labelKey: 'connectors.voiceOptions.langJa' },
  { value: 'ko', labelKey: 'connectors.voiceOptions.langKo' },
  { value: 'hi', labelKey: 'connectors.voiceOptions.langHi' },
  { value: 'id', labelKey: 'connectors.voiceOptions.langId' },
  { value: 'es', labelKey: 'connectors.voiceOptions.langEs' },
  { value: 'fr', labelKey: 'connectors.voiceOptions.langFr' },
  { value: 'de', labelKey: 'connectors.voiceOptions.langDe' },
  { value: 'pt', labelKey: 'connectors.voiceOptions.langPt' },
]

export function languageOptions(t: TFunction = i18nT) {
  return LANGUAGES.map((o) => ({ value: o.value, label: t(o.labelKey) }))
}

/** For callers outside this folder: each label reads the CURRENT language when it is used (a
 *  getter), never frozen at module load. New code calls `languageOptions(t)`. */
export const LANGUAGE_OPTIONS: readonly { value: string; readonly label: string }[] = LANGUAGES.map(
  (o) => ({
    value: o.value,
    get label() {
      return i18nT(o.labelKey)
    },
  }),
)

/** Models that hear only some languages: refused beside any other (backend STT_HEARS_ONLY). */
const STT_HEARS_ONLY: Record<string, string[]> = {
  'assemblyai/universal-streaming': ['en'],
  'assemblyai/universal-streaming-multilingual': ['en', 'es', 'fr', 'de', 'pt'],
}

export function sttHears(model: string, language: string): boolean {
  return !STT_HEARS_ONLY[model] || STT_HEARS_ONLY[model].includes(language)
}

/** What else must change with the language: a model that can't hear it moves to Automatic, and a
 *  voice that can't speak it to the default, or the server refuses the language. */
export function languagePatch(
  current: { stt_model?: string; tts_model?: string; tts_voice?: string },
  language: string,
): { stt_model?: string; tts_model?: string; tts_voice?: string } {
  const patch: { stt_model?: string; tts_model?: string; tts_voice?: string } = {}
  if (current.stt_model && !sttHears(current.stt_model, language)) {
    patch.stt_model = 'auto'
  }
  if (current.tts_model && !voiceSpeaks(current.tts_model, language)) {
    patch.tts_model = DEFAULT_VOICE_MODEL
    patch.tts_voice = voiceIdAfterChange(
      current.tts_model,
      DEFAULT_VOICE_MODEL,
      current.tts_voice ?? '',
    )
  }
  return patch
}
