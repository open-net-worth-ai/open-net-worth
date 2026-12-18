// Settings › Intelligence → Alerts: where each KIND of Intel update reaches you (one grid,
// ADR 2026-09-30-notification-channels-per-kind-and-per-alert). The scheduled daily digest was
// removed — a Daily briefing Automation does that job.
import type { AlertChannel, NotifyKind, NotifyRoutes } from '../../../../intel/monitoringConfig'
import { NOTIFY_KINDS, notifyRoutes, visibleChannels } from '../../../../intel/monitoringConfig'
import { InfoPopover } from '../../../../ui/InfoPopover'
import { Panel } from '../../ds'
import type { PanelProps } from './fields'
import { useT, type MessageKey } from '../../../../../i18n'

const KIND_KEYS: Record<NotifyKind, { label: MessageKey; sub: MessageKey }> = {
  price_alerts: {
    label: 'settings.intel.alerts.kind.price',
    sub: 'settings.intel.alerts.kind.price.sub',
  },
  watch_alerts: {
    label: 'settings.intel.alerts.kind.watch',
    sub: 'settings.intel.alerts.kind.watch.sub',
  },
  news: { label: 'settings.intel.alerts.kind.news', sub: 'settings.intel.alerts.kind.news.sub' },
  lucius: {
    label: 'settings.intel.alerts.kind.lucius',
    sub: 'settings.intel.alerts.kind.lucius.sub',
  },
}

function RoutesGrid({
  kinds,
  routes,
  channels,
  onChange,
}: {
  kinds: NotifyKind[]
  routes: NotifyRoutes
  channels: AlertChannel[]
  onChange: (kind: NotifyKind, next: string[]) => void
}) {
  const t = useT()
  return (
    <div className="rd-nroutes-wrap">
      <table className="rd-nroutes">
        <thead>
          <tr>
            <th scope="col">
              <span className="sr-only">{t('settings.intel.alerts.kindHeader')}</span>
            </th>
            <th scope="col">{t('settings.intel.alerts.inApp')}</th>
            {channels.map((ch) => (
              <th scope="col" key={ch.id}>
                <span className="rd-nroutes-ch">
                  {ch.label}
                  {!ch.available && (
                    <InfoPopover
                      width={220}
                      text={
                        kinds.some((kind) => routes[kind].includes(ch.id))
                          ? t('settings.intel.alerts.channelOff', { channel: ch.label })
                          : t('settings.intel.alerts.channelNotSetUp', { channel: ch.label })
                      }
                    />
                  )}
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {kinds.map((kind) => (
            <tr key={kind}>
              <th scope="row">
                <span className="rd-nroutes-kind">{t(KIND_KEYS[kind].label)}</span>
                <span className="rd-nroutes-sub">{t(KIND_KEYS[kind].sub)}</span>
              </th>
              <td>
                <input
                  type="checkbox"
                  checked
                  disabled
                  aria-label={t('settings.intel.alerts.kindInApp', {
                    kind: t(KIND_KEYS[kind].label),
                  })}
                />
              </td>
              {channels.map((ch) => {
                const on = routes[kind].includes(ch.id)
                // Chosen, then its connector was turned off: skipped until it's back. Still
                // clickable so it can be cleared here.
                const stale = on && !ch.available
                return (
                  <td key={ch.id} className={stale ? 'rd-nroutes-stale' : undefined}>
                    <input
                      type="checkbox"
                      checked={on}
                      disabled={!ch.available && !on}
                      title={
                        stale
                          ? t('settings.intel.alerts.channelSkipped', { channel: ch.label })
                          : undefined
                      }
                      aria-label={t('settings.intel.alerts.kindVia', {
                        kind: t(KIND_KEYS[kind].label),
                        channel: ch.label,
                      })}
                      onChange={(e) =>
                        onChange(
                          kind,
                          e.target.checked
                            ? [...routes[kind], ch.id]
                            : routes[kind].filter((c) => c !== ch.id),
                        )
                      }
                    />
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function AlertsPanel({
  cfg,
  save,
  channels,
  luciusOn = false,
  luciusDefault = [],
}: PanelProps & { channels: AlertChannel[]; luciusOn?: boolean; luciusDefault?: string[] }) {
  const t = useT()
  const routes = notifyRoutes(cfg, luciusDefault)
  // The Lucius row exists only while the server sends `lucius` (flag `notify_user`).
  const kinds: NotifyKind[] = [
    ...NOTIFY_KINDS.map((k) => k.id),
    ...(luciusOn ? ['lucius' as const] : []),
  ]

  // Only the changed kind is sent; the server merges it. Sending every row would store the
  // shown default for an unchosen `lucius` as if the owner had chosen it.
  const setRoute = (kind: NotifyKind, next: string[]) => {
    const label = t(KIND_KEYS[kind].label)
    save({ notify_routes: { [kind]: next } }, t('settings.intel.alerts.updated', { label }))
  }

  return (
    <Panel title={t('settings.intel.alerts.title')} sub={t('settings.intel.alerts.sub')}>
      <RoutesGrid
        kinds={kinds}
        routes={routes}
        channels={visibleChannels(
          channels,
          kinds.flatMap((kind) => routes[kind]),
        )}
        onChange={setRoute}
      />
    </Panel>
  )
}
