// The story: one card at a time, full screen on a phone and a phone-shaped frame on a desktop.
// It never advances by itself — these are the owner's own numbers, read at their own pace.
// Next / Back buttons, the arrow keys, or a tap on either side of the card.
import * as Dialog from '@radix-ui/react-dialog'
import { useState, type KeyboardEvent, type MouseEvent } from 'react'
import { useT } from '../../../../i18n'
import { ChevronLeft, X } from '../../../../ui/icons'
import { Button } from '../../../ui'
import { sendNextPrefill } from '../../../../state/luciusSendIntent'
import { ShareCard } from './ShareCard'
import type { YearWrap } from './types'
import { useYearWrap } from './useYearWrap'
import {
  FactsCard,
  InvestmentsCard,
  MonthsCard,
  NetWorthCard,
  NextCard,
  OpenCard,
  SpendingCard,
  WhyCard,
} from './WrapCards'
import { wrapCards, type WrapCardId } from './wrapStory'

interface Props {
  year: number
  onClose: () => void
  onAskLucius?: (text: string) => void
}

export function YearWrapStory({ year, onClose, onAskLucius }: Props) {
  const t = useT()
  const { data, error } = useYearWrap(year)
  const [index, setIndex] = useState(0)
  const cards = data ? wrapCards(data) : []
  const at = Math.min(index, Math.max(0, cards.length - 1))
  const last = at === cards.length - 1
  const go = (step: number) => setIndex(Math.max(0, Math.min(cards.length - 1, at + step)))

  const onKeyDown = (e: KeyboardEvent) => {
    if ((e.target as Element).closest('input')) return
    if (e.key === 'ArrowRight') go(1)
    else if (e.key === 'ArrowLeft') go(-1)
  }
  const onTap = (e: MouseEvent<HTMLDivElement>) => {
    if ((e.target as Element).closest('button, a, input, label')) return
    const box = e.currentTarget.getBoundingClientRect()
    go(e.clientX - box.left < box.width / 3 ? -1 : 1)
  }
  const ask = onAskLucius
    ? () => {
        onClose()
        sendNextPrefill()
        onAskLucius(t('wrap.next.askMessage', { year }))
      }
    : undefined

  return (
    <Dialog.Root open onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="yw-overlay" />
        <Dialog.Content
          className="yw-stage"
          aria-describedby={undefined}
          onKeyDown={onKeyDown}
          data-testid="year-wrap"
        >
          <Dialog.Title className="yw-sr">{t('wrap.title', { year })}</Dialog.Title>
          <div className="yw-top">
            <div className="yw-progress" aria-hidden="true">
              {cards.map((c, i) => (
                <span key={c} className={i <= at ? 'yw-tick yw-tick--done' : 'yw-tick'} />
              ))}
            </div>
            <button
              type="button"
              className="yw-icon"
              onClick={onClose}
              aria-label={t('wrap.close')}
            >
              <X size={20} />
            </button>
          </div>
          <div className="yw-body" onClick={onTap} aria-live="polite">
            {data ? (
              <CardView key={cards[at]} id={cards[at] ?? 'open'} w={data} onAskLucius={ask} />
            ) : (
              <p className="yw-lead">{error ? t('wrap.failed') : t('wrap.loading')}</p>
            )}
          </div>
          {data && (
            <div className="yw-nav">
              <button
                type="button"
                className="yw-icon"
                onClick={() => go(-1)}
                disabled={at === 0}
                aria-label={t('wrap.back')}
              >
                <ChevronLeft size={20} />
              </button>
              <span className="yw-count">
                {t('wrap.position', { at: at + 1, of: cards.length })}
              </span>
              <Button
                variant="primary"
                className="yw-next-btn"
                onClick={() => (last ? onClose() : go(1))}
              >
                {last ? t('wrap.done') : t('wrap.nextCard')}
              </Button>
            </div>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

function CardView({
  id,
  w,
  onAskLucius,
}: {
  id: WrapCardId
  w: YearWrap
  onAskLucius?: () => void
}) {
  switch (id) {
    case 'open':
      return <OpenCard w={w} />
    case 'netWorth':
      return <NetWorthCard w={w} />
    case 'why':
      return <WhyCard w={w} />
    case 'months':
      return <MonthsCard w={w} />
    case 'spending':
      return <SpendingCard w={w} />
    case 'investments':
      return <InvestmentsCard w={w} />
    case 'facts':
      return <FactsCard w={w} />
    case 'next':
      return <NextCard w={w} onAskLucius={onAskLucius} />
    case 'share':
      return <ShareCard w={w} />
  }
}
