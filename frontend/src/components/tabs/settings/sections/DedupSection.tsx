// Settings → Duplicate Detection. Ported from the DedupSection in
// design_handoffs/settings_handoff/prototype/redesign/settings.jsx.
//
// Two panels: the engine's configuration, then the pairs it has already ruled on. The engine
// skips re-flagging what it has decided, so forgetting a decision is how you make it look again.
import { useState } from 'react'
import {
  forgetMatchDecision,
  getDedupConfig,
  listMatchDecisions,
  setDedupConfig,
} from '../../../../api/matches'
import type {
  DedupConfig,
  DedupPolicy,
  MatchDecision,
  MatchDecisionsResponse,
} from '../../../../api/matches'
import { useModels } from '../../../../hooks/useModels'
import { useCachedFetchState } from '../../../../state/queryCache'
import { fDate } from '../../../../utils/format'
import { ModelPicker } from '../../../ui'
import { Btn, Field, Panel, Select, Toggle, row, useSectionBusy } from '../ds'
import type { SectionProps } from '../ds'
import { useT, type MessageKey } from '../../../../i18n'

const POLICY_LABELS: Record<DedupPolicy, MessageKey> = {
  review_all: 'settings.dedup.policy.reviewAll',
  auto_transfers: 'settings.dedup.policy.autoTransfers',
  auto_high: 'settings.dedup.policy.autoHigh',
}

const VERDICT_LABELS: Record<MatchDecision['verdict'], MessageKey> = {
  same: 'settings.dedup.verdict.same',
  different: 'settings.dedup.verdict.different',
  pair: 'settings.dedup.verdict.pair',
}

const OUTCOME_KEYS: Record<MatchDecision['verdict'], MessageKey> = {
  same: 'settings.dedup.outcome.merged',
  pair: 'settings.dedup.outcome.linked',
  different: 'settings.dedup.outcome.keptBoth',
}

function decisionLine(d: MatchDecision, t: ReturnType<typeof useT>): string {
  const payee = d.payee_label || t('settings.dedup.unlabelledPair')
  const amount = d.amount_bucket ? ' • ' + d.amount_bucket : ''
  const outcome = t(OUTCOME_KEYS[d.verdict] ?? 'settings.dedup.outcome.keptBoth')
  return payee + amount + outcome
}

export function DedupSection({ toast }: SectionProps) {
  const t = useT()
  const {
    data: cfg,
    initialLoading: loadingCfg,
    refresh: refreshCfg,
  } = useCachedFetchState<DedupConfig>('/api/matches/config', getDedupConfig, { staleTime: 0 })
  useSectionBusy(loadingCfg && !cfg)
  const decisionsKey = '/api/matches/decisions?limit=50'
  const { data: decisions, refresh: refreshDecisions } =
    useCachedFetchState<MatchDecisionsResponse>(decisionsKey, () => listMatchDecisions(50), {
      staleTime: 0,
    })
  const { models, defaultModel } = useModels(true)
  const [busy, setBusy] = useState(false)

  const patch = async (
    p: Partial<Pick<DedupConfig, 'policy' | 'l3_enabled' | 'l3_model' | 'l3_max_per_run'>>,
    message: string,
  ) => {
    setBusy(true)
    try {
      await setDedupConfig(p)
      void refreshCfg()
      toast(message)
    } catch {
      toast(t('settings.dedup.saveFailed'))
    } finally {
      setBusy(false)
    }
  }

  const forget = async (signature: string) => {
    try {
      await forgetMatchDecision(signature)
      void refreshDecisions()
      toast(t('settings.dedup.forgotten'))
    } catch {
      toast(t('settings.dedup.forgetFailed'))
    }
  }

  const policyOptions = (cfg?.policy_options ??
    (Object.keys(POLICY_LABELS) as DedupPolicy[])) as DedupPolicy[]
  const rows = decisions?.decisions ?? []

  return (
    <>
      <Panel title={t('settings.dedup.engine.title')} sub={t('settings.dedup.engine.sub')}>
        <div className="rd-formgrid">
          <Field label={t('settings.dedup.policy.label')} help={t('settings.dedup.policy.help')}>
            <Select
              value={cfg?.policy ?? 'auto_transfers'}
              disabled={busy || !cfg}
              onChange={(e) =>
                void patch(
                  { policy: e.target.value as DedupPolicy },
                  t('settings.dedup.policy.updated'),
                )
              }
            >
              {policyOptions.map((p) => (
                <option key={p} value={p}>
                  {POLICY_LABELS[p] ? t(POLICY_LABELS[p]) : p}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t('settings.dedup.model.label')} help={t('settings.dedup.model.help')}>
            <ModelPicker
              label={t('settings.dedup.model.label')}
              models={models}
              value={cfg?.l3_model ?? ''}
              defaultLabel={t('settings.dedup.model.default')}
              defaultModelId={defaultModel}
              disabled={busy || !cfg}
              onChange={(next) => void patch({ l3_model: next }, t('settings.dedup.model.updated'))}
            />
          </Field>
          <Field
            label={t('settings.dedup.maxChecks.label')}
            help={t('settings.dedup.maxChecks.help')}
          >
            <input
              className="rd-input"
              type="number"
              min={0}
              defaultValue={cfg?.l3_max_per_run ?? 0}
              key={cfg?.l3_max_per_run ?? 'na'}
              onBlur={(e) => {
                const next = Number(e.target.value)
                if (!Number.isFinite(next) || next < 0 || next === cfg?.l3_max_per_run) return
                void patch({ l3_max_per_run: next }, t('settings.dedup.maxChecks.updated'))
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur()
              }}
            />
          </Field>
        </div>
        {row(
          t('settings.dedup.ai.title'),
          t('settings.dedup.ai.help'),
          <Toggle
            on={cfg?.l3_enabled ?? false}
            disabled={busy || !cfg}
            onChange={(v) =>
              void patch(
                { l3_enabled: v },
                v ? t('settings.dedup.ai.enabled') : t('settings.dedup.ai.disabled'),
              )
            }
            label={t('settings.dedup.ai.toggle')}
          />,
        )}
      </Panel>

      <Panel
        title={t('settings.dedup.decisions.title')}
        sub={t('settings.dedup.decisions.sub')}
        flush
      >
        {rows.length ? (
          rows.map((d) => (
            <div className="rd-row" key={d.signature}>
              <div className="rd-row-main">
                <div className="rd-row-sub" style={{ color: 'var(--ink)' }}>
                  {decisionLine(d, t)}
                </div>
                <div className="rd-row-meta">
                  <span>{t(VERDICT_LABELS[d.verdict])}</span>
                  <span>{fDate(d.created_at, 'short', 'always')}</span>
                </div>
              </div>
              <div className="rd-row-actions">
                <Btn size="xs" variant="ghost" onClick={() => void forget(d.signature)}>
                  {t('settings.dedup.forget')}
                </Btn>
              </div>
            </div>
          ))
        ) : (
          <div style={{ padding: '14px 18px' }}>
            <span className="rd-help">{t('settings.dedup.decisions.empty')}</span>
          </div>
        )}
      </Panel>
    </>
  )
}
