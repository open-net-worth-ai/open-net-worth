import { authFetch } from '../../api/client'
import type { ConfirmSpec } from './ConfirmDialog'
import { resolveWatchlistItemDeleteScope, watchlistDeleteFailed } from './watchlistDelete'
import type { Watchlist, WatchlistItem } from './WatchlistsSection'
import { t } from '../../i18n'

// DELETE a watchlist item and read the response instead of assuming success — authFetch
// never throws on a non-2xx status, and a scoped removal can come back 200 `ok:false`
// (I7 Blocker 1 / SHOULD-FIX: both used to be silently swallowed by the caller).
async function performWatchlistDelete(url: string): Promise<{ ok: boolean; message: string }> {
  const res = await authFetch(url, { method: 'DELETE' })
  let json: { ok?: boolean; detail?: string } | null = null
  try {
    json = await res.json()
  } catch {
    /* no body / not JSON */
  }
  if (!watchlistDeleteFailed(res.ok, json)) return { ok: true, message: '' }
  const message =
    (json && typeof json.detail === 'string' && json.detail) ||
    t('intel.watchlists.remove.failedRetry')
  return { ok: false, message }
}

function removalBody(item: WatchlistItem, scopeName: string | null): string {
  const n = item.watchlist_ids.length
  if (scopeName)
    return t('intel.watchlists.remove.bodyScoped', {
      sym: item.value,
      list: scopeName,
      count: n - 1,
    })
  return n > 1
    ? t('intel.watchlists.remove.bodyAll', { sym: item.value, count: n })
    : t('intel.watchlists.remove.bodyOne', { sym: item.value })
}

/** The two confirm-then-DELETE flows: removing a ticker (from one list, or all of them) and
 *  unfollowing a topic. A failure replaces the dialog with the server's reason. */
export function useWatchlistRemoval({
  watchlists,
  activeListId,
  setConfirm,
  onRemoved,
}: {
  watchlists: Watchlist[]
  activeListId: string
  setConfirm: (spec: ConfirmSpec | null) => void
  onRemoved: () => void
}) {
  function confirmDelete(spec: Omit<ConfirmSpec, 'onConfirm'>, url: string, failTitle: string) {
    setConfirm({
      ...spec,
      onConfirm: async () => {
        const result = await performWatchlistDelete(url)
        if (!result.ok) {
          setConfirm({
            title: failTitle,
            body: result.message,
            confirmLabel: t('intel.watchlists.remove.ok'),
            onConfirm: () => setConfirm(null),
          })
          return
        }
        setConfirm(null)
        onRemoved()
      },
    })
  }

  function requestRemoveTicker(item: WatchlistItem, sourceListId?: string) {
    const scope = resolveWatchlistItemDeleteScope(item.watchlist_ids, sourceListId, activeListId)
    const scopeName = scope
      ? (watchlists.find((w) => w.id === scope)?.name ?? t('intel.watchlists.remove.thisList'))
      : null
    const url = scope
      ? `/api/watchlist/items/${item.id}?watchlist_id=${encodeURIComponent(scope)}`
      : `/api/watchlist/items/${item.id}`
    confirmDelete(
      {
        title: t('intel.watchlists.remove.title', { sym: item.value }),
        body: removalBody(item, scopeName),
        confirmLabel: t('intel.watchlists.remove.confirm'),
      },
      url,
      t('intel.watchlists.remove.failed'),
    )
  }

  // A topic is followed, in no list (ADR 2026-09-27): removing it just stops following it.
  function requestUnfollowTopic(item: WatchlistItem) {
    confirmDelete(
      {
        title: t('intel.watchlists.unfollow.title'),
        body: t('intel.watchlists.unfollow.body', { topic: item.label || item.value }),
        confirmLabel: t('intel.watchlists.unfollow.confirm'),
      },
      `/api/watchlist/items/${item.id}`,
      t('intel.watchlists.unfollow.failed'),
    )
  }

  return { requestRemoveTicker, requestUnfollowTopic }
}
