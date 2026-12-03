// Settings → AI Model. Ported from
// design_handoffs/settings_handoff/prototype/redesign/settings-model.jsx.
//
// Provider credentials and model routing. Usage telemetry lives in Settings → AI usage;
// chat preferences live in Settings → Chat, memory in Settings → Memory.
//
// The one deliberate departure from the prototype source: vision capability. The handoff's
// `TEXT_ONLY` array is explicitly a stand-in ("capability must come from the provider; an
// unknown model ID is UNKNOWN, not incapable"). The app already has exactly that contract —
// `ModelOption.vision` is backend-derived and `modelRejectsImages` only reports true when the
// provider positively said no — so this uses it instead of a hardcoded list.
import { Fragment, useCallback, useEffect, useMemo, useState } from 'react'
import { authFetch } from '../../../../api/client'
import type { ModelOption } from '../../../../api/models'
import {
  MODEL_CONFIG_CHANGED_EVENT,
  modelRejectsImages,
  useModels,
} from '../../../../hooks/useModels'
import { useFlag } from '../../../../hooks/useFlag'
import { getCachedQueryData, useCachedFetchState } from '../../../../state/queryCache'
import { openReportProblem } from '../../../../state/reportProblem'
import { useCliDetectionPoll } from '../../../../hooks/useCliDetectionPoll'
import { CliSubscriptionHelp } from '../../../shared/CliSubscriptionHelp'
import type { CliHostPlatform, CliSignInState } from '../../../shared/CliSubscriptionHelp'
import { isLocalOnlyProvider } from '../../../shared/privateCloudCopy'
import { ModelPicker } from '../../../ui'
import { ChevronRight, Eye, EyeOff, TriangleAlert, Plus } from '../../../../ui/icons'
import {
  Badge,
  Btn,
  Empty,
  Field,
  Modal,
  Panel,
  Select,
  Toggle,
  useSaving,
  useSectionBusy,
} from '../ds'
import type { SectionProps } from '../ds'
import { TurnTimeLimitPanel } from './TurnTimeLimitPanel'
import { OnwAiCredit } from './OnwAiCredit'
import { ONW_AI_KEY } from './onwAiStatus'
import { ZeroRetentionBadge } from '../../../shared/ZeroRetentionBadge'
import { t as translateNow, useT, type TFunction } from '../../../../i18n'

// ── shapes ───────────────────────────────────────────────────────────────────
interface CatalogEntry {
  key: string
  label: string
  transport: string
  base_url: string
  needs_api_key: boolean
  editable_base_url: boolean
  /** Presentation only — the fixed host a pinned provider talks to, when base_url is "". */
  display_base_url?: string
  model_hints: string[]
  cli_binary?: string
}

interface ConfiguredProvider {
  has_api_key: boolean
  base_url: string
  model: string
  enabled?: boolean
  key_status?: 'valid' | 'invalid' | 'unreachable' | 'unchecked'
  checked_at?: string | null
  label?: string
  /** Open Net Worth AI on Private Cloud: endpoint, key and models come from the environment. */
  managed?: boolean
}

// "Custom" is one catalog row, but the owner may keep several OpenAI-compatible endpoints:
// each further one is stored as `custom_<id>` and shown as a copy of that row.
const isCustomKey = (key: string) => /^custom(_[a-z0-9]{1,24})?$/.test(key)

function newCustomKey(taken: string[]): string {
  if (!taken.includes('custom')) return 'custom'
  let key: string
  do key = `custom_${Math.random().toString(36).slice(2, 10)}`
  while (taken.includes(key))
  return key
}

// A local CLI enrols by DETECTION, not by stored credentials — it has no api_key or base_url
// to save, so `configured_providers` has no row for it. The Settings list still shows it (it is
// a usable provider, and may be the instance default), which means the row renderer must be
// handed something. This is what "configured" means for a transport that configures itself.
const DETECTED_CLI_CFG: ConfiguredProvider = {
  has_api_key: false,
  base_url: '',
  model: '',
  enabled: true,
}

interface ProvidersResponse {
  catalog: CatalogEntry[]
  configured_providers: Record<string, ConfiguredProvider>
  detected_clis: Record<string, boolean>
  detected_cli_paths: Record<string, string>
  /** What each CLI runs when told nothing — read from the CLI's own config. */
  cli_default_models?: Record<string, string>
  cli_host_platform?: CliHostPlatform
  /** Whether each detected CLI can spend a login. Installed does not say so. */
  cli_sign_in?: Record<string, CliSignInState>
  cli_in_container?: boolean
}

const CLI_DEFAULT_NOTE: Record<string, { noteKey: string }> = {
  claude_cli: { noteKey: 'settings.model.cliDefault.claude' },
  codex_cli: { noteKey: 'settings.model.cliDefault.codex' },
}

/** Tags the row a CLI would run on its own, so picking it is a recognised choice. */
export function cliDefaultNote(
  m: ModelOption,
  cliDefaults: Record<string, string> | undefined,
  tr: TFunction = translateNow,
): string | undefined {
  const key = m.provider_key
  const note = key ? CLI_DEFAULT_NOTE[key] : undefined
  return key && note && cliDefaults?.[key] === m.id ? tr(note.noteKey) : undefined
}

interface ModelConfigPublic {
  /** The stored instance default: "<provider_key>:<model_id>". The three below are a
   *  DERIVED view of it, kept for the rows that still show an endpoint/transport. */
  default_model: string
  provider: string
  model: string
  base_url: string
  task_models?: Record<string, string | null>
}

interface PreferredModelsConfig {
  models: string[]
}

// Must stay in step with the backend's routable task list (VALID_TASKS). "Chat" is not a
// task — chat runs on the default provider — and dedup judgments live in Duplicate Detection.
// Each row is [task id, label key, help key, vision?] — keys, translated where they render.
const ASSISTANT_GROUP = 'settings.model.taskGroup.assistant'
const TASK_GROUPS: [string, [string, string, string, boolean?][]][] = [
  [
    ASSISTANT_GROUP,
    [
      ['memory', 'settings.model.task.memory', 'settings.model.task.memory.help'],
      ['suggestions', 'settings.model.task.suggestions', 'settings.model.task.suggestions.help'],
      ['title', 'settings.model.task.title', 'settings.model.task.title.help'],
      [
        'chat_vision',
        'settings.model.task.chatVision',
        'settings.model.task.chatVision.help',
        true,
      ],
    ],
  ],
  [
    'settings.model.taskGroup.insights',
    [
      ['intel', 'settings.model.task.intel', 'settings.model.task.intel.help'],
      ['briefing', 'settings.model.task.briefing', 'settings.model.task.briefing.help'],
      ['news_screen', 'settings.model.task.newsScreen', 'settings.model.task.newsScreen.help'],
      ['analysis', 'settings.model.task.analysis', 'settings.model.task.analysis.help'],
      [
        'price_monitor',
        'settings.model.task.priceMonitor',
        'settings.model.task.priceMonitor.help',
      ],
    ],
  ],
  [
    'settings.model.taskGroup.statementImport',
    [
      // ONE row, not five (owner, 2026-08-09: "merge all of these into one settings only").
      // It listed CSV columns / Row extraction / Scanned pages / Statement details / Your
      // instructions separately, on the theory that cheap schema inference and strong vision
      // deserved independent routing. In practice all five were always set to the same model,
      // so the split bought nothing but five chances to leave one behind.
      //
      // Deliberately NOT marked vision-only: a scanned page falls back to the instance
      // default image model when this pin can't see, so pinning a text model here is a
      // legitimate choice rather than a broken one.
      [
        'statement_import',
        'settings.model.task.statementImport',
        'settings.model.task.statementImport.help',
      ],
    ],
  ],
]
const TASK_ROWS = TASK_GROUPS.flatMap(([, rows]) => rows)
const VISION_TASKS = TASK_ROWS.filter((r) => r[3])

// permissions_v2 only: the Auto judge's own row, the last of the Assistant group.
const TASK_GROUPS_V2: typeof TASK_GROUPS = TASK_GROUPS.map(([group, rows]) =>
  group === ASSISTANT_GROUP
    ? [
        group,
        [
          ...rows,
          ['approval', 'settings.model.task.approval', 'settings.model.task.approval.help'],
        ],
      ]
    : [group, rows],
)
const TASK_ROWS_V2 = TASK_GROUPS_V2.flatMap(([, rows]) => rows)

// Two states, plainly named: GREEN = you can use it, RED = you cannot. "Unreachable" was
// amber, which read as a caution when it is just as broken as a rejected key — neither one
// can answer a turn. Wording avoids our internal vocabulary ("valid", "detected", "configured"
// say nothing to someone who just wants to know if it works).
const STATUS_BADGE: Record<string, [string, 'good' | 'bad']> = {
  valid: ['settings.model.status.ready', 'good'],
  // Saved but never validated. Still shown as Ready: it is set up and there is nothing for
  // the owner to act on — a failure surfaces the moment a turn actually uses it.
  unchecked: ['settings.model.status.ready', 'good'],
  invalid: ['settings.model.status.keyRejected', 'bad'],
  unreachable: ['settings.model.status.cantConnect', 'bad'],
}

function hostOf(url: string): string {
  try {
    return new URL(url).host
  } catch {
    return ''
  }
}

async function getJson<T>(path: string): Promise<T> {
  const r = await authFetch(path)
  if (!r.ok) throw new Error(String(r.status))
  return r.json() as Promise<T>
}

// ── provider row ─────────────────────────────────────────────────────────────
function ProviderRow({
  entry,
  cfg,
  isDefault,
  detected,
  detectedPath,
  signIn,
  onEdit,
  onToggle,
  toast,
  subscription,
  checking,
}: {
  entry: CatalogEntry
  cfg: ConfiguredProvider
  isDefault: boolean
  detected: boolean
  detectedPath: string
  signIn?: CliSignInState
  onEdit: (k: string) => void
  onToggle: (k: string, v: boolean) => void
  toast: SectionProps['toast']
  checking?: string
  subscription?: {
    platform?: CliHostPlatform
    inContainer?: boolean
    onCheck: () => Promise<unknown>
    terminal?: { onOpen: () => void }
  }
}) {
  const t = useT()
  const isCli = Boolean(entry.cli_binary)
  const enabled = cfg.enabled !== false

  const badge = () => {
    // No "Disabled" chip: the toggle to its right IS that state, and showing both says the same
    // thing twice while crowding the row. A disabled provider shows no badge at all — the switch
    // carries it. Every other badge reports something the switch cannot: whether a key
    // validated, whether a local CLI is installed.
    //
    // No "Default" chip either. It dates from when the row OWNED the default, and it REPLACED
    // the row's real status — the default CLI read "Default" instead of "Detected", hiding
    // whether its binary was even installed. The Default model row below names its provider,
    // so the chip was saying it twice and costing the useful fact.
    if (!enabled) return null
    if (checking !== undefined)
      return (
        <span title={t('settings.model.checkingTooltip')}>
          <Badge>
            {checking
              ? t('settings.model.contactingHost', { host: checking })
              : t('settings.model.contactingProvider')}
          </Badge>
        </span>
      )
    // Binary presence does not prove the CLI's saved login can answer a turn, so the CLI's own
    // answer wins. "Installed" is left for a CLI we couldn't ask.
    if (isCli) {
      if (!detected) return <Badge tone="bad">{t('settings.model.notInstalled')}</Badge>
      if (signIn === 'not_signed_in')
        return <Badge tone="bad">{t('settings.model.notSignedIn')}</Badge>
      return (
        <Badge tone="good">
          {signIn === 'signed_in' ? t('settings.model.signedIn') : t('settings.model.installed')}
        </Badge>
      )
    }
    const [txt, tone] = STATUS_BADGE[cfg.key_status || 'unchecked'] || STATUS_BADGE.unchecked!
    return <Badge tone={tone}>{t(txt)}</Badge>
  }

  return (
    <div className="rd-prov">
      <div className="rd-prov-head">
        <div className="rd-prov-main">
          <div className={'rd-prov-name' + (entry.key === ONW_AI_KEY ? ' rd-prov-name--zr' : '')}>
            {cfg.label || entry.label}
            {entry.key === ONW_AI_KEY && <ZeroRetentionBadge />}
          </div>
          <div className="rd-prov-meta">
            {/* display_base_url covers the pinned-transport case: Anthropic stores base_url:""
                because its transport owns the host, so the row said nothing about where it
                talks to while every other provider showed its endpoint. */}
            {cfg.managed ? (
              <span>{t('settings.model.managed')}</span>
            ) : isCli ? (
              /* The resolved binary path, shown exactly where a URL provider shows its
                 endpoint — both answer "where does this actually run from". Falls back to
                 the binary name when it is not on this machine (no path to show). */
              <span className="rd-mono">
                {detectedPath || entry.cli_binary || t('settings.model.localCli')}
              </span>
            ) : (
              <span className="rd-mono">
                {cfg.base_url || entry.base_url || entry.display_base_url}
              </span>
            )}
            {/* An explicit separator: the two facts were divided by flex gap alone, which reads
                as one run-on string. Suppressed when there is no endpoint to separate from. */}
            {cfg.model && (isCli || cfg.base_url || entry.base_url || entry.display_base_url) ? (
              <span aria-hidden="true">•</span>
            ) : null}
            {cfg.model ? <span>{cfg.model}</span> : null}
          </div>
          {entry.key === ONW_AI_KEY && (cfg.managed || cfg.has_api_key) && enabled ? (
            <OnwAiCredit />
          ) : null}
          {subscription?.terminal && (entry.key === 'claude_cli' || entry.key === 'codex_cli') && (
            <CliSubscriptionHelp
              provider={entry.key}
              platform={subscription.platform}
              detected={detected}
              signIn={signIn}
              inContainer={subscription.inContainer}
              onCheck={subscription.onCheck}
              terminal={subscription.terminal}
            />
          )}
        </div>
        {badge()}
        {(!subscription || detected) && (
          <>
            <Toggle
              on={enabled}
              disabled={enabled && isDefault}
              label={
                enabled
                  ? t('settings.model.disableProvider', { name: entry.label })
                  : t('settings.model.enableProvider', { name: entry.label })
              }
              onChange={(v) => {
                if (enabled && isDefault) {
                  toast(t('settings.model.chooseOtherDefault'))
                  return
                }
                onToggle(entry.key, v)
              }}
            />
            {cfg.managed ? null : (
              <Btn size="xs" variant="ghost" onClick={() => onEdit(entry.key)}>
                {t('settings.model.edit')}
              </Btn>
            )}
          </>
        )}
      </div>
      {subscription &&
        !subscription.terminal &&
        (entry.key === 'claude_cli' || entry.key === 'codex_cli') && (
          <CliSubscriptionHelp
            provider={entry.key}
            platform={subscription.platform}
            detected={detected}
            signIn={signIn}
            inContainer={subscription.inContainer}
            onCheck={subscription.onCheck}
            terminal={subscription.terminal}
          />
        )}
    </div>
  )
}

// ── one editor for both paths: adding a provider, and editing a configured one ─
function ProviderModal({
  mode,
  editKey,
  cfg,
  catalog,
  models,
  cliPlatform,
  detectedClis,
  cliSignIn,
  cliInContainer,
  onCheckCli,
  terminal,
  taken,
  isDefault,
  onClose,
  onSave,
  onRemove,
  toast,
}: {
  mode: 'add' | 'edit'
  editKey?: string
  cfg?: ConfiguredProvider
  catalog: CatalogEntry[]
  /** Every configured provider's live models — the field below searches this provider's slice. */
  models: ModelOption[]
  cliPlatform?: CliHostPlatform
  detectedClis: Record<string, boolean>
  cliSignIn?: Record<string, CliSignInState>
  cliInContainer?: boolean
  onCheckCli: () => Promise<unknown>
  terminal?: { onOpen: () => void }
  taken: string[]
  isDefault: boolean
  onClose: () => void
  onSave: (
    key: string,
    patch: { label: string; url: string; model: string; key: string; bin: string },
  ) => Promise<void>
  onRemove: (key: string) => void
  toast: SectionProps['toast']
}) {
  const t = useT()
  const available = catalog.filter((e) =>
    e.key === 'custom' ? true : !isCustomKey(e.key) && !taken.includes(e.key),
  )
  const [sel, setSel] = useState(
    mode === 'edit' ? editKey || 'custom' : available[0]?.key || 'custom',
  )
  const entry = catalog.find((e) => e.key === sel) || catalog[0]!
  const [f, setF] = useState(() => ({
    label: cfg?.label || '',
    url: cfg?.base_url || entry.base_url,
    model: cfg?.model || '',
    key: '',
    bin: cfg?.base_url || '',
  }))
  // This provider's own live list (about 470 rows for OpenRouter) when we have it; the catalog's
  // short hint list otherwise — adding a provider, or one that cannot be listed yet.
  const providerModels = useMemo<ModelOption[]>(() => {
    const live = models.filter((m) => m.provider_key === entry.key)
    if (live.length) return live
    return entry.model_hints.map((id) => ({
      id,
      provider_key: entry.key,
      provider_label: entry.label,
    }))
  }, [models, entry])
  const [armed, setArmed] = useState(false)
  const [testing, setTesting] = useState(false)
  // The save is awaited: the server probes the provider before it answers (up to 15s on a slow
  // one), so the dialog stays up with a visible wait instead of closing on a silent request.
  const [busy, setBusy] = useState(false)
  // The toast is gone in two seconds; a failed connection test stays up, beside a way to report it.
  const [testFailure, setTestFailure] = useState<string | null>(null)

  const isCli = Boolean(entry.cli_binary)
  const urlMissing = entry.editable_base_url && !isCli && !f.url.trim()
  const set = (k: keyof typeof f, v: string) => setF((p) => ({ ...p, [k]: v }))

  // Reveal is a per-click round trip to the human-only endpoint. The key is never held in any
  // list response, so nothing else in the app (caches, screen context sent to Lucius) can see it.
  const [showKey, setShowKey] = useState(false)
  const [revealing, setRevealing] = useState(false)
  async function revealKey() {
    if (revealing) return
    setRevealing(true)
    try {
      const res = await authFetch(
        `/api/model-config/providers/${encodeURIComponent(entry.key)}/reveal-key`,
      )
      if (!res.ok) {
        toast(
          res.status === 404
            ? t('settings.model.noStoredKey')
            : t('settings.model.readKeyFailed', { status: res.status }),
        )
        return
      }
      const data = (await res.json()) as { api_key?: string }
      if (!data.api_key) {
        toast(t('settings.model.noStoredKey'))
        return
      }
      set('key', data.api_key)
      setShowKey(true)
    } catch {
      toast(t('settings.model.unreachable'))
    } finally {
      setRevealing(false)
    }
  }

  function pick(k: string) {
    const e = catalog.find((x) => x.key === k) || catalog[0]!
    setSel(k)
    setF({ label: '', url: e.base_url, model: '', key: '', bin: '' })
  }

  async function testConnection() {
    setTesting(true)
    setTestFailure(null)
    const started = performance.now()
    try {
      const r = await authFetch(`/api/model-config/providers/${encodeURIComponent(sel)}/validate`, {
        method: 'POST',
      })
      const body = (await r.json().catch(() => null)) as {
        key_status?: string
        sign_in?: CliSignInState
        error?: string
        warning?: string
        detail?: string
      } | null
      const ms = Math.round(performance.now() - started)
      // Signed out is a step to take, not a failure to report; the sign-in steps are right here.
      if (body?.sign_in === 'not_signed_in')
        toast(body.error || t('settings.model.notSignedInToast'))
      // Works, but the model list is our short built-in one (the CLI's own was unreadable).
      else if (body?.key_status === 'valid' && body.warning) toast(body.warning)
      else if (body?.key_status === 'valid') toast(t('settings.model.testedOk', { ms }))
      // `detail` is what a 4xx carries (e.g. the provider is switched off). Without it this
      // asserted "unreachable" for ANY failure — including our own server erroring — and so
      // blamed the network for problems that had nothing to do with it.
      else {
        const message =
          body?.error || body?.detail || t('settings.model.testFailed', { status: r.status })
        setTestFailure(message)
        toast(message)
      }
    } catch {
      setTestFailure(t('settings.model.unreachable'))
      toast(t('settings.model.unreachable'))
    } finally {
      setTesting(false)
    }
  }

  return (
    <Modal
      title={mode === 'edit' ? t('settings.model.editProvider') : t('settings.model.addAiProvider')}
      onClose={onClose}
      footer={
        <>
          {mode === 'edit' && !isDefault ? (
            <Btn
              variant={armed ? 'danger-solid' : 'danger'}
              style={{ marginRight: 'auto' }}
              onClick={() => {
                if (!armed) {
                  setArmed(true)
                  setTimeout(() => setArmed(false), 4000)
                } else {
                  onRemove(sel)
                  onClose()
                }
              }}
            >
              {armed ? t('settings.model.confirmRemove') : t('settings.model.remove')}
            </Btn>
          ) : null}
          <Btn onClick={onClose} disabled={busy}>
            {t('settings.model.cancel')}
          </Btn>
          <Btn
            variant="primary"
            disabled={urlMissing || busy}
            aria-busy={busy || undefined}
            onClick={() => {
              setBusy(true)
              void onSave(sel, f).finally(() => {
                setBusy(false)
                onClose()
              })
            }}
          >
            {busy ? (
              <>
                <span className="ui-btn__spinner" aria-hidden="true" />{' '}
                {t('settings.model.checkingConnection')}
              </>
            ) : mode === 'edit' ? (
              t('settings.model.saveChanges')
            ) : (
              t('settings.model.addProvider')
            )}
          </Btn>
        </>
      }
    >
      <div className="rd-formgrid">
        {mode === 'add' && (
          <Field
            label={t('settings.model.provider')}
            span="full"
            help={isCustomKey(entry.key) ? t('settings.model.customHelp') : undefined}
          >
            <Select value={sel} onChange={(e) => pick(e.target.value)}>
              {available.map((e) => (
                <option key={e.key} value={e.key}>
                  {e.label}
                </option>
              ))}
            </Select>
          </Field>
        )}
        {isCustomKey(entry.key) && (
          <Field label={t('settings.model.displayName')} span="full">
            <input
              className="rd-input"
              value={f.label}
              placeholder={t('settings.model.displayName.placeholder')}
              onChange={(e) => set('label', e.target.value)}
            />
          </Field>
        )}
        {entry.editable_base_url && !isCli && (
          <Field
            label={t('settings.model.baseUrl')}
            span="full"
            help={urlMissing ? t('settings.model.required') : undefined}
          >
            <input
              className="rd-input"
              value={f.url}
              placeholder="https://…/v1"
              onChange={(e) => set('url', e.target.value)}
            />
          </Field>
        )}
        {/* A pinned provider still SHOWS where it talks to — it just is not yours to change.
            Anthropic stores base_url:"" (its transport knows its own host), so without the
            display fallback this rendered an empty read-only box that looked like a missing
            setting rather than a fixed one. */}
        {!entry.editable_base_url && !isCli && (entry.base_url || entry.display_base_url) && (
          <Field
            label={t('settings.model.endpoint')}
            span="full"
            help={t('settings.model.endpoint.help')}
          >
            <input
              className="rd-input rd-mono"
              value={entry.base_url || entry.display_base_url}
              readOnly
            />
          </Field>
        )}
        {entry.needs_api_key && (
          <Field
            label={t('settings.model.apiKey')}
            span="full"
            help={
              cfg?.has_api_key
                ? t('settings.model.apiKey.saved')
                : entry.key === ONW_AI_KEY
                  ? t('settings.model.apiKey.onwAi')
                  : t('settings.model.apiKey.help')
            }
          >
            <div className="rd-keyfield">
              <input
                className="rd-input"
                type={showKey ? 'text' : 'password'}
                autoComplete="off"
                value={f.key}
                placeholder={
                  cfg?.has_api_key
                    ? t('settings.model.apiKey.savedPlaceholder')
                    : t('settings.model.apiKey.placeholder')
                }
                onChange={(e) => set('key', e.target.value)}
              />
              {/* Reveal fetches on demand from the human-only reveal-key endpoint — the key is
                  NOT part of any list payload, so it never sits in a cache or in screen context.
                  Only offered when a key is actually stored and the box is still empty (an
                  unsaved draft is already plain text). */}
              {cfg?.has_api_key && !f.key ? (
                <button
                  type="button"
                  className="rd-keyeye"
                  onClick={() => void revealKey()}
                  disabled={revealing}
                  aria-label={t('settings.model.showKey')}
                >
                  <Eye size={17} strokeWidth={1.8} aria-hidden="true" />
                </button>
              ) : null}
              {showKey ? (
                <button
                  type="button"
                  className="rd-keyeye"
                  onClick={() => {
                    setShowKey(false)
                    set('key', '')
                  }}
                  aria-label={t('settings.model.hideKey')}
                >
                  <EyeOff size={17} strokeWidth={1.8} aria-hidden="true" />
                </button>
              ) : null}
            </div>
          </Field>
        )}
        {isCli ? (
          <Field
            label={t('settings.model.binaryPath')}
            span="full"
            help={t('settings.model.binaryPath.help', { binary: entry.cli_binary ?? '' })}
          >
            <input
              className="rd-input"
              value={f.bin}
              placeholder={entry.cli_binary}
              onChange={(e) => set('bin', e.target.value)}
            />
          </Field>
        ) : (
          <Field
            label={t('settings.model.defaultModel')}
            span="full"
            help={t('settings.model.defaultModel.searchHelp')}
          >
            <ModelPicker
              label={t('settings.model.defaultModelFor', { name: entry.label })}
              models={providerModels}
              value={f.model ? `${entry.key}:${f.model}` : ''}
              placeholder={t('settings.model.chooseModel')}
              customProviderKey={entry.key}
              onChange={(ref) =>
                set(
                  'model',
                  ref.startsWith(`${entry.key}:`) ? ref.slice(entry.key.length + 1) : ref,
                )
              }
            />
          </Field>
        )}
        {(entry.key === 'claude_cli' || entry.key === 'codex_cli') && (
          <div style={{ gridColumn: '1 / -1' }}>
            <CliSubscriptionHelp
              provider={entry.key}
              platform={cliPlatform}
              detected={Boolean(detectedClis[entry.key])}
              signIn={cliSignIn?.[entry.key]}
              inContainer={cliInContainer}
              onCheck={onCheckCli}
              terminal={terminal}
            />
          </div>
        )}
      </div>
      {busy ? (
        <div className="rd-help" role="status">
          {isCli || !hostOf(f.url || entry.base_url)
            ? t('settings.model.checkingProvider')
            : t('settings.model.contactingHostLong', { host: hostOf(f.url || entry.base_url) })}
        </div>
      ) : null}
      {mode === 'edit' ? (
        <Btn size="xs" disabled={testing} onClick={() => void testConnection()}>
          {testing ? t('settings.model.testing') : t('settings.model.testConnection')}
        </Btn>
      ) : null}
      {testFailure ? (
        <Field label={t('settings.model.testFailedLabel')} span="full" help={testFailure}>
          <Btn size="xs" onClick={() => openReportProblem({ error: testFailure })}>
            {t('settings.model.reportProblem')}
          </Btn>
        </Field>
      ) : null}
    </Modal>
  )
}

// ── task models + the vision contract ────────────────────────────────────────
function TaskModels({
  toast,
  defaultModel,
  models,
  taskModels,
  onSave,
}: {
  toast: SectionProps['toast']
  defaultModel: string
  models: ModelOption[]
  taskModels: Record<string, string | null>
  onSave: (next: Record<string, string | null>) => void
}) {
  const t = useT()
  const over = taskModels
  // The ONE switch point for permissions_v2 here: the judge picker exists only while it is on
  // (and not before the flag list has loaded).
  const judgePicker = useFlag('permissions_v2') === true
  const taskGroups = judgePicker ? TASK_GROUPS_V2 : TASK_GROUPS
  const taskRows = judgePicker ? TASK_ROWS_V2 : TASK_ROWS
  // A judge model pinned while the flag was on is kept, but it is not a task of this screen while
  // the flag is off: it neither counts nor shows.
  const keys = Object.keys(over).filter((k) => over[k] && (judgePicker || k !== 'approval'))
  const label = (k: string) => {
    const row = taskRows.find(([kk]) => kk === k)
    return row ? t(row[1]) : k
  }
  const resolved = (k: string) => over[k] || defaultModel
  // Only a positively-declared text-only model warns. An unknown model id is UNKNOWN, not
  // incapable — the model field takes free text, so warning on anything unrecognised would
  // cry wolf on every custom gateway.
  const blind = VISION_TASKS.filter(([k]) =>
    modelRejectsImages(resolved(k) || '', models, defaultModel),
  )

  const set = (k: string, v: string) => {
    const next = { ...over }
    if (v) next[k] = v
    else delete next[k]
    onSave(next)
  }

  return (
    <Panel title={t('settings.model.taskModels.title')} sub={t('settings.model.taskModels.sub')}>
      {blind.length ? (
        <div className="rd-banner">
          <span style={{ color: 'var(--warn)', marginTop: 1 }}>
            <TriangleAlert size={14} strokeWidth={1.7} aria-hidden="true" />
          </span>
          <div style={{ flex: 1 }}>
            <div className="rd-banner-title">
              {blind.length === 1
                ? t('settings.model.blindOne', { task: t(blind[0]![1]) })
                : t('settings.model.blindMany', { count: blind.length })}
            </div>
            <div className="rd-banner-sub">
              {t('settings.model.blindDetail', {
                list: blind.map(([k, l]) => t(l) + ' → ' + resolved(k)).join(' • '),
              })}
            </div>
          </div>
        </div>
      ) : null}
      <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 12.5, fontWeight: 600 }}>
            {keys.length
              ? t('settings.model.overridden', { count: keys.length, total: taskRows.length })
              : t('settings.model.allDefault')}
          </div>
          <div className="rd-help" style={{ marginTop: 3, display: 'block', lineHeight: 1.5 }}>
            {keys.length
              ? keys.map(label).join(' • ')
              : t('settings.model.routable', { count: taskRows.length })}
          </div>
        </div>
        {keys.length ? (
          <Btn
            size="xs"
            variant="ghost"
            onClick={() => {
              onSave({})
              toast(t('settings.model.overridesCleared'))
            }}
          >
            {t('settings.model.reset')}
          </Btn>
        ) : null}
      </div>
      {taskGroups.map(([group, rows]) => (
        // A keyed Fragment, NOT a display:contents div. Both keep the wrapper out of the
        // layout, but a real element still sits in the DOM tree — so the panel's
        // `.rd-panel-body > .rd-subhead` rule (its padding and background band) stopped
        // matching, and the group headings rendered flush against the card edge.
        <Fragment key={group}>
          <div className="rd-subhead">{t(group)}</div>
          <div className="rd-formgrid">
            {rows.map(([k, labelKey, helpKey, vision]) => {
              const l = t(labelKey)
              const bad =
                Boolean(vision) && modelRejectsImages(resolved(k) || '', models, defaultModel)
              return (
                <Field key={k} label={l} help={t(helpKey)}>
                  <ModelPicker
                    label={l}
                    models={models}
                    value={over[k] || ''}
                    defaultLabel={
                      k === 'approval'
                        ? t('settings.model.sameAsChat')
                        : vision && modelRejectsImages(defaultModel, models, defaultModel)
                          ? t('settings.model.defaultNoVision')
                          : t('settings.model.default')
                    }
                    // The judge, unset, follows the CONVERSATION's model, not the instance
                    // default — naming the default here would be wrong whenever they differ.
                    defaultModelId={k === 'approval' ? undefined : defaultModel}
                    annotate={
                      vision
                        ? (m) => (m.vision === false ? t('settings.model.noVision') : undefined)
                        : undefined
                    }
                    onChange={(next) => set(k, next)}
                  />
                  {bad ? (
                    <span
                      className="rd-help"
                      style={{
                        color: 'var(--warn)',
                        display: 'block',
                        marginTop: 5,
                        lineHeight: 1.5,
                      }}
                    >
                      {t('settings.model.textOnly', { model: resolved(k) })}
                    </span>
                  ) : null}
                </Field>
              )
            })}
          </div>
        </Fragment>
      ))}
    </Panel>
  )
}

// ── preferred models ─────────────────────────────────────────────────────────
// A draft + explicit Save, NOT eager per-click saving: the shortlist is edited a few
// models at a time, and PUTting on every tick would fire a toast per click.
export function PreferredModels({
  models,
  saved,
  onSave,
}: {
  models: ModelOption[]
  saved: string[]
  onSave: (next: string[]) => void
}) {
  const t = useT()
  const [sel, setSel] = useState<string[]>(saved)
  const dirty = sel.length !== saved.length || saved.some((r) => !sel.includes(r))

  // The saved list arrives async, so seeding useState once would leave the chips empty on a
  // cold load. Re-sync whenever the SAVED list changes identity (a fetch landing, or our own
  // save round-tripping) — never on every keystroke, so an in-progress edit is not clobbered.
  const savedKey = saved.join('\u0000')
  useEffect(() => {
    setSel(saved)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savedKey])

  return (
    <>
      <span className="rd-help">{t('settings.model.preferred.help')}</span>
      <ModelPicker
        multiple
        label={t('settings.model.preferred.title')}
        models={models}
        value={sel}
        emptyHint={<span className="rd-help">{t('settings.model.preferred.empty')}</span>}
        onChange={setSel}
      />
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <Btn size="xs" variant="primary" disabled={!dirty} onClick={() => onSave(sel)}>
          {t('settings.model.preferred.save')}
        </Btn>
        {dirty ? <span className="rd-help">{t('settings.model.preferred.unsaved')}</span> : null}
      </div>
    </>
  )
}

// ── the section ──────────────────────────────────────────────────────────────
export function ModelSection({ toast, gatewayMode = false, openSection }: SectionProps) {
  const t = useT()
  const judgePicker = useFlag('permissions_v2') === true
  const track = useSaving()
  const [subscriptionKeys, setSubscriptionKeys] = useState<string[]>([])
  const providers = useCachedFetchState<ProvidersResponse>(
    '/api/model-config/providers',
    async () => {
      const data = await getJson<ProvidersResponse>('/api/model-config/providers')
      const missing = data.catalog
        .filter(
          (entry) =>
            (entry.key === 'claude_cli' || entry.key === 'codex_cli') &&
            !data.configured_providers[entry.key] &&
            !data.detected_clis[entry.key],
        )
        .map((entry) => entry.key)
      // Keep the sign-in instructions mounted after the binary is detected.
      setSubscriptionKeys((previous) => {
        const added = missing.filter((key) => !previous.includes(key))
        return added.length ? [...previous, ...added] : previous
      })
      return data
    },
    { staleTime: 0 },
  )
  const modelConfig = useCachedFetchState<ModelConfigPublic>(
    '/api/model-config',
    () => getJson<ModelConfigPublic>('/api/model-config'),
    { staleTime: 0 },
  )
  const preferred = useCachedFetchState<PreferredModelsConfig>(
    '/api/preferred-models',
    () => getJson<PreferredModelsConfig>('/api/preferred-models'),
    { staleTime: 0 },
  )
  const { models } = useModels(true)
  useSectionBusy(
    (providers.initialLoading && !providers.data) ||
      (modelConfig.initialLoading && !modelConfig.data) ||
      (preferred.initialLoading && !preferred.data),
  )

  const [editor, setEditor] = useState<{ mode: 'add' | 'edit'; key?: string } | null>(null)

  const terminal =
    gatewayMode && openSection ? { onOpen: () => openSection('terminal') } : undefined
  const baseCatalog = (providers.data?.catalog ?? []).filter(
    (entry) => !gatewayMode || !isLocalOnlyProvider(entry),
  )
  const configured = providers.data?.configured_providers ?? {}
  const customRow = baseCatalog.find((entry) => entry.key === 'custom')
  const catalog = customRow
    ? [
        ...baseCatalog,
        ...Object.keys(configured)
          .filter((key) => key !== 'custom' && isCustomKey(key))
          .map((key) => ({ ...customRow, key })),
      ]
    : baseCatalog
  const detected = providers.data?.detected_clis ?? {}
  const detectedPaths = providers.data?.detected_cli_paths ?? {}
  const cliSignIn = providers.data?.cli_sign_in ?? {}
  const refreshProviders = providers.refresh
  const refreshCliDetection = useCallback(async () => {
    const previous = getCachedQueryData<ProvidersResponse>('/api/model-config/providers')
    const next = await refreshProviders()
    const keys = new Set([
      ...Object.keys(previous?.detected_clis ?? {}),
      ...Object.keys(previous?.detected_cli_paths ?? {}),
      ...Object.keys(next.detected_clis ?? {}),
      ...Object.keys(next.detected_cli_paths ?? {}),
    ])
    if (
      previous &&
      [...keys].some(
        (key) =>
          Boolean(previous.detected_clis?.[key]) !== Boolean(next.detected_clis?.[key]) ||
          (previous.detected_cli_paths?.[key] || '') !== (next.detected_cli_paths?.[key] || ''),
      )
    )
      window.dispatchEvent(new Event(MODEL_CONFIG_CHANGED_EVENT))
    return next
  }, [refreshProviders])
  const { check: checkCliInstallations, error: cliDetectionError } = useCliDetectionPoll(
    refreshCliDetection,
    Boolean(providers.data),
  )
  const subscriptions = catalog.filter(
    (entry) =>
      (entry.key === 'claude_cli' || entry.key === 'codex_cli') &&
      !configured[entry.key] &&
      (subscriptionKeys.includes(entry.key) || !detected[entry.key]),
  )

  // The instance default is stored as a TRANSPORT, so map it back to the catalog key whose
  // transport + base_url match — that is the row whose radio should read as selected.
  // The default is stored as "<provider_key>:<model_id>", so its provider is the prefix.
  // This used to re-derive the key by matching transport + base_url back against the
  // catalogue — a guess that could land on the wrong entry.
  const defaultModelRef = modelConfig.data?.default_model || ''
  const defaultKey = defaultModelRef.split(':')[0] || ''

  // only what's actually set up — the default first.
  // A local CLI enrols by DETECTION, not by stored credentials (it has no api_key or URL to
  // store), so it never appears in `configured`. Filtering on that alone showed "No providers
  // yet" on a machine where the Claude Code CLI was installed, selected as the default model,
  // and already supplying every model picker — see the endpoint's own note about the row
  // "having nothing true to say about itself".
  const rows = catalog
    .filter(
      (e) =>
        (configured[e.key] || detected[e.key]) &&
        !subscriptions.some((subscription) => subscription.key === e.key),
    )
    .sort((a, b) => (a.key === defaultKey ? -1 : b.key === defaultKey ? 1 : 0))
  // Split by the switch. Eleven rows in one run interleaved live providers with switched-off
  // ones, so "what is actually on?" took a scan of every toggle.
  const [showDisabled, setShowDisabled] = useState(false)
  // A detected-only CLI has no stored row, so `configured[key]` is undefined — it is enabled
  // by virtue of being installed. `?.enabled !== false` already reads that correctly.
  const enabledRows = rows.filter((e) => configured[e.key]?.enabled !== false)
  const disabledRows = rows.filter((e) => configured[e.key]?.enabled === false)
  const takenKeys = Object.keys(configured)
  const defaultModel = modelConfig.data?.model || ''

  function announceModelConfigChanged() {
    window.dispatchEvent(new Event(MODEL_CONFIG_CHANGED_EVENT))
  }

  // Keys whose save is in flight: the server probes the provider before it answers, and that
  // can take several seconds on a slow API.
  const [checking, setChecking] = useState<Record<string, string>>({})

  async function putProviderNow(key: string, body: Record<string, unknown>, message: string) {
    const validates = body.enabled !== false
    if (validates) setChecking((c) => ({ ...c, [key]: hostOf(String(body.base_url ?? '')) }))
    try {
      const r = await authFetch(`/api/model-config/providers/${encodeURIComponent(key)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      if (!r.ok) {
        const b = (await r.json().catch(() => null)) as { detail?: string } | null
        toast(b?.detail || t('settings.model.saveFailed', { status: r.status }))
        return
      }
      const saved = (await r.json().catch(() => null)) as {
        key_status?: string
        error?: string
      } | null
      void providers.refresh()
      announceModelConfigChanged()
      if (validates && (saved?.key_status === 'invalid' || saved?.key_status === 'unreachable')) {
        toast(
          t('settings.model.savedCheckFailed', {
            error: saved.error || t('settings.model.couldNotVerify'),
          }),
        )
      } else {
        toast(message)
      }
    } catch {
      toast(t('settings.model.unreachable'))
    } finally {
      if (validates)
        setChecking((c) => Object.fromEntries(Object.entries(c).filter(([k]) => k !== key)))
    }
  }

  // DELETE /providers/{key}, not the sibling /providers/{key}/key — that one drops only the
  // API key and keeps `enabled: false`, so the provider never left the list however many
  // times you pressed Remove. (Removing only the key is `/key`, which nothing here calls.)
  async function removeProviderNow(key: string) {
    try {
      const r = await authFetch(`/api/model-config/providers/${encodeURIComponent(key)}`, {
        method: 'DELETE',
      })
      if (!r.ok) {
        const b = (await r.json().catch(() => null)) as { detail?: string } | null
        toast(b?.detail || t('settings.model.removeFailed', { status: r.status }))
        return
      }
      void providers.refresh()
      announceModelConfigChanged()
      toast(t('settings.model.removed'))
    } catch {
      toast(t('settings.model.unreachable'))
    }
  }

  async function putDefaultModelNow(ref: string) {
    try {
      const r = await authFetch('/api/model-config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ default_model: ref }),
      })
      if (!r.ok) {
        const b = (await r.json().catch(() => null)) as { detail?: string } | null
        toast(b?.detail || t('settings.model.setDefaultFailed', { status: r.status }))
        return
      }
      void modelConfig.refresh()
      announceModelConfigChanged()
      toast(t('settings.model.defaultSet'))
    } catch {
      toast(t('settings.model.unreachable'))
    }
  }

  async function putPreferredNow(models: string[], message: string) {
    try {
      const r = await authFetch('/api/preferred-models', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ models }),
      })
      if (!r.ok) {
        toast(t('settings.model.saveFailed', { status: r.status }))
        return
      }
      void preferred.refresh()
      // The shortlist drives the "Preferred" group in EVERY picker, and `preferred` is a
      // flag the backend stamps onto GET /api/models — which useModels caches at module
      // level. Without this the chat panel, the dock, the task-model rows and the
      // Automation editor all kept the old group until a full page reload.
      announceModelConfigChanged()
      toast(message)
    } catch {
      toast(t('settings.model.unreachable'))
    }
  }

  async function putTaskModelsNow(next: Record<string, string | null>) {
    // The endpoint takes the WHOLE map; an omitted task would silently keep its old pin.
    // The judge's row exists only with permissions_v2; leaving it out while the flag is off keeps
    // a pin made earlier. Sending TASK_ROWS alone dropped every judge pick, answered 200, and the
    // picker snapped back to "Same as chat model" on the refresh.
    const full: Record<string, string | null> = {}
    for (const [k] of judgePicker ? TASK_ROWS_V2 : TASK_ROWS) full[k] = next[k] || null
    try {
      const r = await authFetch('/api/model-config/task-models', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(full),
      })
      if (!r.ok) {
        const b = (await r.json().catch(() => null)) as { detail?: string } | null
        toast(b?.detail || t('settings.model.saveFailed', { status: r.status }))
        return
      }
      void modelConfig.refresh()
      announceModelConfigChanged()
    } catch {
      toast(t('settings.model.unreachable'))
    }
  }

  // Every write below shows the shell's "Saving…" pill while it is in flight.
  const saving =
    <A extends unknown[]>(write: (...args: A) => Promise<void>) =>
    (...args: A) =>
      track(() => write(...args))
  const putProvider = saving(putProviderNow)
  const removeProvider = saving(removeProviderNow)
  const putDefaultModel = saving(putDefaultModelNow)
  const putPreferred = saving(putPreferredNow)
  const putTaskModels = saving(putTaskModelsNow)

  return (
    <>
      <Panel
        title={t('settings.model.providers.title')}
        sub={t('settings.model.providers.sub')}
        actions={
          <Btn size="xs" onClick={() => setEditor({ mode: 'add' })}>
            <Plus size={12} aria-hidden="true" /> {t('settings.model.addProvider')}
          </Btn>
        }
      >
        {rows.length ? (
          <div
            className="rd-provlist"
            role="radiogroup"
            aria-label={t('settings.model.defaultProvider')}
          >
            {(() => {
              const row = (entry: (typeof rows)[number]) => (
                <ProviderRow
                  key={entry.key}
                  entry={entry}
                  cfg={configured[entry.key] ?? DETECTED_CLI_CFG}
                  isDefault={defaultKey === entry.key}
                  detected={Boolean(detected[entry.key])}
                  detectedPath={detectedPaths[entry.key] || ''}
                  signIn={cliSignIn[entry.key]}
                  toast={toast}
                  checking={checking[entry.key]}
                  onEdit={(k) => setEditor({ mode: 'edit', key: k })}
                  onToggle={(k, v) =>
                    void putProvider(
                      k,
                      { enabled: v },
                      v ? t('settings.model.enabled') : t('settings.model.disabled'),
                    )
                  }
                  subscription={
                    cliSignIn[entry.key] === 'not_signed_in'
                      ? {
                          platform: providers.data?.cli_host_platform,
                          inContainer: providers.data?.cli_in_container,
                          onCheck: checkCliInstallations,
                          terminal,
                        }
                      : undefined
                  }
                />
              )
              return (
                <>
                  {/* The enabled group carries a heading only when there is a disabled group to
                      distinguish it from — otherwise it labels the entire list and says nothing. */}
                  {enabledRows.length && disabledRows.length ? (
                    <div className="rd-provgroup">
                      {t('settings.model.enabled')}
                      <span>{enabledRows.length}</span>
                    </div>
                  ) : null}
                  {enabledRows.map(row)}
                  {disabledRows.length ? (
                    <>
                      {/* Collapsed by default: switched-off providers are the part you are NOT
                          working with, and they outnumbered the live ones here. */}
                      <button
                        type="button"
                        className="rd-provgroup rd-provgroup--toggle"
                        aria-expanded={showDisabled}
                        onClick={() => setShowDisabled((v) => !v)}
                      >
                        <ChevronRight
                          size={11}
                          strokeWidth={2.6}
                          aria-hidden="true"
                          style={{
                            transform: showDisabled ? 'rotate(90deg)' : 'none',
                            transition: 'transform .15s ease',
                          }}
                        />
                        {t('settings.model.disabled')}
                        <span>{disabledRows.length}</span>
                      </button>
                      {showDisabled ? disabledRows.map(row) : null}
                    </>
                  ) : null}
                </>
              )
            })()}
          </div>
        ) : (
          <Empty
            title={t('settings.model.noProviders')}
            body={t('settings.model.noProviders.body')}
          />
        )}
        {subscriptions.length > 0 && (
          <div role="group" aria-label={t('settings.model.connectSubscription')}>
            <div className="rd-provgroup">{t('settings.model.connectSubscription')}</div>
            <div className="rd-provlist">
              {subscriptions.map((entry) => (
                <ProviderRow
                  key={entry.key}
                  entry={entry}
                  cfg={DETECTED_CLI_CFG}
                  isDefault={defaultKey === entry.key}
                  detected={Boolean(detected[entry.key])}
                  detectedPath={detectedPaths[entry.key] || ''}
                  signIn={cliSignIn[entry.key]}
                  toast={toast}
                  onEdit={(key) => setEditor({ mode: 'edit', key })}
                  onToggle={(key, enabled) =>
                    void putProvider(
                      key,
                      { enabled },
                      enabled ? t('settings.model.enabled') : t('settings.model.disabled'),
                    )
                  }
                  subscription={{
                    platform: providers.data?.cli_host_platform,
                    inContainer: providers.data?.cli_in_container,
                    onCheck: checkCliInstallations,
                    terminal,
                  }}
                />
              ))}
            </div>
          </div>
        )}
        {cliDetectionError && (
          <div className="rd-help" role="status">
            {cliDetectionError}
          </div>
        )}
        <Field
          label={t('settings.model.defaultModel')}
          help={t('settings.model.defaultModel.help')}
        >
          <ModelPicker
            label={t('settings.model.defaultModel')}
            models={models}
            value={defaultModelRef}
            annotate={(m) => cliDefaultNote(m, providers.data?.cli_default_models, t)}
            onChange={(next) => void putDefaultModel(next)}
          />
        </Field>
      </Panel>

      <Panel title={t('settings.model.preferred.title')} sub={t('settings.model.preferred.sub')}>
        <PreferredModels
          models={models}
          saved={preferred.data?.models ?? []}
          onSave={(next) => void putPreferred(next, t('settings.model.preferred.saved'))}
        />
      </Panel>

      <TaskModels
        toast={toast}
        defaultModel={defaultModel}
        models={models}
        taskModels={modelConfig.data?.task_models ?? {}}
        onSave={(next) => void putTaskModels(next)}
      />

      <TurnTimeLimitPanel toast={toast} />

      {editor && catalog.length > 0 && (
        <ProviderModal
          mode={editor.mode}
          editKey={editor.key}
          cfg={editor.key ? configured[editor.key] : undefined}
          catalog={catalog}
          models={models}
          cliPlatform={providers.data?.cli_host_platform}
          detectedClis={detected}
          cliSignIn={cliSignIn}
          cliInContainer={providers.data?.cli_in_container}
          onCheckCli={checkCliInstallations}
          terminal={terminal}
          taken={takenKeys}
          isDefault={editor.key === defaultKey}
          toast={toast}
          onClose={() => setEditor(null)}
          onSave={(key, patch) => {
            // Adding "Custom" when one exists must not overwrite it: it gets its own key.
            if (editor.mode === 'add' && key === 'custom') key = newCustomKey(takenKeys)
            const entry = catalog.find((e) => e.key === key) ?? customRow
            const body: Record<string, unknown> = { enabled: true }
            if (isCustomKey(key)) body.label = patch.label
            if (entry?.cli_binary) body.base_url = patch.bin
            else body.base_url = patch.url
            if (patch.model) body.model = patch.model
            if (patch.key) body.api_key = patch.key
            return putProvider(
              key,
              body,
              configured[key] ? t('settings.model.updated') : t('settings.model.added'),
            )
          }}
          onRemove={(key) => void removeProvider(key)}
        />
      )}
    </>
  )
}
