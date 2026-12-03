// Settings › Intelligence → What Intel should tell me: the person's own words that Lucius reads
// when deciding which news reaches them now, which waits for a roundup and which stays in the
// Intel tab. Shown only while the `intel_delivery_decider` experiment is on.
import { Panel } from '../../ds'
import type { PanelProps } from './fields'
import { useT } from '../../../../../i18n'

export const DELIVERY_INSTRUCTIONS_MAX = 1000

export function DeliveryPanel({ cfg, save }: PanelProps) {
  const t = useT()
  const saved = cfg.delivery_instructions ?? ''
  return (
    <Panel title={t('settings.intel.delivery.title')} sub={t('settings.intel.delivery.sub')}>
      <textarea
        className="rd-textarea"
        rows={4}
        maxLength={DELIVERY_INSTRUCTIONS_MAX}
        aria-label={t('settings.intel.delivery.title')}
        placeholder={t('settings.intel.delivery.placeholder')}
        defaultValue={saved}
        key={saved}
        onBlur={(e) => {
          const next = e.target.value.trim()
          if (next !== saved)
            save({ delivery_instructions: next }, t('settings.intel.delivery.saved'))
        }}
      />
    </Panel>
  )
}
