import { useState } from 'react'
import { authFetch } from '../../../api/client'
import { useT } from '../../../i18n'
import { Button, Cluster, Text } from '../../ui'

// Tries the saved connection end to end (address, proxy, certificate, sign-in, then the chosen
// budget downloading) and says which step stopped it. Only for what is saved: unsaved changes are
// not tested, and the line says so.

export function ActualCheck({ unsaved }: { unsaved: boolean }) {
  const t = useT()
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null)

  async function check() {
    setBusy(true)
    setResult(null)
    try {
      const r = await authFetch('/api/actual-budget/check', { method: 'POST' })
      const body = (await r.json().catch(() => null)) as { ok?: boolean; text?: string } | null
      setResult(
        r.ok && body?.text
          ? { ok: !!body.ok, text: body.text }
          : { ok: false, text: t('connectors.actualCheck.couldNotRun') },
      )
    } catch {
      setResult({ ok: false, text: t('connectors.actualCheck.unreachable') })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Cluster gap="--space-2" align="center">
      <Button size="sm" variant="secondary" disabled={busy} onClick={() => void check()}>
        {busy ? t('connectors.actualCheck.testing') : t('connectors.actualCheck.test')}
      </Button>
      {result ? (
        <span role="status">
          <Text size="xs" tone={result.ok ? 'good' : 'bad'}>
            {result.text}
          </Text>
        </span>
      ) : (
        unsaved && (
          <Text size="xs" tone="faint">
            {t('connectors.actualCheck.unsavedNote')}
          </Text>
        )
      )}
    </Cluster>
  )
}
