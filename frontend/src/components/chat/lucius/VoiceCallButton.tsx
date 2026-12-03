import { useNavigate } from '@tanstack/react-router'
import { authFetch } from '../../../api/client'
import { useFlag } from '../../../hooks/useFlag'
import { useIsMobile } from '../../../hooks/useIsMobile'
import { dispatchScreenCommand } from '../../../lucius/bus'
import { CONNECTORS_OPEN_SETUP_SPEC } from '../../../lucius/screenCommands'
import { useQueryCache } from '../../../state/queryCache'
import { dismissProblem, startCall, useVoiceCall } from './voiceCall'
import { useT } from '../../../i18n'

// The Call button (`voice_calls` flag), in the composer's Send slot: typing and calling are
// alternative ways in, so they share one slot — Call while the box is empty, Send once you type.
// It is there before calls are set up too, so a new owner can find them (owner, 2026-11-12).
// It never errors inline (owner, 2026-11-03): not set up → it opens Voice calls in Connectors; set up but
// not working → the reason appears in the call notice above the composer (VoiceCallNotice).

interface VoiceReadiness {
  ready: boolean
  language?: string
  stt_model?: string
  tts_model?: string
  tts_voice?: string
  worker: { flag_on: boolean; libraries_installed: boolean; running: boolean; error: string }
}

export const VOICE_CONFIG_KEY = 'voice-config'

async function fetchVoiceConfig(): Promise<VoiceReadiness> {
  const r = await authFetch('/api/voice/config')
  if (!r.ok) throw new Error(`voice config ${r.status}`)
  return r.json()
}

export function useVoiceReadiness(): VoiceReadiness | undefined {
  const on = useFlag('voice_calls')
  const { data } = useQueryCache(VOICE_CONFIG_KEY, fetchVoiceConfig, { enabled: on === true })
  return on === true ? data : undefined
}

/** Whether the composer's Send slot may hold Call: only once the flag is on and the server has
 *  answered, so the slot never draws nothing (flag off left no Send at all, 2026-11-05). Not set
 *  up still holds Call — pressing it opens setup (owner, 2026-11-12). */
export function useCallInSendSlot(): boolean {
  const readiness = useVoiceReadiness()
  const call = useVoiceCall()
  return readiness !== undefined && call.phase === 'idle'
}

/** Takes the owner to Voice calls in Connectors. The tab may not be mounted yet: the command waits
 *  for it. */
export function useOpenVoiceSetup(): () => void {
  const navigate = useNavigate()
  return () => {
    dismissProblem()
    dispatchScreenCommand({ name: CONNECTORS_OPEN_SETUP_SPEC.name, args: { id: 'voice' } })
    void navigate({ to: '/connectors' } as never)
  }
}

/** Our own, not an icon set's: four thick bars stay clear on the message box's small button, where
 *  Lucide's six thin ones got busy, and it reads as talking to Lucius (owner, 2026-11-05). */
function VoiceBars({ large }: { large: boolean }) {
  const size = large ? 22 : 15
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={large ? 2.4 : 3}
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path d="M4.5 10v4" />
      <path d="M9.5 6v12" />
      <path d="M14.5 3v18" />
      <path d="M19.5 8v8" />
    </svg>
  )
}

export function VoiceCallButton({
  sessionId,
  tone = 'composer',
}: {
  sessionId: string
  /** `pill`: the dock's collapsed pill, where a call starts without opening the chat. `fab`: a
   *  phone's round button, for the same reason. */
  tone?: 'composer' | 'pill' | 'fab'
}) {
  const t = useT()
  const on = useFlag('voice_calls')
  const readiness = useVoiceReadiness()
  const call = useVoiceCall()
  const openSetup = useOpenVoiceSetup()
  const mobile = useIsMobile()
  // Mid-call the slot is the composer's Send again: typing goes to Lucius, the call goes on.
  if (on !== true || call.phase !== 'idle') return null

  const needsSetup = !!readiness && !readiness.ready
  const label = needsSetup ? t('chat.voice.button.setUp') : t('chat.voice.button.call')
  // In a phone's chat the call is what you came for; the pill and the round button keep your place
  // on whatever screen you're on (owner, 2026-11-06).
  const view = tone === 'composer' && mobile ? 'stage' : 'bar'
  return (
    <button
      type="button"
      className={'lx-call-btn' + (tone === 'composer' ? '' : ` lx-call-btn--${tone}`)}
      aria-label={label}
      title={label}
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => (needsSetup ? openSetup() : void startCall(sessionId, view))}
    >
      <VoiceBars large={tone === 'fab'} />
    </button>
  )
}
