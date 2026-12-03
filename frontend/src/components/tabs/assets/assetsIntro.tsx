// The Assets page's first-visit intro and its tour. Shown once per person, on the first visit.
import { useState } from 'react'
import type { ReactNode } from 'react'
import {
  Banknote,
  Car,
  ChartColumn,
  Coins,
  House,
  Palette,
  Plus,
  ShieldCheck,
  Watch,
} from 'lucide-react'
import { FeatureIntro } from '../../intro/FeatureIntro'
import type { IntroStep } from '../../intro/FeatureIntro'
import { OrbitHero } from '../../intro/OrbitHero'
import type { OrbitItem } from '../../intro/OrbitHero'
import { PageTour } from '../../intro/PageTour'
import type { TourStep } from '../../intro/PageTour'
import { useSeenIntro } from '../../intro/useSeenIntro'
import { sendNextPrefill } from '../../../state/luciusSendIntent'
import { useT, type TFunction } from '../../../i18n'

// Every kind of thing the page holds, orbiting your net worth; the dashed last icon is a
// category of your own. Labels ride along as tooltips and for screen readers.
function kinds(t: TFunction): OrbitItem[] {
  return [
    { label: t('assets.intro.kind.cash'), Icon: Banknote, color: 'var(--cat-cash)' },
    { label: t('assets.intro.kind.stocks'), Icon: ChartColumn, color: 'var(--cat-invest)' },
    { label: t('assets.intro.kind.home'), Icon: House, color: 'var(--cat-property)' },
    { label: t('assets.intro.kind.car'), Icon: Car, color: 'var(--cat-vehicle)' },
    { label: t('assets.intro.kind.watch'), Icon: Watch, color: 'var(--cat-watch)' },
    { label: t('assets.intro.kind.art'), Icon: Palette, color: 'var(--cat-art)' },
    { label: t('assets.intro.kind.gold'), Icon: Coins, color: 'var(--cat-metal)' },
    { label: t('assets.intro.kind.insurance'), Icon: ShieldCheck, color: 'var(--cat-policy)' },
    { label: t('assets.intro.kind.own'), Icon: Plus },
  ]
}

function introStep(t: TFunction): IntroStep {
  return {
    title: t('assets.intro.title'),
    hero: (
      <OrbitHero
        title={[t('assets.intro.titleLine1'), t('assets.intro.titleLine2')]}
        items={kinds(t)}
      />
    ),
    heroCarriesTitle: true,
    points: [
      { title: t('assets.intro.point1Title'), body: t('assets.intro.point1Body') },
      { title: t('assets.intro.point2Title'), body: t('assets.intro.point2Body') },
    ],
  }
}

export function assetsTour(t: TFunction): TourStep[] {
  return [
    {
      target: 'assets-accounts',
      title: t('assets.tour.accountsTitle'),
      body: t('assets.tour.accountsBody'),
    },
    {
      target: 'assets-things',
      title: t('assets.tour.thingsTitle'),
      body: t('assets.tour.thingsBody'),
    },
    {
      target: 'assets-add',
      title: t('assets.tour.addTitle'),
      body: t('assets.tour.addBody'),
    },
  ]
}

// A prompt Lucius parses — it stays English like every message the app writes for him.
export const LUCIUS_SETUP =
  'Help me set up my Assets page: my bank, investment and retirement accounts, my cards, and ' +
  'the things I own like a home, a car or a watch. If it is easier, I can send you ' +
  'screenshots, statements or photos instead of typing. Ask me one thing at a time.'

export function useAssetsIntro(
  /** Null until the page knows; 'filled' once the book holds anything (Lucius may have
   *  brought it in during onboarding), when the intro explains instead of setting up. */
  mode: 'empty' | 'filled' | null,
  onAskLucius: (text: string) => void,
): { element: ReactNode } {
  const t = useT()
  const { unseen, markSeen } = useSeenIntro('assets')
  // Opens on its own once, on the first visit.
  const [dismissed, setDismissed] = useState(false)
  const [touring, setTouring] = useState(false)
  // The mode it opened in holds while it is up, so its buttons never swap under the user.
  const [shownMode, setShownMode] = useState<'empty' | 'filled' | null>(null)
  if (mode && !shownMode && !dismissed && unseen) setShownMode(mode)
  const open = !dismissed && unseen && !!shownMode
  const filled = (shownMode ?? mode) === 'filled'

  const close = () => {
    setDismissed(true)
    markSeen()
  }

  const element = (
    <>
      <FeatureIntro
        open={open}
        steps={[introStep(t)]}
        lucius={{
          label: filled ? t('assets.intro.walkMe') : t('assets.intro.setUpWithLucius'),
          onClick: () => {
            close()
            sendNextPrefill()
            onAskLucius(
              filled
                ? 'Walk me through my Assets screen: what am I looking at, and what is worth ' +
                    'adding next? Keep it short.'
                : LUCIUS_SETUP,
            )
          },
        }}
        secondary={{
          label: filled ? t('assets.intro.gotIt') : t('assets.intro.setUpMyself'),
          onClick: () => {
            close()
            if (!filled) setTouring(true)
          },
        }}
        onClose={close}
      />
      {touring && <PageTour steps={assetsTour(t)} onClose={() => setTouring(false)} />}
    </>
  )
  return { element }
}
