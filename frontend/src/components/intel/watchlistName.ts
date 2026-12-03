import type { TFunction } from '../../i18n'

/** A watchlist's name as shown. The auto-synced holdings list is named by the server in
 *  English ("My holdings"), so it reads as the Holdings tab's own label; every other list shows
 *  the name its owner gave it. */
export function watchlistName(t: TFunction, w: { name: string; is_auto_sync?: boolean }): string {
  return w.is_auto_sync ? t('intel.tabs.holdings') : w.name
}
