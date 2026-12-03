import { useEffect, useRef } from 'react'
import { Mic } from 'lucide-react'
import { useDictation } from './useDictation'
import { useVoiceCall } from './voiceCall'
import { useT } from '../../../i18n'

// Dictate into the message box (owner, 2026-11-03): beside Send, your words written in as you say
// them — by macOS's own dictation in the Mac desktop app, by the browser's speech recognition
// elsewhere (`useDictation`). Hidden where neither can, and during a voice call (the call already
// has the microphone, and hears you).

// Message keys, translated at render.
const LABEL = {
  idle: 'chat.lucius.dictate.idle',
  listening: 'chat.lucius.dictate.listening',
  blocked: 'chat.lucius.dictate.blocked',
  'no-service': 'chat.lucius.dictate.noService',
  'no-mic': 'chat.lucius.dictate.noMic',
  'no-speech': 'chat.lucius.dictate.noSpeech',
  'no-start': 'chat.lucius.dictate.noStart',
  other: 'chat.lucius.dictate.other',
  system: 'chat.lucius.dictate.system',
} as const

export function DictateButton({
  onText,
  focusBox,
  empty,
}: {
  onText: (text: string, final: boolean) => void
  /** The caret into the message box: the Mac's own dictation types wherever it is. */
  focusBox: () => void
  /** The message box is empty: once it empties under dictation (sent, or cleared), it stops,
   *  so the next message starts fresh with a tap of the mic (owner, 2026-11-03). */
  empty: boolean
}) {
  const t = useT()
  const dictation = useDictation(onText, focusBox)
  const inCall = useVoiceCall().phase !== 'idle'
  const wasEmpty = useRef(empty)
  const { listening, cancel, stop } = dictation
  useEffect(() => {
    if (listening && empty && !wasEmpty.current) cancel()
    wasEmpty.current = empty
  }, [empty, listening, cancel])
  // A call takes the microphone and hears you itself: dictation still running would type what
  // you say to Lucius into the box (owner, 2026-11-03).
  useEffect(() => {
    if (inCall && listening) stop()
  }, [inCall, listening, stop])
  if (!dictation.supported || inCall) return null
  const problemText = (problem: NonNullable<typeof dictation.problem>) =>
    problem === 'other' && dictation.problemCode
      ? t('chat.lucius.dictate.otherCode', { code: dictation.problemCode })
      : t(LABEL[problem])
  const label = dictation.listening
    ? t(LABEL.listening)
    : dictation.problem
      ? problemText(dictation.problem)
      : t(LABEL.idle)
  return (
    <span className="lx-dictate-wrap">
      {dictation.noticed && dictation.problem && (
        <span className="lx-dictate-tip" role="status">
          {problemText(dictation.problem)}
        </span>
      )}
      <button
        type="button"
        className="lx-dictate"
        aria-label={label}
        title={label}
        aria-pressed={dictation.listening}
        data-problem={dictation.problem || undefined}
        onMouseDown={(e) => e.preventDefault()}
        onClick={dictation.toggle}
      >
        <Mic size={16} />
      </button>
    </span>
  )
}
