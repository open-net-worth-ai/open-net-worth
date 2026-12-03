// Settings › Intelligence → Advanced: the thresholds behind crash-watch and news-spike alerts.
// Collapsed by default — the defaults are calibrated per asset class.
import { useState } from 'react'
import type { CrashThresholds } from '../../../../intel/monitoringConfig'
import { DEFAULT_CRASH } from '../../../../intel/monitoringConfig'
import { Btn, Field, Panel } from '../../ds'
import { NumberInput } from './fields'
import type { PanelProps } from './fields'
import { useT, type MessageKey } from '../../../../../i18n'

const CRASH_FIELDS: { key: keyof CrashThresholds; labelKey: MessageKey }[] = [
  { key: 'equity', labelKey: 'settings.intel.advanced.crash.equity' },
  { key: 'commodity', labelKey: 'settings.intel.advanced.crash.commodity' },
  { key: 'crypto', labelKey: 'settings.intel.advanced.crash.crypto' },
]

export function AdvancedPanel({ cfg, save }: PanelProps) {
  const t = useT()
  const [open, setOpen] = useState(false)
  const active = cfg.enabled
  const ct = cfg.crash_thresholds ?? DEFAULT_CRASH

  return (
    <Panel
      title={t('settings.intel.advanced.title')}
      sub={t('settings.intel.advanced.sub')}
      actions={
        <Btn size="xs" variant="ghost" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          {open ? t('settings.intel.advanced.hide') : t('settings.intel.advanced.show')}
        </Btn>
      }
    >
      {open ? (
        <div className="rd-formgrid">
          {CRASH_FIELDS.map((f) => (
            <Field key={f.key} label={t(f.labelKey)} help={t('settings.intel.advanced.crash.help')}>
              <NumberInput
                id={`crash-${f.key}`}
                value={ct[f.key]}
                min={1}
                max={99}
                step={0.5}
                integer={false}
                disabled={!active}
                onCommit={(n) =>
                  save(
                    { crash_thresholds: { ...ct, [f.key]: n } },
                    t('settings.intel.advanced.crash.updated'),
                  )
                }
              />
            </Field>
          ))}
          <Field
            label={t('settings.intel.advanced.spikeFloor')}
            help={t('settings.intel.advanced.spikeFloor.help')}
          >
            <NumberInput
              id="spike-min-abs"
              value={cfg.spike_min_abs ?? 5}
              min={1}
              max={50}
              disabled={!active}
              onCommit={(n) =>
                save({ spike_min_abs: n }, t('settings.intel.advanced.spikeFloor.updated'))
              }
            />
          </Field>
          <Field
            label={t('settings.intel.advanced.spikeFactor')}
            help={t('settings.intel.advanced.spikeFactor.help')}
          >
            <NumberInput
              id="spike-factor"
              value={cfg.spike_factor ?? 3}
              min={1}
              max={20}
              step={0.1}
              integer={false}
              disabled={!active}
              onCommit={(n) =>
                save({ spike_factor: n }, t('settings.intel.advanced.spikeFactor.updated'))
              }
            />
          </Field>
        </div>
      ) : (
        <span className="rd-help">
          {t('settings.intel.advanced.summary', {
            equity: ct.equity,
            commodity: ct.commodity,
            crypto: ct.crypto,
            articles: cfg.spike_min_abs ?? 5,
            factor: cfg.spike_factor ?? 3,
          })}
        </span>
      )}
    </Panel>
  )
}
