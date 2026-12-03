import type { TickerStories } from '../../hooks/useIntelStoryIndex'
import { useT } from '../../i18n'

// A small "N stories" marker on an Investments holding that has live Intel stories. It lives
// inside a clickable row, so it stops the click from also opening the asset page.
export function IntelStoryDot({
  stories,
  onOpen,
}: {
  stories: TickerStories | undefined
  onOpen: (storyId: string) => void
}) {
  const t = useT()
  if (!stories) return null
  const label = stories.unread
    ? t('shared.intelDot.labelUnread', { count: stories.count, unread: stories.unread })
    : t('shared.intelDot.label', { count: stories.count })
  return (
    <button
      type="button"
      className={`intel-story-dot${stories.unread ? ' intel-story-dot--unread' : ''}`}
      title={label}
      aria-label={label}
      onClick={(e) => {
        e.stopPropagation()
        onOpen(stories.newestId)
      }}
    >
      {stories.count}
    </button>
  )
}
