// Settings › Intelligence → Monitoring: whether Lucius watches at all, how often it checks prices
// and scans news, and the paid/unpaid news sources it uses.
import { fDuration } from '../../../../../utils/format'
import {
  FRESHNESS_OPTS,
  NEWS_OPTS,
  PRICE_OPTS,
  intervalOptions,
} from '../../../../intel/monitoringConfig'
import { Field, Panel, Select, Toggle, row } from '../../ds'
import { NumberInput } from './fields'
import type { PanelProps } from './fields'
import { useT, type MessageKey } from '../../../../../i18n'

const FRESHNESS_KEYS: Record<'off' | 'balanced' | 'fast', MessageKey> = {
  off: 'settings.intel.monitoring.freshness.off',
  balanced: 'settings.intel.monitoring.freshness.balanced',
  fast: 'settings.intel.monitoring.freshness.fast',
}

export function MonitoringCadencePanel({ cfg, save }: PanelProps) {
  const t = useT()
  const active = cfg.enabled
  const freshness = cfg.news_freshness ?? 'fast'
  const hotActive = active && freshness !== 'off'
  const webSearch = cfg.web_search_enabled ?? true
  const cadence = active
    ? t('settings.intel.monitoring.cadence', {
        price: fDuration(cfg.price_check_interval_seconds),
        news: fDuration(cfg.news_scan_interval_seconds),
      })
    : t('settings.intel.monitoring.paused')

  return (
    <Panel title={t('settings.intel.monitoring.title')} sub={t('settings.intel.monitoring.sub')}>
      {row(
        t('settings.intel.monitoring.active'),
        cadence,
        <Toggle
          on={active}
          label={t('settings.intel.monitoring.active')}
          onChange={(v) =>
            save(
              { enabled: v },
              v
                ? t('settings.intel.monitoring.resumed')
                : t('settings.intel.monitoring.pausedToast'),
            )
          }
        />,
      )}
      <div className="rd-formgrid">
        <Field
          label={t('settings.intel.monitoring.price')}
          help={t('settings.intel.monitoring.price.help')}
        >
          <Select
            aria-label={t('settings.intel.monitoring.price')}
            value={String(cfg.price_check_interval_seconds)}
            disabled={!active}
            onChange={(e) =>
              save(
                { price_check_interval_seconds: Number(e.target.value) },
                t('settings.intel.monitoring.price.updated'),
              )
            }
          >
            {intervalOptions(PRICE_OPTS, cfg.price_check_interval_seconds).map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field
          label={t('settings.intel.monitoring.news')}
          help={t('settings.intel.monitoring.news.help')}
        >
          <Select
            aria-label={t('settings.intel.monitoring.news')}
            value={String(cfg.news_scan_interval_seconds)}
            disabled={!active}
            onChange={(e) =>
              save(
                { news_scan_interval_seconds: Number(e.target.value) },
                t('settings.intel.monitoring.news.updated'),
              )
            }
          >
            {intervalOptions(NEWS_OPTS, cfg.news_scan_interval_seconds).map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field
          label={t('settings.intel.monitoring.freshness')}
          help={t('settings.intel.monitoring.freshness.help')}
        >
          <Select
            aria-label={t('settings.intel.monitoring.freshness')}
            value={freshness}
            disabled={!active}
            onChange={(e) =>
              save(
                { news_freshness: e.target.value as 'off' | 'balanced' | 'fast' },
                t('settings.intel.monitoring.freshness.updated'),
              )
            }
          >
            {FRESHNESS_OPTS.map((o) => (
              <option key={o.value} value={o.value}>
                {t(FRESHNESS_KEYS[o.value])}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      {row(
        t('settings.intel.monitoring.breaking', {
          state: hotActive
            ? t('settings.intel.monitoring.breaking.active')
            : t('settings.intel.monitoring.breaking.off'),
        }),
        hotActive
          ? t('settings.intel.monitoring.breaking.on.help')
          : t('settings.intel.monitoring.breaking.off.help'),
        <Toggle
          on={cfg.outlet_feeds_enabled ?? true}
          disabled={!hotActive}
          label={t('settings.intel.monitoring.outlets')}
          onChange={(v) =>
            save(
              { outlet_feeds_enabled: v },
              v
                ? t('settings.intel.monitoring.outlets.on')
                : t('settings.intel.monitoring.outlets.off'),
            )
          }
        />,
      )}
      {row(
        t('settings.intel.monitoring.web'),
        t('settings.intel.monitoring.web.help'),
        <Toggle
          on={webSearch}
          disabled={!active}
          label={t('settings.intel.monitoring.web')}
          onChange={(v) =>
            save(
              { web_search_enabled: v },
              v ? t('settings.intel.monitoring.web.on') : t('settings.intel.monitoring.web.off'),
            )
          }
        />,
      )}
      <div className="rd-formgrid">
        <Field
          label={t('settings.intel.monitoring.budget')}
          help={t('settings.intel.monitoring.budget.help')}
        >
          <NumberInput
            id="search-budget"
            value={cfg.search_budget ?? 15}
            min={1}
            max={50}
            disabled={!webSearch || !active}
            onCommit={(n) =>
              save({ search_budget: n }, t('settings.intel.monitoring.budget.updated'))
            }
          />
        </Field>
      </div>
    </Panel>
  )
}
