import { Tag } from '../../ui'
import { LuciusMark } from '../../../ui/icons'
import { useT } from '../../../i18n'

/** A paper portfolio Lucius trades on his own: his star on solid ink, apart from the blue
 *  Paper tag beside it. */
export function AutopilotTag() {
  const t = useT()
  return (
    <Tag tone="lucius">
      <LuciusMark size={12} aria-hidden="true" />
      {t('intel.paper.autopilotTag')}
    </Tag>
  )
}
