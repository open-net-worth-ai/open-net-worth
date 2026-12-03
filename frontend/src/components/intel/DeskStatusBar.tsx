import type { ReactNode } from 'react'
import { Archive, Check } from '../../ui/icons'
import { fDateTime, timeAgo } from '../../utils/format'
import { QUEUE_META, QUEUE_ORDER, type QueueStatus } from './signalQueue'
import type { StoryArc } from './storyMeta'
import { useT } from '../../i18n'

/** "Mark all read" + the Archive toggle for one tab's stories — the ticker desks' status bar and
 *  the Topics & macro feed bar share it. */
export function FeedTools({
  unread,
  archiveCount,
  showArchive,
  onToggleArchive,
  onMarkAllRead,
  backLabel,
  children,
}: {
  unread: StoryArc[]
  archiveCount: number
  showArchive: boolean
  onToggleArchive: () => void
  onMarkAllRead: (ids: string[]) => void
  backLabel?: string
  /** Shown before the two tools (a sort menu, the last-scan note). */
  children?: ReactNode
}) {
  const t = useT()
  return (
    <div className="intel-feed-tools">
      {children}
      {!showArchive && unread.length > 0 && (
        <button
          type="button"
          className="intel-feed-tool"
          onClick={() => onMarkAllRead(unread.map((s) => s.id))}
          title={t('intel.feed.markAllReadTitle')}
        >
          <Check size={13} />
          {t('intel.feed.markAllRead')}
          <span className="intel-feed-tool-count intel-feed-tool-count--accent">
            {unread.length}
          </span>
        </button>
      )}
      <button
        type="button"
        className={`intel-feed-tool intel-feed-tool--archive${showArchive ? ' intel-feed-tool--active' : ''}`}
        onClick={onToggleArchive}
        disabled={!archiveCount && !showArchive}
        title={t('intel.feed.archiveTitle')}
      >
        <Archive size={13} />
        {showArchive ? (backLabel ?? t('intel.feed.back')) : t('intel.feed.viewArchived')}
        <span className="intel-feed-tool-count">{archiveCount}</span>
      </button>
    </div>
  )
}

function ScanNote({ at }: { at: string | null }) {
  const t = useT()
  return (
    <span
      className="intel-desk-scan"
      title={at ? t('intel.desk.lastScan', { when: fDateTime(at) }) : t('intel.desk.noScanYet')}
    >
      {at ? t('intel.desk.newsScanned', { ago: timeAgo(at) }) : t('intel.desk.notScanned')}
    </span>
  )
}

/** A ticker desk's status bar: a jump to the first story of each status, then the tools. */
export function DeskStatusBar({
  counts,
  unread,
  archiveCount,
  showArchive,
  onToggleArchive,
  onMarkAllRead,
  onFocusStory,
  newsScannedAt,
  toolbar,
}: {
  counts: Record<QueueStatus, StoryArc[]>
  unread: StoryArc[]
  archiveCount: number
  showArchive: boolean
  onToggleArchive: () => void
  onMarkAllRead: (ids: string[]) => void
  onFocusStory: (id: string) => void
  newsScannedAt?: string | null
  toolbar?: ReactNode
}) {
  const t = useT()
  return (
    <div className="intel-desk-bar">
      <div className="intel-desk-status">
        {QUEUE_ORDER.map((k) =>
          counts[k].length ? (
            <button
              key={k}
              type="button"
              className="intel-desk-status-btn"
              onClick={() => onFocusStory(counts[k][0]!.id)}
              title={t('intel.desk.jumpTo', { status: t(QUEUE_META[k].labelKey) })}
            >
              <span
                className="intel-desk-line-dot"
                style={{ background: QUEUE_META[k].color }}
                aria-hidden
              />
              {t(QUEUE_META[k].countKey, { count: counts[k].length })}
            </button>
          ) : null,
        )}
        {counts.action_needed.length === 0 && (
          <span className="intel-desk-calm">
            <Check size={12} aria-hidden /> {t('intel.desk.nothingToDecide')}
          </span>
        )}
      </div>
      <FeedTools
        unread={unread}
        archiveCount={archiveCount}
        showArchive={showArchive}
        onToggleArchive={onToggleArchive}
        onMarkAllRead={onMarkAllRead}
      >
        {toolbar}
        {newsScannedAt !== undefined && <ScanNote at={newsScannedAt} />}
      </FeedTools>
    </div>
  )
}
