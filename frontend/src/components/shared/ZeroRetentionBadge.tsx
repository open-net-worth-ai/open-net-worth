import { ShieldCheck } from '../../ui/icons'
import { useT } from '../../i18n'

export function ZeroRetentionBadge() {
  const t = useT()
  return (
    <span className="ui-badge ui-badge--pos zr-badge">
      <ShieldCheck size={13} aria-hidden="true" />
      {t('shared.zeroRetention.badge')}
    </span>
  )
}
