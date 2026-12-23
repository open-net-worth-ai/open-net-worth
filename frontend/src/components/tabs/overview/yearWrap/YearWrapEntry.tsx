// The Dashboard's invitation to the year wrap, and THE switch point of the `year_wrap` flag:
// off (or not loaded yet) renders nothing and asks the server nothing. In season it shows until
// the owner closes it, remembered on the server like every other one-time card; the command
// palette opens the story at any time (`setYearWrapOpen`).
import { useSyncExternalStore } from 'react'
import { useFlag } from '../../../../hooks/useFlag'
import { useT } from '../../../../i18n'
import {
  isYearWrapOpen,
  setYearWrapOpen,
  subscribeYearWrapOpen,
} from '../../../../state/yearWrapOpen'
import { X } from '../../../../ui/icons'
import { Button } from '../../../ui'
import { useSeenIntro } from '../../../intro/useSeenIntro'
import type { YearWrapStatus } from './types'
import { useYearWrapStatus, YEAR_WRAP_FLAG } from './useYearWrap'
import { YearRing } from './YearRing'
import { YearWrapStory } from './YearWrapStory'
import './yearWrap.css'

interface Props {
  onAskLucius?: (text: string) => void
}

export function YearWrapEntry(props: Props) {
  return useFlag(YEAR_WRAP_FLAG) ? <Loaded {...props} /> : null
}

function Loaded(props: Props) {
  const { data } = useYearWrapStatus()
  return data ? <Invitation status={data} {...props} /> : null
}

function Invitation({ status, onAskLucius }: Props & { status: YearWrapStatus }) {
  const t = useT()
  const { year } = status
  const { unseen, markSeen } = useSeenIntro(`year-wrap-${year}`)
  const open = useSyncExternalStore(subscribeYearWrapOpen, isYearWrapOpen)

  return (
    <>
      {status.in_season && unseen && (
        <section className="yw-invite" aria-label={t('wrap.title', { year })}>
          <YearRing year={year} months={null} decorative className="yw-ring--invite" />
          <div className="yw-invite-text">
            <strong>{t('wrap.invite.title', { year })}</strong>
            <span>{status.final ? t('wrap.invite.final') : t('wrap.invite.soFar')}</span>
          </div>
          <Button variant="primary" onClick={() => setYearWrapOpen(true)}>
            {t('wrap.invite.open')}
          </Button>
          <button
            type="button"
            className="yw-icon"
            onClick={markSeen}
            aria-label={t('wrap.invite.dismiss')}
          >
            <X size={18} />
          </button>
        </section>
      )}
      {open && (
        <YearWrapStory
          year={year}
          onClose={() => setYearWrapOpen(false)}
          onAskLucius={onAskLucius}
        />
      )}
    </>
  )
}
