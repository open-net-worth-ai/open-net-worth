// Settings → Data. Ported from the DataSection in
// design_handoffs/settings_handoff/prototype/redesign/settings.jsx.
//
// The prototype's backup/upload lists were fixtures; here they are the real ones. Two things
// the handoff explicitly left unwired are wired: the typed RESET confirmation actually gates
// the button, and Restore actually restores (the server writes a safety backup first).
import { useRef, useState } from 'react'
import { authFetch } from '../../../../api/client'
import { desktopBridge } from '../../../../platform/desktop'
import { openReportProblem } from '../../../../state/reportProblem'
import { useCachedFetchState } from '../../../../state/queryCache'
import { fDate } from '../../../../utils/format'
import { Clock } from '../../../../ui/icons'
import { Badge, Btn, Field, Modal, Panel, Toggle, row, useSectionBusy } from '../ds'
import type { SectionProps } from '../ds'
import { UploadedFileRow } from './UploadedFileRow'
import { fmtSize } from './uploadFiles'
import type { UploadRow } from './uploadFiles'
import { useT, type TFunction } from '../../../../i18n'
import { Trans } from '../../../../i18n/Trans'

interface BackupRow {
  name: string
  created_at: string
  file_count: number
  size_bytes: number
  trigger: 'auto' | 'manual'
}

interface BackupSettings {
  enabled: boolean
  retention_days: number
}

function fmtWhen(iso: string, t: TFunction): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  const today = new Date()
  const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString()
  const yesterday = new Date(today)
  yesterday.setDate(today.getDate() - 1)
  const time = d.toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
  if (sameDay(d, today)) return t('settings.data.when.today', { time })
  if (sameDay(d, yesterday)) return t('settings.data.when.yesterday', { time })
  return t('settings.data.when.date', { date: fDate(d), time })
}

/** Download a blob response through a header'd fetch — a top-level navigation cannot set the
 *  CSRF header these endpoints require. */
async function downloadFrom(
  path: string,
  fallbackName: string,
  t: TFunction,
): Promise<string | null> {
  let res: Response
  try {
    res = await authFetch(path, { headers: { 'X-Requested-With': 'XMLHttpRequest' } })
  } catch {
    // Every other handler here catches; without this a dropped connection was an unhandled
    // rejection AND a silent no-op — the button just did nothing.
    return t('settings.data.unreachable')
  }
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { detail?: string } | null
    return body?.detail || t('settings.data.downloadFailed', { status: res.status })
  }
  let filename = fallbackName
  const match = (res.headers.get('Content-Disposition') || '').match(/filename="?([^"]+)"?/i)
  if (match && match[1]) filename = match[1]
  const url = URL.createObjectURL(await res.blob())
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
  return null
}

export function DataSection({ toast }: SectionProps) {
  const t = useT()
  const backups = useCachedFetchState<{ backups: BackupRow[]; last_backup_at: string | null }>(
    '/api/backup',
    async () => {
      const r = await authFetch('/api/backup')
      if (!r.ok) throw new Error(String(r.status))
      return r.json()
    },
    { staleTime: 0 },
  )
  const settings = useCachedFetchState<BackupSettings>(
    '/api/backup/settings',
    async () => {
      const r = await authFetch('/api/backup/settings')
      if (!r.ok) throw new Error(String(r.status))
      return r.json()
    },
    { staleTime: 0 },
  )
  const uploads = useCachedFetchState<UploadRow[]>(
    '/api/uploads',
    async () => {
      const r = await authFetch('/api/uploads')
      if (!r.ok) throw new Error(String(r.status))
      const data = (await r.json()) as { uploads?: UploadRow[] }
      return data.uploads ?? []
    },
    { staleTime: 0 },
  )
  useSectionBusy(
    (backups.initialLoading && !backups.data) ||
      (settings.initialLoading && !settings.data) ||
      (uploads.initialLoading && !uploads.data),
  )

  const [confirmReset, setConfirmReset] = useState(false)
  const [resetTyped, setResetTyped] = useState('')
  const [confirmRestore, setConfirmRestore] = useState<BackupRow | null>(null)
  const [busy, setBusy] = useState(false)
  // A toast is gone in two seconds; a failed restore or import stays up, beside a way to report it.
  const [dataFailure, setDataFailure] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const rows = backups.data?.backups ?? []
  const uploadRows = uploads.data ?? []
  const lastBackup = backups.data?.last_backup_at

  async function patchSettings(patch: Partial<BackupSettings>, message: string) {
    try {
      const r = await authFetch('/api/backup/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      })
      if (!r.ok) {
        toast(t('settings.data.saveFailed', { status: r.status }))
        void settings.refresh()
        return
      }
      void settings.refresh()
      toast(message)
    } catch {
      toast(t('settings.data.unreachable'))
    }
  }

  async function exportBackup() {
    const bridge = desktopBridge()
    if (bridge) {
      try {
        const result = await bridge.saveExport()
        if (!result.cancelled) toast(t('settings.data.exported'))
      } catch {
        toast(t('settings.data.exportFailed'))
      }
      return
    }
    const err = await downloadFrom('/api/data/export', 'open-net-worth-export.zip', t)
    toast(err || t('settings.data.exported'))
  }

  async function backupNow() {
    setBusy(true)
    setDataFailure(null)
    try {
      const r = await authFetch('/api/backup/run-now', { method: 'POST' })
      if (!r.ok) {
        const body = (await r.json().catch(() => null)) as { detail?: string } | null
        failed(body?.detail || t('settings.data.backupFailed', { status: r.status }))
        return
      }
      const data = (await r.json()) as { size_bytes?: number }
      void backups.refresh()
      toast(
        data.size_bytes
          ? t('settings.data.backupDoneSize', { size: fmtSize(data.size_bytes) })
          : t('settings.data.backupDone'),
      )
    } catch {
      toast(t('settings.data.unreachable'))
    } finally {
      setBusy(false)
    }
  }

  function failed(message: string) {
    setDataFailure(message)
    toast(message)
  }

  async function restore(b: BackupRow) {
    setBusy(true)
    setDataFailure(null)
    try {
      const r = await authFetch(`/api/backup/${encodeURIComponent(b.name)}/restore`, {
        method: 'POST',
      })
      if (!r.ok) {
        const body = (await r.json().catch(() => null)) as { detail?: string } | null
        failed(body?.detail || t('settings.data.restoreFailed', { status: r.status }))
        return
      }
      toast(t('settings.data.restored'))
      setTimeout(() => window.location.reload(), 1200)
    } catch {
      failed(t('settings.data.unreachable'))
    } finally {
      setBusy(false)
    }
  }

  async function importFile(file: File) {
    setBusy(true)
    setDataFailure(null)
    try {
      const fd = new FormData()
      fd.append('file', file)
      fd.append('replace', 'true')
      const r = await authFetch('/api/data/import', { method: 'POST', body: fd })
      if (!r.ok) {
        const body = (await r.json().catch(() => null)) as { detail?: string } | null
        failed(body?.detail || t('settings.data.importFailedHttp', { status: r.status }))
        return
      }
      toast(t('settings.data.imported'))
      setTimeout(() => window.location.reload(), 1200)
    } catch {
      failed(t('settings.data.importFailed'))
    } finally {
      setBusy(false)
    }
  }

  async function deleteUpload(u: UploadRow) {
    try {
      const r = await authFetch(`/api/uploads/${encodeURIComponent(u.id)}`, { method: 'DELETE' })
      if (!r.ok) {
        toast(t('settings.data.deleteFailed', { status: r.status }))
        return
      }
      void uploads.refresh()
      toast(t('settings.data.uploadDeleted'))
    } catch {
      toast(t('settings.data.unreachable'))
    }
  }

  async function resetInstance() {
    setBusy(true)
    try {
      await authFetch('/api/reset', { method: 'POST' })
      localStorage.clear()
      window.location.reload()
    } catch {
      toast(t('settings.data.resetFailed'))
      setBusy(false)
    }
  }

  return (
    <>
      <input
        ref={fileRef}
        type="file"
        accept=".zip"
        style={{ display: 'none' }}
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (f) void importFile(f)
        }}
      />

      {dataFailure && (
        <Panel title={t('settings.data.failure.title')}>
          {row(
            t('settings.data.failure.row'),
            dataFailure,
            <Btn onClick={() => openReportProblem({ error: dataFailure })}>
              {t('settings.data.failure.report')}
            </Btn>,
          )}
        </Panel>
      )}

      <Panel title={t('settings.data.backup.title')} sub={t('settings.data.backup.sub')}>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <Btn variant="primary" onClick={() => void exportBackup()}>
            {t('settings.data.backup.export')}
          </Btn>
          <Btn disabled={busy} onClick={() => fileRef.current?.click()}>
            {t('settings.data.backup.chooseImport')}
          </Btn>
        </div>
        <span className="rd-help">
          <Trans k="settings.data.backup.importHelp" values={{ b: (c) => <b>{c}</b> }} />
        </span>
      </Panel>

      <Panel title={t('settings.data.auto.title')} sub={t('settings.data.auto.sub')}>
        {row(
          t('settings.data.auto.daily'),
          t('settings.data.auto.dailyHelp'),
          <Toggle
            on={settings.data?.enabled ?? true}
            disabled={!settings.data}
            onChange={(v) =>
              void patchSettings(
                { enabled: v },
                v ? t('settings.data.auto.on') : t('settings.data.auto.off'),
              )
            }
            label={t('settings.data.auto.toggle')}
          />,
        )}
        <div className="rd-formgrid">
          <Field label={t('settings.data.auto.keep')} help={t('settings.data.auto.keepHelp')}>
            <input
              className="rd-input"
              type="number"
              min={1}
              max={365}
              key={settings.data?.retention_days ?? 'na'}
              defaultValue={settings.data?.retention_days ?? 30}
              onBlur={(e) => {
                const next = Number(e.target.value)
                if (!Number.isFinite(next) || next < 1 || next === settings.data?.retention_days)
                  return
                void patchSettings(
                  { retention_days: next },
                  t('settings.data.auto.retentionUpdated'),
                )
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur()
              }}
            />
          </Field>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <Btn size="xs" disabled={busy} onClick={() => void backupNow()}>
            {t('settings.data.auto.now')}
          </Btn>
          <span className="rd-help">
            {lastBackup
              ? t('settings.data.auto.last', { when: fmtWhen(lastBackup, t) })
              : t('settings.data.auto.none')}{' '}
            • {t('settings.data.auto.kept', { count: rows.length })}
          </span>
        </div>
        <span className="rd-help">
          <Trans k="settings.data.auto.credentials" values={{ b: (c) => <b>{c}</b> }} />
        </span>
      </Panel>

      <Panel title={t('settings.data.restore.title')} sub={t('settings.data.restore.sub')} flush>
        {rows.length ? (
          rows.map((b) => (
            <div className="rd-row" key={b.name}>
              <span className="rd-row-ic">
                <Clock size={13} strokeWidth={1.7} aria-hidden="true" />
              </span>
              <div className="rd-row-main">
                <div className="rd-row-title">
                  {fmtWhen(b.created_at, t)}{' '}
                  {b.trigger === 'manual' ? (
                    <Badge tone="accent">{t('settings.data.restore.manual')}</Badge>
                  ) : (
                    <Badge>{t('settings.data.restore.automatic')}</Badge>
                  )}
                </div>
                <div className="rd-row-meta">
                  <span>{t('settings.data.restore.files', { count: b.file_count })}</span>
                  <span>{fmtSize(b.size_bytes)}</span>
                </div>
              </div>
              <div className="rd-row-actions">
                <Btn
                  size="xs"
                  variant="ghost"
                  onClick={() =>
                    void downloadFrom(
                      `/api/backup/${encodeURIComponent(b.name)}/download`,
                      `open-net-worth-backup-${b.name}.zip`,
                      t,
                    )
                      .then((err) =>
                        toast(
                          err ||
                            t('settings.data.restore.downloading', {
                              when: fmtWhen(b.created_at, t),
                            }),
                        ),
                      )
                      .catch(() => toast(t('settings.data.unreachable')))
                  }
                >
                  {t('settings.data.restore.download')}
                </Btn>
                <Btn size="xs" onClick={() => setConfirmRestore(b)}>
                  {t('settings.data.restore.restore')}
                </Btn>
              </div>
            </div>
          ))
        ) : (
          <div style={{ padding: '14px 18px' }}>
            <span className="rd-help">{t('settings.data.restore.empty')}</span>
          </div>
        )}
        <div style={{ padding: '10px 18px' }}>
          <Btn size="xs" variant="ghost" disabled={busy} onClick={() => fileRef.current?.click()}>
            {t('settings.data.restore.fromFile')}
          </Btn>
        </div>
      </Panel>

      <Panel title={t('settings.data.uploads.title')} sub={t('settings.data.uploads.sub')} flush>
        {uploadRows.length ? (
          uploadRows.map((u) => (
            <UploadedFileRow key={u.id} upload={u} onDelete={(row) => void deleteUpload(row)} />
          ))
        ) : (
          <div style={{ padding: '14px 18px' }}>
            <span className="rd-help">{t('settings.data.uploads.empty')}</span>
          </div>
        )}
      </Panel>

      <section className="rd-panel rd-danger-panel">
        <div className="rd-panel-head">
          <div
            className="rd-panel-title"
            style={{
              color: 'var(--bad)',
              fontSize: 11,
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
            }}
          >
            {t('settings.data.danger.title')}
          </div>
        </div>
        <div className="rd-panel-body">
          {row(
            t('settings.data.danger.reset'),
            t('settings.data.danger.resetHelp'),
            <Btn
              variant="danger"
              onClick={() => {
                setResetTyped('')
                setConfirmReset(true)
              }}
            >
              {t('settings.data.danger.resetButton')}
            </Btn>,
          )}
        </div>
      </section>

      {confirmRestore && (
        <Modal
          title={t('settings.data.restoreModal.title', {
            when: fmtWhen(confirmRestore.created_at, t),
          })}
          onClose={() => setConfirmRestore(null)}
          footer={
            <>
              <Btn onClick={() => setConfirmRestore(null)}>{t('settings.data.cancel')}</Btn>
              <Btn
                variant="danger-solid"
                disabled={busy}
                onClick={() => {
                  const b = confirmRestore
                  setConfirmRestore(null)
                  void restore(b)
                }}
              >
                {t('settings.data.restoreModal.confirm')}
              </Btn>
            </>
          }
        >
          <p style={{ margin: 0 }}>
            {t('settings.data.restoreModal.body', {
              when: fmtWhen(confirmRestore.created_at, t),
            })}
          </p>
          <span className="rd-help">{t('settings.data.restoreModal.help')}</span>
        </Modal>
      )}

      <p className="rd-setfoot">
        <Trans
          k="settings.data.tradingview"
          values={{
            link: (c) => (
              <a href="https://www.tradingview.com/" target="_blank" rel="noopener noreferrer">
                {c}
              </a>
            ),
          }}
        />
      </p>

      {confirmReset && (
        <Modal
          title={t('settings.data.resetModal.title')}
          onClose={() => setConfirmReset(false)}
          footer={
            <>
              <Btn onClick={() => setConfirmReset(false)}>{t('settings.data.cancel')}</Btn>
              <Btn
                variant="danger-solid"
                disabled={busy || resetTyped.trim() !== 'RESET'}
                onClick={() => void resetInstance()}
              >
                {t('settings.data.resetModal.confirm')}
              </Btn>
            </>
          }
        >
          <p style={{ margin: 0 }}>
            <Trans
              k="settings.data.resetModal.body"
              values={{
                // i18n-ignore — the literal word the user must type
                word: <b className="rd-mono">RESET</b>,
              }}
            />
          </p>
          <input
            className="rd-input"
            // i18n-ignore — the literal word the user must type
            placeholder="RESET"
            aria-label={t('settings.data.resetModal.inputLabel')}
            value={resetTyped}
            onChange={(e) => setResetTyped(e.target.value)}
          />
        </Modal>
      )}
    </>
  )
}
