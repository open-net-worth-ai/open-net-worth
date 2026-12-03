// Settings → AI Models → Turn time limit. A slow model provider can take minutes per call, so
// how long a chat reply or an Automation run may take is the owner's call, up to no limit.
import {
  TURN_TIME_LIMIT_KEY,
  getTurnTimeLimit,
  setTurnTimeLimit,
} from '../../../../api/turnTimeLimit'
import type { TurnTimeLimit } from '../../../../api/turnTimeLimit'
import { useT, type TFunction } from '../../../../i18n'
import { setCachedQueryData, useCachedFetchState } from '../../../../state/queryCache'
import { Field, Panel, Select } from '../ds'
import type { SectionProps } from '../ds'

/** api/turnTimeLimit's turnTimeLimitLabel, in the interface language. */
function limitLabel(t: TFunction, seconds: number, defaultSeconds?: number): string {
  if (seconds <= 0) return t('settings.turnLimit.noLimit')
  const minutes = Math.round(seconds / 60)
  const text =
    minutes >= 60 && minutes % 60 === 0
      ? t('settings.turnLimit.hours', { count: minutes / 60 })
      : t('settings.turnLimit.minutes', { count: minutes })
  return seconds === defaultSeconds ? t('settings.turnLimit.withDefault', { label: text }) : text
}

export function TurnTimeLimitPanel({ toast }: Pick<SectionProps, 'toast'>) {
  const t = useT()
  const { data: loaded, error } = useCachedFetchState<TurnTimeLimit>(
    TURN_TIME_LIMIT_KEY,
    getTurnTimeLimit,
    {
      staleTime: 0,
    },
  )

  // Anything without the choices list (an older server, a stub) counts as not loaded.
  const data = Array.isArray(loaded?.choices) ? loaded : undefined

  // Optimistic: the pick shows at once; only a failed save puts the old value back.
  const save = async (seconds: number) => {
    if (!data) return
    const before = data
    setCachedQueryData<TurnTimeLimit>(TURN_TIME_LIMIT_KEY, { ...before, seconds })
    try {
      await setTurnTimeLimit(seconds)
      toast(t('settings.turnLimit.saved', { label: limitLabel(t, seconds) }))
    } catch {
      setCachedQueryData<TurnTimeLimit>(TURN_TIME_LIMIT_KEY, before)
      toast(t('settings.turnLimit.saveFailed', { label: limitLabel(t, before.seconds) }))
    }
  }

  return (
    <Panel title={t('settings.turnLimit.title')} sub={t('settings.turnLimit.sub')}>
      <div className="rd-formgrid">
        <Field
          label={t('settings.turnLimit.stopAfter')}
          help={t('settings.turnLimit.stopAfter.help')}
        >
          {data ? (
            <Select
              value={String(data.seconds)}
              onChange={(e) => void save(Number(e.target.value))}
            >
              {data.choices.map((s) => (
                <option key={s} value={String(s)}>
                  {limitLabel(t, s, data.default_seconds)}
                </option>
              ))}
            </Select>
          ) : (
            <span className="rd-help">
              {error ? t('settings.turnLimit.loadFailed') : t('settings.turnLimit.loading')}
            </span>
          )}
        </Field>
      </div>
    </Panel>
  )
}
