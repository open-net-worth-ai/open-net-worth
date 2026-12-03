import { useState } from 'react'
import {
  Modal,
  Button,
  Switch,
  TextField,
  TextArea,
  FormField,
  TagInput,
  CollapsibleSection,
} from '../ui'
import { authFetch } from '../../api/client'
import { LuciusDraftLink } from './LuciusAssist'
import { luciusDraftTopicInstruction } from '../../utils/luciusEngine'
import { advancedSourcesBadge, CustomFeedsField } from './NewsSourcesFields'
import { errorDetail, watchlistFieldError } from './WatchlistsSection'
import type { WatchlistItem } from './WatchlistsSection'
import { useT } from '../../i18n'

interface Props {
  item: WatchlistItem
  onClose: () => void
  onSaved: () => void
  onDelete: () => void
}

const MAX_LINKED_TICKERS = 10

export function TopicDetailModal({ item, onClose, onSaved, onDelete }: Props) {
  const t = useT()
  const [label, setLabel] = useState(item.label || item.value)
  const [note, setNote] = useState(item.note || '')
  const [muted, setMuted] = useState(item.monitor_news === false)
  const [linkedTickers, setLinkedTickers] = useState<string[]>(item.linked_tickers || [])
  const [feeds, setFeeds] = useState<string[]>(item.custom_feed_urls || [])
  const [advOpen, setAdvOpen] = useState(false)
  const [linkedTickersError, setLinkedTickersError] = useState<string | null>(null)
  const [feedsError, setFeedsError] = useState<string | null>(null)
  const [invalidFeedUrl, setInvalidFeedUrl] = useState<string | null>(null)
  const [genericError, setGenericError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  async function save() {
    setSaving(true)
    setLinkedTickersError(null)
    setFeedsError(null)
    setInvalidFeedUrl(null)
    setGenericError(null)
    try {
      const res = await authFetch(`/api/watchlist/items/${item.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          label: label.trim() || item.label,
          note: note.trim(),
          monitor_news: !muted,
          linked_tickers: linkedTickers,
          custom_feed_urls: feeds.map((u) => u.trim()).filter(Boolean),
        }),
      })
      if (!res.ok) {
        if (res.status === 422) {
          const detail = await errorDetail(res, t('intel.topic.couldNotSave'))
          const { field, quoted } = watchlistFieldError(detail)
          if (field) {
            setAdvOpen(true)
            if (field === 'linked_tickers') setLinkedTickersError(detail)
            else {
              setFeedsError(detail)
              if (quoted) setInvalidFeedUrl(quoted)
            }
            return
          }
        }
        setGenericError(t('intel.topic.couldNotSave'))
        return
      }
      onSaved()
      onClose()
    } catch {
      setGenericError(t('intel.topic.couldNotSave'))
    } finally {
      setSaving(false)
    }
  }

  const badge = advancedSourcesBadge(linkedTickers.length, feeds.filter((u) => u.trim()).length)

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={
        <span className="intel-td-title">
          <span className="intel-wlc-topic-tag">{t('intel.monitors.topicTag')}</span>
          {item.added_by === 'ai' && (
            <span className="intel-wlc-row-badge intel-wlc-row-badge--ai">
              {t('intel.monitors.aiBadge')}
            </span>
          )}
        </span>
      }
      footer={
        <div className="intel-pa-footer">
          <Button variant="ghost" className="intel-pa-remove" onClick={onDelete}>
            {t('intel.topic.delete')}
          </Button>
          {genericError && <div className="intel-wlc-add-err">{genericError}</div>}
          <div className="intel-pa-footer-right">
            <Button variant="ghost" onClick={onClose}>
              {t('intel.topic.cancel')}
            </Button>
            <Button variant="primary" onClick={() => void save()} loading={saving}>
              {t('intel.topic.save')}
            </Button>
          </div>
        </div>
      }
    >
      <p className="intel-pa-intro">{t('intel.topic.intro')}</p>

      <div className="intel-pa-mute">
        <div className="intel-pa-mute-body">
          <div className={`intel-pa-mute-title${muted ? ' intel-pa-mute-title--muted' : ''}`}>
            {muted ? t('intel.topic.muted') : t('intel.topic.scanningOn')}
          </div>
          <div className="intel-pa-mute-sub">
            {muted ? t('intel.topic.pausedSub') : t('intel.topic.muteSub')}
          </div>
        </div>
        <Switch
          checked={muted}
          onChange={(e) => setMuted(e.target.checked)}
          label={t('intel.topic.muteLabel')}
        />
      </div>

      <div className="intel-td-field">
        <div className="intel-pa-instr-label">{t('intel.topic.name')}</div>
        <TextField
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder={t('intel.topic.name')}
        />
      </div>

      <div className="intel-td-field">
        <div className="intel-pa-instr-head">
          <span className="intel-pa-instr-label">{t('intel.topic.instructions')}</span>
          <LuciusDraftLink
            label={note.trim() ? t('intel.topic.rewrite') : t('intel.topic.draftFromName')}
            onDraft={() => setNote(luciusDraftTopicInstruction(label))}
          />
        </div>
        <TextArea
          rows={5}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder={t('intel.topic.instructionsPlaceholder')}
        />
      </div>

      <div className="intel-td-field">
        <CollapsibleSection
          title={t('intel.topic.advanced')}
          defaultOpen={false}
          open={advOpen}
          onOpenChange={setAdvOpen}
          actions={badge ? <span className="intel-td-adv-count">{badge}</span> : undefined}
        >
          <FormField
            label={t('intel.topic.linkedTickers')}
            htmlFor="topic-linked-tickers"
            error={linkedTickersError}
            help={
              linkedTickersError
                ? undefined
                : linkedTickers.length >= MAX_LINKED_TICKERS
                  ? t('intel.topic.maxTickers')
                  : t('intel.topic.linkedHelp')
            }
          >
            <TagInput
              id="topic-linked-tickers"
              value={linkedTickers}
              onChange={setLinkedTickers}
              max={MAX_LINKED_TICKERS}
              placeholder={t('intel.topic.tickerPlaceholder')}
            />
          </FormField>

          <CustomFeedsField
            urls={feeds}
            onChange={setFeeds}
            error={feedsError}
            invalidUrl={invalidFeedUrl}
          />
        </CollapsibleSection>
      </div>
    </Modal>
  )
}
