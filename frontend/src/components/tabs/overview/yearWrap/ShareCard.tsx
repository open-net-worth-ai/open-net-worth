// The last card: the picture, what goes on it, and the ways out of the app. The picture is
// made in the browser; nothing is sent anywhere until the owner hands it to an app themselves.
import { useRef, useState, useSyncExternalStore } from 'react'
import { toPng } from 'html-to-image'
import { useT } from '../../../../i18n'
import { amountsHidden, subscribeAmountsHidden } from '../../../../utils/amountMask'
import { copyImage, downloadImage, toBlob } from '../../../chat/visual/visualExport'
import { Switch } from '../../../ui'
import { SharePicture } from './SharePicture'
import type { ShareChoices } from './wrapStory'
import type { YearWrap } from './types'

const SCALE = 3

function canShareFiles(): boolean {
  if (typeof navigator === 'undefined' || !navigator.canShare) return false
  return navigator.canShare({ files: [new File([], 'wrap.png', { type: 'image/png' })] })
}

export function ShareCard({ w }: { w: YearWrap }) {
  const t = useT()
  const frame = useRef<HTMLDivElement>(null)
  const [choices, setChoices] = useState<ShareChoices>({ amounts: false, names: false })
  const [status, setStatus] = useState<'copied' | 'saved' | 'failed' | null>(null)
  const hidden = useSyncExternalStore(subscribeAmountsHidden, amountsHidden)
  const name = `net-worth-${w.year}`

  const picture = () => {
    const node = frame.current?.firstElementChild as HTMLElement | null
    if (!node) return Promise.reject(new Error('the picture is not drawn yet'))
    return toPng(node, { pixelRatio: SCALE, cacheBust: true })
  }
  const run = (work: () => Promise<void>, done: 'copied' | 'saved' | null) => {
    setStatus(null)
    work().then(
      () => setStatus(done),
      (e: unknown) => {
        // Closing the phone's share sheet is a choice, not a failure.
        if (!(e instanceof DOMException && e.name === 'AbortError')) setStatus('failed')
      },
    )
  }
  const save = async () => downloadImage(await picture(), name, 'png')
  const share = async () => {
    const file = new File([toBlob(await picture())], `${name}.png`, { type: 'image/png' })
    await navigator.share({ files: [file] })
  }
  const toggle = (key: keyof ShareChoices) => () => {
    setStatus(null)
    setChoices((c) => ({ ...c, [key]: !c[key] }))
  }

  if (hidden) {
    return (
      <div className="yw-card">
        <h2 className="yw-title">{t('wrap.share.title')}</h2>
        <p className="yw-lead">{t('wrap.share.hidden')}</p>
      </div>
    )
  }
  return (
    <div className="yw-card yw-card--share">
      <h2 className="yw-title yw-sr">{t('wrap.share.title')}</h2>
      <div className="yw-share-window">
        <div className="yw-share-scale" ref={frame}>
          <SharePicture w={w} choices={choices} />
        </div>
      </div>
      <div className="yw-choices">
        <Choice label={t('wrap.share.amounts')} on={choices.amounts} flip={toggle('amounts')} />
        {w.facts.some((f) => f.private) && (
          <Choice label={t('wrap.share.names')} on={choices.names} flip={toggle('names')} />
        )}
      </div>
      <div className="yw-share-acts">
        {canShareFiles() && (
          <button type="button" className="yw-btn" onClick={() => run(share, null)}>
            {t('wrap.share.share')}
          </button>
        )}
        <button type="button" className="yw-btn" onClick={() => run(save, 'saved')}>
          {t('wrap.share.save')}
        </button>
        <button
          type="button"
          className="yw-btn yw-btn--quiet"
          onClick={() => run(() => copyImage(picture), 'copied')}
        >
          {t('wrap.share.copy')}
        </button>
      </div>
      <p className="yw-note" role="status">
        {status ? t(`wrap.share.${status}`) : t('wrap.share.private')}
      </p>
    </div>
  )
}

function Choice({ label, on, flip }: { label: string; on: boolean; flip: () => void }) {
  return (
    <div className="yw-choice">
      <span>{label}</span>
      <Switch dense aria-label={label} checked={on} onChange={flip} />
    </div>
  )
}
