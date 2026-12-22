import { useState } from 'react'
import { refreshLogoSet, setKeepAllLogos, useLogoSet } from '../../../../api/merchantLogos'
import { useT } from '../../../../i18n'
import { fDateTime } from '../../../../utils/format'
import { Field, Toggle } from '../ds'

/** Settings → Appearance: keep every logo on this server instead of fetching one at a time. */
export function LogoSetField({ toast }: { toast: (message: string) => void }) {
  const t = useT()
  const [polling, setPolling] = useState(false)
  const set = useLogoSet(polling)
  const downloading = set?.state === 'downloading'
  if (polling && set && !downloading) setPolling(false)

  async function change(run: () => Promise<{ state: string }>) {
    try {
      setPolling((await run()).state === 'downloading')
    } catch {
      toast(t('settings.appearance.unreachable'))
    }
  }

  return (
    <Field
      label={t('settings.appearance.keepAllLogos')}
      help={t('settings.appearance.keepAllLogos.help')}
    >
      <Toggle
        on={set?.keep_all ?? false}
        onChange={(v) => void change(() => setKeepAllLogos(v))}
        disabled={!set || downloading}
        label={t('settings.appearance.keepAllLogos')}
      />
      {set?.keep_all && (
        <span className="rd-help" role="status">
          {downloading && t('settings.appearance.keepAllLogos.downloading')}
          {set.state === 'ready' &&
            t('settings.appearance.keepAllLogos.ready', {
              files: (set.files ?? 0).toLocaleString(),
              size: `${Math.max(1, Math.round((set.bytes ?? 0) / 1048576))} MB`,
              date: set.checked ? fDateTime(set.checked) : '—',
            })}
          {set.state === 'failed' && (
            <>
              {t('settings.appearance.keepAllLogos.failed', { error: set.error ?? '' })}{' '}
              <button
                type="button"
                className="rd-btn secondary"
                onClick={() => void change(refreshLogoSet)}
              >
                {t('settings.appearance.keepAllLogos.retry')}
              </button>
            </>
          )}
        </span>
      )}
    </Field>
  )
}
