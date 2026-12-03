// Settings › Intelligence → AI analysis: the model-written layers on watched tickers (explained
// alerts, Lucius's read on every watch story) and how far their opinion may go.
import { OPINION_OPTIONS } from '../../../../intel/monitoringConfig'
import type { OpinionLevel } from '../../../../intel/monitoringConfig'
import { Field, Panel, Select, Toggle, row } from '../../ds'
import { NumberInput } from './fields'
import type { PanelProps } from './fields'
import { useT, type MessageKey } from '../../../../../i18n'

const OPINION_KEYS: Record<OpinionLevel, { label: MessageKey; help: MessageKey }> = {
  information: {
    label: 'settings.intel.opinion.information',
    help: 'settings.intel.opinion.information.help',
  },
  lean: { label: 'settings.intel.opinion.lean', help: 'settings.intel.opinion.lean.help' },
  suggest: { label: 'settings.intel.opinion.suggest', help: 'settings.intel.opinion.suggest.help' },
}

export function AiAnalysisPanel({ cfg, save }: PanelProps) {
  const t = useT()
  const reads = cfg.watch_reads_enabled ?? true
  const level = cfg.ai_opinion_level ?? 'information'
  const chosen = OPINION_OPTIONS.find((o) => o.value === level) ?? OPINION_OPTIONS[0]!

  return (
    <Panel title={t('settings.intel.ai.title')} sub={t('settings.intel.ai.sub')}>
      {row(
        t('settings.intel.ai.explained'),
        t('settings.intel.ai.explained.help'),
        <Toggle
          on={cfg.explained_alerts_enabled ?? true}
          label={t('settings.intel.ai.explained')}
          onChange={(v) =>
            save(
              { explained_alerts_enabled: v },
              v ? t('settings.intel.ai.explained.on') : t('settings.intel.ai.explained.off'),
            )
          }
        />,
      )}
      {row(
        t('settings.intel.ai.reads'),
        t('settings.intel.ai.reads.help'),
        <Toggle
          on={reads}
          label={t('settings.intel.ai.reads.toggle')}
          onChange={(v) =>
            save(
              { watch_reads_enabled: v },
              v ? t('settings.intel.ai.reads.on') : t('settings.intel.ai.reads.off'),
            )
          }
        />,
      )}
      <div className="rd-formgrid">
        <Field label={t('settings.intel.ai.perDay')} help={t('settings.intel.ai.perDay.help')}>
          <NumberInput
            id="watch-reads-per-day"
            value={cfg.watch_reads_per_day ?? 20}
            min={0}
            max={50}
            disabled={!reads}
            onCommit={(n) =>
              save({ watch_reads_per_day: n }, t('settings.intel.ai.perDay.updated'))
            }
          />
        </Field>
        <Field
          label={t('settings.intel.ai.opinion')}
          help={`${t(OPINION_KEYS[chosen.value].help)} ${t('settings.intel.ai.notAdvice')}`}
        >
          <Select
            aria-label={t('settings.intel.ai.opinion.aria')}
            value={level}
            onChange={(e) =>
              save(
                { ai_opinion_level: e.target.value as OpinionLevel },
                t('settings.intel.ai.opinion.updated'),
              )
            }
          >
            {OPINION_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {t(OPINION_KEYS[o.value].label)}
              </option>
            ))}
          </Select>
        </Field>
      </div>
    </Panel>
  )
}
