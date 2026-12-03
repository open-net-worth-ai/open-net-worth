import type { CallSignal } from './voiceCallStatus'
import { useT } from '../../../i18n'

/** Signal bars, the weaker of the two connections. Rising bars, not a figure in ms: normal
 *  variation in a number looks like a problem. */
export function VoiceCallSignal({ signal }: { signal: CallSignal }) {
  const t = useT()
  return (
    <span
      className="lx-callstage-signal"
      data-bars={signal.bars}
      role="img"
      aria-label={t('chat.voice.signal.aria', { quality: signal.label })}
      title={t('chat.voice.signal.title', { quality: signal.label })}
    >
      <span />
      <span />
      <span />
      <span />
    </span>
  )
}
