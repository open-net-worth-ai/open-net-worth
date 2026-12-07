// LuciusHistorySidebar — the Lucius home tab's persistent, collapsible history rail.
//
// Reuses exactly what the floating dock's own ConversationMenu already computes
// (conversationGroups → selectVisibleRows/sortWithinSection → groupByAge) and its row UI
// (ConversationRow) — this list is always visible instead of toggled, but the data and the
// row chrome are identical to the dock's, so the two surfaces never drift apart.

import './lucius-home.css'
import { useState } from 'react'
import {
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  Workflow,
  MessageSquare,
  SquarePen,
  Download,
} from '../../../ui/icons'
import {
  ConversationRow,
  ConversationIcon,
  groupByAge,
  RECENT_CAPTURES,
  selectVisibleRows,
  shortWhen,
  sortWithinSection,
  type ConversationKind,
} from '../../chat/ConversationMenu'
import type { ConversationMeta } from '../../../hooks/useConversations'
import type { ConvRowStatus } from '../../../types/chat'
import { useT } from '../../../i18n'

const RECENT_RUNS = 5
const RECENT_CHATS = 25

export function LuciusHistorySidebar({
  groups,
  activeId,
  statusFor,
  onNewChat,
  onSelect,
  onRename,
  onDelete,
  onStop,
  onViewAll,
  onMarkAllRead,
  onCollapse,
}: {
  groups: { key: ConversationKind; items: ConversationMeta[]; total: number }[]
  activeId: string
  statusFor: (id: string) => ConvRowStatus
  onNewChat: () => void
  onSelect: (id: string) => void
  onRename: (id: string, title: string) => void
  onDelete: (id: string) => void
  onStop: (id: string) => void
  onViewAll: (kind: ConversationKind) => void
  onMarkAllRead: (ids: string[]) => void
  onCollapse: () => void
}) {
  const t = useT()
  const [editingId, setEditingId] = useState<string | null>(null)

  const runs = groups.find((g) => g.key === 'automation')?.items ?? []
  const captures = groups.find((g) => g.key === 'capture')?.items ?? []
  const chats = groups.find((g) => g.key === 'chat')?.items ?? []
  const visibleRuns = sortWithinSection(selectVisibleRows(runs, statusFor, RECENT_RUNS), statusFor)
  const visibleCaptures = selectVisibleRows(captures, statusFor, RECENT_CAPTURES)
  const visibleChats = selectVisibleRows(chats, statusFor, RECENT_CHATS)
  // Every unread row in the section — not just the ones the rail shows. A run you never
  // open is otherwise unread forever, and "View all runs" is the only other way to clear it.
  const unreadIds = (items: ConversationMeta[]) =>
    items.filter((c) => ['done', 'failed'].includes(statusFor(c.id))).map((c) => c.id)
  const unreadRuns = unreadIds(runs)
  const unreadCaptures = unreadIds(captures)
  const unreadChats = unreadIds(chats)
  const markAllRead = (ids: string[]) =>
    ids.length > 0 && (
      <button
        type="button"
        className="conv-menu-markread"
        onClick={() => onMarkAllRead(ids)}
        aria-label={t('lucius.history.markAllRead')}
        title={t('lucius.history.markUnreadAsRead', { count: ids.length })}
      >
        <CheckCheck size={14} />
      </button>
    )

  const row = (conv: ConversationMeta) => (
    <ConversationRow
      key={conv.id}
      conv={conv}
      active={conv.id === activeId}
      status={statusFor(conv.id)}
      when={shortWhen(conv)}
      editing={editingId === conv.id}
      onSelect={onSelect}
      onStartRename={setEditingId}
      onCommitRename={(title) => {
        setEditingId(null)
        onRename(conv.id, title)
      }}
      onCancelRename={() => setEditingId(null)}
      onDelete={onDelete}
      onStop={onStop}
      icon={<ConversationIcon conv={conv} />}
    />
  )

  return (
    <aside className="lucius-home-side">
      <div className="lucius-home-side-top">
        <button type="button" className="lucius-home-side-new" onClick={onNewChat}>
          <SquarePen size={14} />
          {t('lucius.history.new')}
        </button>
        <button
          type="button"
          className="lucius-home-side-collapse"
          onClick={onCollapse}
          aria-label={t('lucius.history.hide')}
          title={t('lucius.history.hide')}
        >
          <ChevronLeft size={14} />
        </button>
      </div>

      <div className="lucius-home-side-scroll">
        {runs.length > 0 && (
          <div className="conv-menu-sec">
            <div className="conv-menu-sec-h">
              <Workflow size={14} />
              <span>{t('lucius.history.automationRuns')}</span>
              {markAllRead(unreadRuns)}
              <button
                type="button"
                className="conv-menu-viewall"
                onClick={() => onViewAll('automation')}
                aria-label={t('lucius.history.viewAllRuns')}
                title={t('lucius.history.viewAllRuns')}
              >
                <ChevronRight size={14} />
              </button>
            </div>
            {visibleRuns.map(row)}
            <button
              type="button"
              className="conv-menu-more"
              onClick={() => onViewAll('automation')}
            >
              {t('lucius.history.viewAllRuns')}
            </button>
          </div>
        )}

        {captures.length > 0 && (
          <div className="conv-menu-sec">
            <div className="conv-menu-sec-h">
              <Download size={14} />
              <span>{t('lucius.history.captures')}</span>
              {markAllRead(unreadCaptures)}
              <button
                type="button"
                className="conv-menu-viewall"
                onClick={() => onViewAll('capture')}
                aria-label={t('lucius.history.viewAllCaptures')}
                title={t('lucius.history.viewAllCaptures')}
              >
                <ChevronRight size={14} />
              </button>
            </div>
            {visibleCaptures.map(row)}
            <button type="button" className="conv-menu-more" onClick={() => onViewAll('capture')}>
              {t('lucius.history.viewAllCaptures')}
            </button>
          </div>
        )}

        <div className="conv-menu-sec conv-menu-sec--fill">
          <div className="conv-menu-sec-h">
            <MessageSquare size={14} />
            <span>{t('lucius.history.chats')}</span>
            {markAllRead(unreadChats)}
            <button
              type="button"
              className="conv-menu-viewall"
              onClick={() => onViewAll('chat')}
              aria-label={t('lucius.history.viewAllConversations')}
              title={t('lucius.history.viewAllConversations')}
            >
              <ChevronRight size={14} />
            </button>
          </div>
          {chats.length === 0 ? (
            <div className="conv-menu-empty">{t('lucius.history.noChats')}</div>
          ) : (
            groupByAge(visibleChats).map((bucket) => (
              <div key={bucket.label} className="conv-menu-bucket">
                <div className="conv-menu-bucket-h">{bucket.label}</div>
                {sortWithinSection(bucket.items, statusFor).map(row)}
              </div>
            ))
          )}
          <button type="button" className="conv-menu-more" onClick={() => onViewAll('chat')}>
            {t('lucius.history.viewAllConversations')}
          </button>
        </div>
      </div>
    </aside>
  )
}
