// Settings → Developer → Experimental. GENERATED from GET /api/feature-flags: one row per
// declared flag, never hand-written UI per flag (docs/FEATURE_FLAGS.md). A flag that is off
// runs exactly the old code, so switching one back off is always safe.
import { authFetch } from '../../../api/client'
import { useFeatureFlags } from '../../../hooks/useFlag'
import type { FeatureFlag } from '../../../hooks/useFlag'
import { Badge, Btn, Empty, Panel, Toggle, row, useSectionBusy } from './ds'
import type { SectionProps } from './ds'
import { useT, type TFunction } from '../../../i18n'

const onOff = (t: TFunction, v: boolean) =>
  v ? t('settings.experimental.on') : t('settings.experimental.off')

function stateNote(t: TFunction, flag: FeatureFlag, locked: boolean): string {
  const def = onOff(t, flag.default)
  if (locked) return t('settings.experimental.note.locked', { state: def })
  if (flag.source === 'env')
    return t('settings.experimental.note.env', {
      state: onOff(t, flag.enabled),
      envVar: flag.env_var,
    })
  if (flag.source === 'test') return t('settings.experimental.note.test')
  if (flag.stored !== null) return t('settings.experimental.note.changed', { state: def })
  return t('settings.experimental.note.default', { state: def })
}

export function ExperimentalPanel({ toast }: SectionProps) {
  const t = useT()
  const { data, error, initialLoading, refresh } = useFeatureFlags()
  useSectionBusy(initialLoading && !data)
  const locked = data?.locked ?? false
  const flags = data?.flags ?? []

  async function save(flag: FeatureFlag, enabled: boolean | null) {
    try {
      const r = await authFetch(`/api/feature-flags/${encodeURIComponent(flag.name)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled }),
      })
      if (!r.ok) {
        toast(t('settings.experimental.saveFailed', { status: r.status }))
        return
      }
      void refresh()
      toast(
        enabled === null
          ? t('settings.experimental.reset', { title: flag.title })
          : t('settings.experimental.turned', { title: flag.title, state: onOff(t, enabled) }),
      )
    } catch {
      toast(t('settings.experimental.unreachable'))
    }
  }

  return (
    <Panel title={t('settings.experimental.title')} sub={t('settings.experimental.sub')}>
      {error && !data ? (
        <Empty
          title={t('settings.experimental.loadFailed')}
          body={t('settings.experimental.noAnswer')}
          action={
            <Btn size="xs" onClick={() => void refresh()}>
              {t('settings.experimental.retry')}
            </Btn>
          }
        />
      ) : initialLoading && !data ? (
        <span className="rd-help">{t('settings.experimental.loading')}</span>
      ) : flags.length === 0 ? (
        <Empty
          title={t('settings.experimental.emptyTitle')}
          body={t('settings.experimental.emptyBody')}
        />
      ) : (
        flags.map((flag) => (
          <div key={flag.name} data-flag={flag.name}>
            {row(
              <>
                {flag.title}{' '}
                {flag.kind === 'kill_switch' ? (
                  <Badge tone="warn">{t('settings.experimental.killSwitch')}</Badge>
                ) : null}{' '}
                {flag.stored !== null && !locked ? (
                  <Badge tone="accent">{t('settings.experimental.changed')}</Badge>
                ) : null}
              </>,
              <>
                {flag.description}
                <br />
                {stateNote(t, flag, locked)}
              </>,
              <>
                {flag.stored !== null && !locked ? (
                  <Btn size="xs" variant="ghost" onClick={() => void save(flag, null)}>
                    {t('settings.experimental.resetBtn')}
                  </Btn>
                ) : null}
                <Toggle
                  on={flag.enabled}
                  disabled={locked || flag.source === 'env' || flag.source === 'test'}
                  onChange={(v) => void save(flag, v)}
                  label={flag.title}
                />
              </>,
            )}
          </div>
        ))
      )}
    </Panel>
  )
}
