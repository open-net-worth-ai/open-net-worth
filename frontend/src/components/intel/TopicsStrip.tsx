import { useState } from 'react'
import { Button, InfoPopover, TextField } from '../ui'
import { LuciusMark } from '../../ui/icons'
import { IntelCardHead } from './IntelCardHead'
import type { WatchlistItem } from './WatchlistsSection'
import { useT } from '../../i18n'

// The Topics & macro tab's lead card: the topics you follow (tap to edit one), a way to follow
// another, and — on a cold start — a few starter topics.

// i18n keys: a starter topic is followed in the reader's language.
const STARTER_TOPICS = [
  'intel.topics.starter.globalMarkets',
  'intel.topics.starter.centralBanks',
  'intel.topics.starter.aiTech',
  'intel.topics.starter.geopolitics',
]

interface Props {
  topics: WatchlistItem[]
  onEditTopic: (item: WatchlistItem) => void
  onAddTopic: (topic: string) => void
}

export function TopicsStrip({ topics, onEditTopic, onAddTopic }: Props) {
  const tr = useT()
  return (
    <section className="intel-brief-card">
      <IntelCardHead
        icon={<LuciusMark size={13} />}
        title={tr('intel.topics.title')}
        info={<InfoPopover text={tr('intel.topics.about')} width={300} />}
      />
      <div className="intel-topics-strip-body">
        {topics.length > 0 ? (
          <div className="intel-topics-chips">
            {topics.map((t) => (
              <button
                key={t.id}
                type="button"
                className={`intel-topic-chip${t.monitor_news === false ? ' intel-topic-chip--muted' : ''}`}
                onClick={() => onEditTopic(t)}
                title={
                  t.monitor_news === false
                    ? tr('intel.topics.mutedTapToEdit')
                    : tr('intel.topics.tapToEdit')
                }
              >
                {t.label || t.value}
                {t.monitor_news === false && (
                  <span className="intel-topic-chip-count">{tr('intel.monitors.mutedLower')}</span>
                )}
              </button>
            ))}
          </div>
        ) : (
          <>
            <p className="intel-topics-note">{tr('intel.topics.coldNote')}</p>
            <div className="intel-topics-chips">
              {STARTER_TOPICS.map((k) => (
                <button
                  key={k}
                  type="button"
                  className="intel-topic-chip"
                  onClick={() => onAddTopic(tr(k))}
                >
                  + {tr(k)}
                </button>
              ))}
            </div>
          </>
        )}
        <FollowTopicRow onAdd={onAddTopic} />
      </div>
    </section>
  )
}

function FollowTopicRow({ onAdd }: { onAdd: (t: string) => void }) {
  const tr = useT()
  const [val, setVal] = useState('')
  function submit() {
    const t = val.trim()
    if (!t) return
    onAdd(t)
    setVal('')
  }
  return (
    <div className="intel-follow-topic-row">
      <TextField
        value={val}
        onChange={(e) => setVal(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && submit()}
        placeholder={tr('intel.topics.followPlaceholder')}
        aria-label={tr('intel.topics.followLabel')}
      />
      <Button variant="primary" onClick={submit} disabled={!val.trim()}>
        {tr('intel.topics.addViaLucius')} <LuciusMark size="1em" aria-hidden="true" />
      </Button>
    </div>
  )
}
