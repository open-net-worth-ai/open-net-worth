// A built-in connector's own writes — turning it on or off and removing it — shared by every
// screen that shows its panel (the Connectors tab, and ConnectorPanel wherever else a
// connector is set up), so the two can never answer the same click differently.
import { authFetch } from '../../../api/client'
import { t } from '../../../i18n'
import type { ConnectorDetailEntry } from './model'

export type ActionResult = { ok: true; message: string } | { ok: false; error: string }

/** `PATCH /api/connectors/{id}` `{enabled}`. Telegram also reports whether the live bot picked
 *  the change up (`reloaded`); no other connector sends that field. */
export async function setConnectorEnabled(
  entry: ConnectorDetailEntry,
  enabled: boolean,
): Promise<ActionResult> {
  const res = await authFetch(`/api/connectors/${encodeURIComponent(entry.id)}`, {
    method: 'PATCH',
    body: JSON.stringify({ enabled }),
  })
  // Built at request time, so the module-level `t` reads the current language.
  const name = entry.name
  if (!res.ok)
    return {
      ok: false,
      error: t(
        enabled
          ? 'connectors.connectorActions.connectFailed'
          : 'connectors.connectorActions.disconnectFailed',
        { name },
      ),
    }
  const body = (await res.json().catch(() => null)) as { reloaded?: boolean } | null
  if (body?.reloaded === false) {
    return {
      ok: true,
      message: t(
        enabled
          ? 'connectors.connectorActions.connectedUnconfirmed'
          : 'connectors.connectorActions.disconnectedUnconfirmed',
        { name },
      ),
    }
  }
  return {
    ok: true,
    message: t(
      enabled
        ? 'connectors.connectorActions.connected'
        : 'connectors.connectorActions.disconnected',
      { name },
    ),
  }
}

/** `DELETE /api/connectors/{id}` — the native-connector half of removal. For Telegram, the
 *  backend REFUSES (502) rather than clearing credentials if it couldn't confirm the live bot
 *  actually stopped first — surfacing that real detail (not a generic "Couldn't remove") is the
 *  point: a silent generic failure would hide exactly the fail-open risk the backend ordering
 *  fix exists to prevent. */
export async function removeNativeConnector(
  entry: ConnectorDetailEntry,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const res = await authFetch(`/api/connectors/${encodeURIComponent(entry.id)}`, {
    method: 'DELETE',
  })
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { detail?: unknown } | null
    const detail = body?.detail
    const message =
      typeof detail === 'string' && detail
        ? detail
        : t('connectors.connectorActions.removeFailed', { name: entry.name })
    return { ok: false, error: message }
  }
  return { ok: true }
}
