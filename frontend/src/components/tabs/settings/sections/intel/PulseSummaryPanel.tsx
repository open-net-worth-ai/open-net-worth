// Settings › Intelligence → Pulse summaries: how much the Holdings brief and each watchlist tab's
// brief say, from a one-clause headline (1) to a short narrative Lucius writes (5).
import type { BriefVerbosity } from '../../../../intel/monitoringConfig'
import { verbosityOf } from '../../../../intel/monitoringConfig'
import { Field, Panel, Select } from '../../ds'
import type { PanelProps } from './fields'
import { useT, type MessageKey } from '../../../../../i18n'

const VERBOSITY_LABELS: Record<BriefVerbosity, MessageKey> = {
  1: 'settings.intel.pulse.level1',
  2: 'settings.intel.pulse.level2',
  3: 'settings.intel.pulse.level3',
  4: 'settings.intel.pulse.level4',
  5: 'settings.intel.pulse.level5',
}

const HOLDINGS_SAMPLES: Record<BriefVerbosity, MessageKey> = {
  1: 'settings.intel.pulse.holdings1',
  2: 'settings.intel.pulse.holdings2',
  3: 'settings.intel.pulse.holdings3',
  4: 'settings.intel.pulse.holdings4',
  5: 'settings.intel.pulse.holdings5',
}

const WATCHLIST_SAMPLES: Record<BriefVerbosity, MessageKey> = {
  1: 'settings.intel.pulse.watchlist1',
  2: 'settings.intel.pulse.watchlist2',
  3: 'settings.intel.pulse.watchlist3',
  4: 'settings.intel.pulse.watchlist4',
  5: 'settings.intel.pulse.watchlist5',
}

function VerbositySelect({
  label,
  value,
  onChange,
}: {
  label: string
  value: BriefVerbosity
  onChange: (v: BriefVerbosity) => void
}) {
  const t = useT()
  return (
    <Select
      aria-label={label}
      value={String(value)}
      onChange={(e) => onChange(Number(e.target.value) as BriefVerbosity)}
    >
      {([1, 2, 3, 4, 5] as BriefVerbosity[]).map((v) => (
        <option key={v} value={v}>
          {t(VERBOSITY_LABELS[v])}
        </option>
      ))}
    </Select>
  )
}

export function PulseSummaryPanel({ cfg, save }: PanelProps) {
  const t = useT()
  const holdings = verbosityOf(cfg, 'holdings')
  const watchlist = verbosityOf(cfg, 'watchlist')
  return (
    <Panel title={t('settings.intel.pulse.title')} sub={t('settings.intel.pulse.sub')}>
      <div className="rd-formgrid">
        <Field label={t('settings.intel.pulse.holdings')} help={t(HOLDINGS_SAMPLES[holdings])}>
          <VerbositySelect
            label={t('settings.intel.pulse.holdings.detail')}
            value={holdings}
            onChange={(v) =>
              save({ holdings_brief_verbosity: v }, t('settings.intel.pulse.holdings.updated'))
            }
          />
        </Field>
        <Field label={t('settings.intel.pulse.watchlist')} help={t(WATCHLIST_SAMPLES[watchlist])}>
          <VerbositySelect
            label={t('settings.intel.pulse.watchlist.detail')}
            value={watchlist}
            onChange={(v) =>
              save({ watchlist_brief_verbosity: v }, t('settings.intel.pulse.watchlist.updated'))
            }
          />
        </Field>
      </div>
    </Panel>
  )
}
