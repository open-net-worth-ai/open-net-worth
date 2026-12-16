// Settings → Chat. Split out of ModelSection (2026-08-25) — chat behavior isn't a model-routing
// decision; memory has its own section (MemorySection) since 2026-10-27.
import { PROFILE_KEY, fetchJson } from '../../../../hooks/serverState'
import {
  CHAT_COST_VISIBLE_CHANGED_EVENT,
  CHAT_THINKING_GROUPED_CHANGED_EVENT,
  CHAT_MULTI_TURN_CHANGED_EVENT,
  CHAT_SUGGESTIONS_CHANGED_EVENT,
  SCREEN_AWARENESS_DEFAULT_CHANGED_EVENT,
} from '../../../../hooks/useChatSuggestionsEnabled'
import { authFetch } from '../../../../api/client'
import { setCachedQueryData, useCachedFetchState } from '../../../../state/queryCache'
import { Panel, SegTabs, Toggle, useSectionBusy } from '../ds'
import type { SectionProps } from '../ds'
import { useT, type MessageKey } from '../../../../i18n'

type ResponseDetail = 'brief' | 'normal' | 'detailed'

const RESPONSE_DETAIL_OPTIONS: readonly { value: ResponseDetail; labelKey: MessageKey }[] = [
  { value: 'brief', labelKey: 'settings.chat.detail.brief' },
  { value: 'normal', labelKey: 'settings.chat.detail.normal' },
  { value: 'detailed', labelKey: 'settings.chat.detail.detailed' },
]

// Off, or how many one reply gets: one control, since a count means nothing while they are off.
type SuggestionCount = '0' | '1' | '2' | '3'

export function ChatSection({ toast }: SectionProps) {
  const t = useT()
  const detailOptions = RESPONSE_DETAIL_OPTIONS.map((o) => ({
    value: o.value,
    label: t(o.labelKey),
  }))
  // Follow-up suggestion chips. The control existed in Settings → Appearance before the port
  // (ChatSuggestionsPanel) and was dropped; the profile field, the hook and ChatPanel's consumer
  // all survived, so only the switch was missing.
  const suggestions = useCachedFetchState<{
    chat_suggestions_enabled?: boolean
    chat_suggestions_count?: number
    chat_cost_visible?: boolean
    chat_multi_turn_enabled?: boolean
    chat_thinking_grouped?: boolean
    chat_response_detail?: ResponseDetail | null
    screen_awareness_default?: boolean
  }>(
    PROFILE_KEY,
    () =>
      fetchJson<{
        chat_suggestions_enabled?: boolean
        chat_suggestions_count?: number
        chat_cost_visible?: boolean
        chat_multi_turn_enabled?: boolean
        chat_thinking_grouped?: boolean
        chat_response_detail?: ResponseDetail | null
        screen_awareness_default?: boolean
      }>(PROFILE_KEY),
    { staleTime: 0 },
  )

  useSectionBusy(suggestions.initialLoading && !suggestions.data)

  async function putCostVisible(visible: boolean) {
    try {
      const r = await authFetch(PROFILE_KEY, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_cost_visible: visible }),
      })
      if (!r.ok) {
        toast(t('settings.chat.saveFailed', { status: r.status }))
        return
      }
      const body = (await r.json()) as { profile?: unknown }
      setCachedQueryData(PROFILE_KEY, body.profile ?? body)
      window.dispatchEvent(new Event(CHAT_COST_VISIBLE_CHANGED_EVENT))
      toast(visible ? t('settings.chat.cost.shown') : t('settings.chat.cost.hidden'))
    } catch {
      toast(t('settings.chat.unreachable'))
    }
  }

  async function putSuggestionCount(choice: SuggestionCount) {
    const enabled = choice !== '0'
    try {
      const r = await authFetch(PROFILE_KEY, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          enabled
            ? { chat_suggestions_enabled: true, chat_suggestions_count: Number(choice) }
            : { chat_suggestions_enabled: false },
        ),
      })
      if (!r.ok) {
        toast(t('settings.chat.saveFailed', { status: r.status }))
        return
      }
      // PUT /api/profile answers {ok, profile} — caching the WRAPPER under PROFILE_KEY would
      // hand every other consumer of that key an object with no profile fields on it.
      const body = (await r.json()) as { profile?: unknown }
      setCachedQueryData(PROFILE_KEY, body.profile ?? body)
      // An already-open chat panel listens for this and reacts without a reload.
      window.dispatchEvent(new Event(CHAT_SUGGESTIONS_CHANGED_EVENT))
      toast(enabled ? t('settings.chat.suggestions.on') : t('settings.chat.suggestions.off'))
    } catch {
      toast(t('settings.chat.unreachable'))
    }
  }

  async function putScreenAwarenessDefault(enabled: boolean) {
    try {
      const r = await authFetch(PROFILE_KEY, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ screen_awareness_default: enabled }),
      })
      if (!r.ok) {
        toast(t('settings.chat.saveFailed', { status: r.status }))
        return
      }
      const body = (await r.json()) as { profile?: unknown }
      setCachedQueryData(PROFILE_KEY, body.profile ?? body)
      // This device follows at once, dropping any choice it made with the switch.
      window.dispatchEvent(new Event(SCREEN_AWARENESS_DEFAULT_CHANGED_EVENT))
      toast(
        enabled ? t('settings.chat.screen.onByDefault') : t('settings.chat.screen.offByDefault'),
      )
    } catch {
      toast(t('settings.chat.unreachable'))
    }
  }

  async function putThinkingGrouped(grouped: boolean) {
    try {
      const r = await authFetch(PROFILE_KEY, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_thinking_grouped: grouped }),
      })
      if (!r.ok) {
        toast(t('settings.chat.saveFailed', { status: r.status }))
        return
      }
      const body = (await r.json()) as { profile?: unknown }
      setCachedQueryData(PROFILE_KEY, body.profile ?? body)
      window.dispatchEvent(new Event(CHAT_THINKING_GROUPED_CHANGED_EVENT))
      toast(grouped ? t('settings.chat.grouped.on') : t('settings.chat.grouped.off'))
    } catch {
      toast(t('settings.chat.unreachable'))
    }
  }

  async function putMultiTurnEnabled(enabled: boolean) {
    try {
      const r = await authFetch(PROFILE_KEY, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_multi_turn_enabled: enabled }),
      })
      if (!r.ok) {
        toast(t('settings.chat.saveFailed', { status: r.status }))
        return
      }
      const body = (await r.json()) as { profile?: unknown }
      setCachedQueryData(PROFILE_KEY, body.profile ?? body)
      window.dispatchEvent(new Event(CHAT_MULTI_TURN_CHANGED_EVENT))
      toast(enabled ? t('settings.chat.multiTurn.on') : t('settings.chat.multiTurn.off'))
    } catch {
      toast(t('settings.chat.unreachable'))
    }
  }

  async function putResponseDetail(detail: ResponseDetail) {
    try {
      const r = await authFetch(PROFILE_KEY, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_response_detail: detail }),
      })
      if (!r.ok) {
        toast(t('settings.chat.saveFailed', { status: r.status }))
        return
      }
      const body = (await r.json()) as { profile?: unknown }
      setCachedQueryData(PROFILE_KEY, body.profile ?? body)
      const label = RESPONSE_DETAIL_OPTIONS.find((o) => o.value === detail)?.labelKey
      toast(t('settings.chat.detail.saved', { detail: label ? t(label).toLowerCase() : detail }))
    } catch {
      toast(t('settings.chat.unreachable'))
    }
  }

  return (
    <Panel title={t('settings.chat.title')} sub={t('settings.chat.sub')}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 12.5, fontWeight: 600 }}>{t('settings.chat.suggestions')}</div>
          <div className="rd-help" style={{ marginTop: 3, display: 'block', lineHeight: 1.5 }}>
            {t('settings.chat.suggestions.help')}
          </div>
        </div>
        <SegTabs
          options={[
            { value: '0', label: t('settings.chat.suggestions.none') },
            { value: '1', label: '1' },
            { value: '2', label: '2' },
            { value: '3', label: '3' },
          ]}
          value={
            suggestions.data?.chat_suggestions_enabled === true
              ? (String(suggestions.data.chat_suggestions_count ?? 1) as SuggestionCount)
              : '0'
          }
          onChange={(v) => void putSuggestionCount(v)}
          ariaLabel={t('settings.chat.suggestions')}
        />
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 12.5, fontWeight: 600 }}>{t('settings.chat.screen')}</div>
          <div className="rd-help" style={{ marginTop: 3, display: 'block', lineHeight: 1.5 }}>
            {t('settings.chat.screen.help')}
          </div>
        </div>
        <Toggle
          on={suggestions.data?.screen_awareness_default === true}
          disabled={!suggestions.data}
          onChange={(v) => void putScreenAwarenessDefault(v)}
          label={t('settings.chat.screen')}
        />
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 12.5, fontWeight: 600 }}>{t('settings.chat.cost')}</div>
          <div className="rd-help" style={{ marginTop: 3, display: 'block', lineHeight: 1.5 }}>
            {t('settings.chat.cost.help')}
          </div>
        </div>
        <Toggle
          on={suggestions.data?.chat_cost_visible !== false}
          disabled={!suggestions.data}
          onChange={(v) => void putCostVisible(v)}
          label={t('settings.chat.cost')}
        />
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 12.5, fontWeight: 600 }}>{t('settings.chat.grouped')}</div>
          <div className="rd-help" style={{ marginTop: 3, display: 'block', lineHeight: 1.5 }}>
            {t('settings.chat.grouped.help')}
          </div>
        </div>
        <Toggle
          on={suggestions.data?.chat_thinking_grouped === true}
          disabled={!suggestions.data}
          onChange={(v) => void putThinkingGrouped(v)}
          label={t('settings.chat.grouped')}
        />
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 12.5, fontWeight: 600 }}>{t('settings.chat.detail')}</div>
          <div className="rd-help" style={{ marginTop: 3, display: 'block', lineHeight: 1.5 }}>
            {t('settings.chat.detail.help')}
          </div>
        </div>
        <SegTabs
          options={detailOptions}
          value={suggestions.data?.chat_response_detail ?? 'normal'}
          onChange={(v) => void putResponseDetail(v)}
          ariaLabel={t('settings.chat.detail')}
        />
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 12.5, fontWeight: 600 }}>{t('settings.chat.multiTurn')}</div>
          <div className="rd-help" style={{ marginTop: 3, display: 'block', lineHeight: 1.5 }}>
            {t('settings.chat.multiTurn.help')}
          </div>
        </div>
        <Toggle
          on={suggestions.data?.chat_multi_turn_enabled === true}
          disabled={!suggestions.data}
          onChange={(v) => void putMultiTurnEnabled(v)}
          label={t('settings.chat.multiTurn')}
        />
      </div>
    </Panel>
  )
}
