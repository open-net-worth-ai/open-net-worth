import { useState } from 'react'
import { Info, Sun } from 'lucide-react'
import { KEEP_AWAKE_KEY, getKeepAwake, setKeepAwake } from '../../../api/keepAwake'
import {
  DESKTOP_SETTINGS_KEY,
  desktopBridge,
  fetchDesktopSettings,
} from '../../../platform/desktop'
import { setCachedQueryData, useQueryCache } from '../../../state/queryCache'
import { Switch } from '../../ui'
import { useT } from '../../../i18n'

/** Automations stop while their computer sleeps. Inside the desktop app with a local book the
 *  app holds the switch; anywhere else the server does, where its machine supports it. */
export function KeepAwakeBanner() {
  return desktopBridge() ? <DesktopKeepAwake /> : <ServerKeepAwake />
}

/** True once the banner knows what to show (an error counts), so the page shows the list and the
 *  banner together — fetched late, the banner pushed the cards down after they appeared. */
export function useKeepAwakeSettled(): boolean {
  const desktop = Boolean(desktopBridge())
  const app = useQueryCache(DESKTOP_SETTINGS_KEY, fetchDesktopSettings, { enabled: desktop })
  const server = useQueryCache(KEEP_AWAKE_KEY, getKeepAwake, { enabled: !desktop })
  return !(desktop ? app.initialLoading : server.initialLoading)
}

function DesktopKeepAwake() {
  const t = useT()
  const bridge = desktopBridge()!
  const settings = useQueryCache(DESKTOP_SETTINGS_KEY, fetchDesktopSettings)
  if (!settings.data) return null
  return (
    <KeepAwakeRow
      text={t('automations.keepAwake.desktop')}
      on={settings.data.keepAwake}
      save={async (on) =>
        setCachedQueryData(DESKTOP_SETTINGS_KEY, await bridge.updateSettings({ keepAwake: on }))
      }
    />
  )
}

function ServerKeepAwake() {
  const t = useT()
  const state = useQueryCache(KEEP_AWAKE_KEY, getKeepAwake)
  if (!state.data?.supported) return null
  return (
    <KeepAwakeRow
      text={t('automations.keepAwake.server')}
      on={state.data.enabled}
      save={setKeepAwake}
    />
  )
}

function KeepAwakeRow({
  text,
  on,
  save,
}: {
  text: string
  on: boolean
  save: (on: boolean) => Promise<unknown>
}) {
  const t = useT()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)

  async function change(next: boolean) {
    setBusy(true)
    setError(false)
    try {
      await save(next)
    } catch {
      setError(true)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="a3-awake" data-od-id="automations-keep-awake">
      <Info className="a3-awake-ic" size={15} strokeWidth={1.7} aria-hidden="true" />
      <span className="a3-awake-text">{error ? t('automations.keepAwake.error') : text}</span>
      <span className="a3-awake-ctl">
        <span className="a3-awake-label" aria-hidden="true">
          <Sun className="a3-awake-ic" size={15} strokeWidth={1.7} />
          {t('automations.keepAwake.label')}
        </span>
        <Switch
          className="a3-awake-switch"
          aria-label={t('automations.keepAwake.aria')}
          checked={on}
          disabled={busy}
          onChange={(event) => void change(event.target.checked)}
        />
      </span>
    </div>
  )
}
