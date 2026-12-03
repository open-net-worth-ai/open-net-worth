// The picture at the top of a setup nudge: two phones in a coloured scene, one per case — a lock
// screen of Lucius notifications for Telegram, an email turning into a booked row for Gmail, a
// sunrise briefing, a week of bars for reports, an inbox boiled down for the digest, and a faded,
// failing version of each channel when it breaks. SAMPLE content only — never the book.
import type { ReactNode } from 'react'
import {
  AlertTriangle,
  CalendarRange,
  Check,
  LuciusMark,
  Mail,
  Send,
  Sunrise,
} from '../../ui/icons'
import { Donut, Funnel, Progress, Sparkline } from './nudgeCharts'
import type { NudgeCase } from './setupNudges'
import { useT } from '../../i18n'

function Phone({ side, children }: { side: 'back' | 'front'; children: ReactNode }) {
  return (
    <div className={`setup-nudge-phone setup-nudge-phone--${side}`} aria-hidden="true">
      {children}
    </div>
  )
}

function Banner({
  icon,
  title,
  text,
  warn,
}: {
  icon: ReactNode
  title: string
  text: string
  warn?: boolean
}) {
  return (
    <div className={`setup-nudge-banner${warn ? ' setup-nudge-banner--warn' : ''}`}>
      <span className="setup-nudge-banner-ic">{icon}</span>
      <span className="setup-nudge-banner-body">
        <span className="setup-nudge-banner-t">{title}</span>
        <span className="setup-nudge-banner-x">{text}</span>
      </span>
    </div>
  )
}

function ListScreen({
  title,
  rows,
  icon,
  unread = 0,
}: {
  title: string
  rows: string[]
  icon?: ReactNode
  unread?: number
}) {
  return (
    <>
      <div className="setup-nudge-list-t">{title}</div>
      {rows.map((row, i) => (
        <div key={row} className="setup-nudge-list-row">
          <span className="setup-nudge-list-dot">{i === 0 && icon}</span>
          <span className="setup-nudge-list-l">{row}</span>
          {i < unread ? (
            <span className="setup-nudge-unread" />
          ) : (
            <span className="setup-nudge-list-bar" />
          )}
        </div>
      ))}
    </>
  )
}

function LockClock({ time, date }: { time: string; date: string }) {
  return (
    <div className="setup-nudge-clock">
      <span className="setup-nudge-clock-d">{date}</span>
      <span className="setup-nudge-clock-t">{time}</span>
    </div>
  )
}

const lucius = <LuciusMark size={10} />

function TelegramScene({ broken }: { broken?: boolean }) {
  const t = useT()
  return (
    <>
      <Phone side="back">
        <div className="setup-nudge-list-t">
          {/* i18n-ignore */}
          <span className="setup-nudge-list-dot">{lucius}</span> Lucius
        </div>
        <div className="setup-nudge-msg">{t('onboarding.nudgePreview.tg.spending')}</div>
        <div
          className={`setup-nudge-msg setup-nudge-msg--chart${broken ? ' setup-nudge-msg--failed' : ''}`}
        >
          <Sparkline points={[12, 18, 15, 26, 22, 30, 27]} height={30} />
        </div>
        <div className="setup-nudge-msg setup-nudge-msg--me">
          {broken ? t('onboarding.nudgePreview.tg.hello') : t('onboarding.nudgePreview.tg.thanks')}
        </div>
      </Phone>
      <Phone side="front">
        <LockClock time="9:41" date={t('onboarding.nudgePreview.tuesday')} />
        {broken ? (
          <Banner
            warn
            icon={<AlertTriangle size={10} />}
            title={t('onboarding.nudgePreview.tg.notDelivered')}
            text={t('onboarding.nudgePreview.tg.notDeliveredText')}
          />
        ) : (
          <>
            <Banner
              icon={<Send size={10} />}
              title="Lucius" // i18n-ignore
              text={t('onboarding.nudgePreview.tg.spent')}
            />
            <Banner
              icon={<Send size={10} />}
              title="Lucius" // i18n-ignore
              text={t('onboarding.nudgePreview.tg.rent')}
            />
          </>
        )}
      </Phone>
    </>
  )
}

function GmailScene({ broken }: { broken?: boolean }) {
  const t = useT()
  return (
    <>
      <Phone side="back">
        <ListScreen
          title={t('onboarding.nudgePreview.inbox')}
          rows={[
            t('onboarding.nudgePreview.yourBank'),
            t('onboarding.nudgePreview.cornerCafe'),
            t('onboarding.nudgePreview.cityPower'),
            t('onboarding.nudgePreview.gym'),
          ]}
          icon={<Mail size={8} />}
          unread={broken ? 4 : 2}
        />
      </Phone>
      <Phone side="front">
        {broken ? (
          <>
            <div className="setup-nudge-mailcard">
              <Mail size={10} /> {t('onboarding.nudgePreview.mail.newEmails')}
            </div>
            <Banner
              warn
              icon={<AlertTriangle size={10} />}
              title={t('onboarding.nudgePreview.mail.paused')}
              text={t('onboarding.nudgePreview.mail.pausedText')}
            />
          </>
        ) : (
          <>
            <div className="setup-nudge-mailcard">
              <Mail size={10} /> {t('onboarding.nudgePreview.mail.charged')}
            </div>
            <div className="setup-nudge-flow">{lucius}</div>
            <div className="setup-nudge-row">
              <span className="setup-nudge-row-l">{t('onboarding.nudgePreview.cornerCafe')}</span>
              <span className="setup-nudge-row-v">−$23.40</span>
              <span className="setup-nudge-chip">{t('onboarding.nudgePreview.dining')}</span>
              <span className="setup-nudge-ok">
                <Check size={9} />
              </span>
            </div>
            <Progress
              label={t('onboarding.nudgePreview.mail.diningMonth')}
              value={t('onboarding.nudgePreview.mail.diningValue')}
              pct={72}
            />
          </>
        )}
      </Phone>
    </>
  )
}

function BriefingScene() {
  const t = useT()
  return (
    <>
      <span className="setup-nudge-sun" aria-hidden="true" />
      <Phone side="back">
        <LockClock time="9:00" date={t('onboarding.nudgePreview.wednesday')} />
        <Banner
          icon={<Sunrise size={10} />}
          title={t('onboarding.nudgePreview.brief.title')}
          text={t('onboarding.nudgePreview.brief.ready')}
        />
      </Phone>
      <Phone side="front">
        <div className="setup-nudge-card-t">{t('onboarding.nudgePreview.brief.morning')}</div>
        <div className="setup-nudge-stat setup-nudge-stat--plain">
          <span>{t('onboarding.nudgePreview.brief.netWorth')}</span>
          <b className="setup-nudge-up">+0.4%</b>
        </div>
        <Sparkline points={[40, 42, 41, 45, 44, 48, 47, 52, 51, 55]} />
        <div className="setup-nudge-stat">
          <span>{t('onboarding.nudgePreview.brief.spentYesterday')}</span>
          <b>$48</b>
        </div>
        <div className="setup-nudge-stat">
          <span>{t('onboarding.nudgePreview.brief.rentDue')}</span>
          <b>{t('onboarding.nudgePreview.friday')}</b>
        </div>
      </Phone>
    </>
  )
}

const BARS = [38, 62, 44, 80, 52, 30, 58]

function ReportsScene() {
  const t = useT()
  return (
    <>
      <Phone side="back">
        <div className="setup-nudge-list-t">{t('onboarding.nudgePreview.rep.where')}</div>
        <Donut
          parts={[
            { label: t('onboarding.nudgePreview.rent'), pct: 46 },
            { label: t('onboarding.nudgePreview.groceries'), pct: 24 },
            { label: t('onboarding.nudgePreview.dining'), pct: 18 },
            { label: t('onboarding.nudgePreview.transport'), pct: 12 },
          ]}
        />
        <div className="setup-nudge-list-t">{t('onboarding.nudgePreview.rep.november')}</div>
        <div className="setup-nudge-cal">
          {Array.from({ length: 14 }, (_, i) => (
            <span key={i} className={i === 0 || i === 7 ? 'setup-nudge-cal-on' : undefined} />
          ))}
        </div>
      </Phone>
      <Phone side="front">
        <div className="setup-nudge-card-t">
          <CalendarRange size={10} /> {t('onboarding.nudgePreview.rep.lastWeek')}
        </div>
        <div className="setup-nudge-bars">
          {BARS.map((h, i) => (
            <span
              key={i}
              style={{ height: `${h}%` }}
              className={i === 3 ? 'setup-nudge-bar-hi' : undefined}
            />
          ))}
        </div>
        <div className="setup-nudge-stat">
          <span>{t('onboarding.nudgePreview.rep.spent')}</span>
          <b>$612</b>
        </div>
        <div className="setup-nudge-stat">
          <span>{t('onboarding.nudgePreview.rep.vsBudget')}</span>
          <b className="setup-nudge-up">{t('onboarding.nudgePreview.rep.under')}</b>
        </div>
      </Phone>
    </>
  )
}

function DigestScene() {
  const t = useT()
  return (
    <>
      <Phone side="back">
        <ListScreen
          title={t('onboarding.nudgePreview.dig.inbox')}
          rows={[
            t('onboarding.nudgePreview.yourBank'),
            t('onboarding.nudgePreview.dig.broker'),
            t('onboarding.nudgePreview.cityPower'),
            t('onboarding.nudgePreview.gym'),
            t('onboarding.nudgePreview.dig.card'),
          ]}
          icon={<Mail size={8} />}
          unread={5}
        />
      </Phone>
      <Phone side="front">
        <div className="setup-nudge-card-t">
          {lucius} {t('onboarding.nudgePreview.dig.title')}
        </div>
        <Funnel
          steps={[
            { label: t('onboarding.nudgePreview.dig.emails'), pct: 100 },
            { label: t('onboarding.nudgePreview.dig.money'), pct: 55 },
            { label: t('onboarding.nudgePreview.dig.needYou'), pct: 26 },
          ]}
        />
        <div className="setup-nudge-check">
          <Check size={9} /> {t('onboarding.nudgePreview.dig.receipts')}
        </div>
        <div className="setup-nudge-check setup-nudge-check--warn">
          <AlertTriangle size={9} /> {t('onboarding.nudgePreview.dig.gymFailed')}
        </div>
        <div className="setup-nudge-check">
          <Check size={9} /> {t('onboarding.nudgePreview.dig.billDue')}
        </div>
      </Phone>
    </>
  )
}

function Scene({ c }: { c: NudgeCase }) {
  switch (c) {
    case 'telegram':
      return <TelegramScene />
    case 'telegram-error':
      return <TelegramScene broken />
    case 'gmail':
      return <GmailScene />
    case 'email-error':
      return <GmailScene broken />
    case 'daily-briefing':
      return <BriefingScene />
    case 'reports':
      return <ReportsScene />
    case 'mail-digest':
      return <DigestScene />
  }
}

export function NudgePreview({ c, children }: { c: NudgeCase; children?: ReactNode }) {
  return (
    <div className={`setup-nudge-preview setup-nudge-preview--${c}`}>
      <div className="setup-nudge-scene">
        <Scene c={c} />
      </div>
      {children}
    </div>
  )
}
