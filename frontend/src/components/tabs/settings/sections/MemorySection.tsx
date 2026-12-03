// Settings → Memory. Its own section since 2026-10-27 (was half of "Chat & Memory"), laid out
// like Claude's memory settings. ADR 2026-10-25-memory-keeps-only-what-has-no-other-home.
import { useState } from 'react'
import { authFetch } from '../../../../api/client'
import { useCachedFetchState } from '../../../../state/queryCache'
import {
  MEMORY_SETTINGS_KEY,
  getMemorySettings,
  type MemorySettings,
} from '../../../../hooks/useMemoryFacts'
import { downloadMemoryExport } from '../../../../hooks/memoryImport'
import { Btn, Panel, Toggle, row, useSectionBack, useSectionBusy } from '../ds'
import { MemoryBrowser } from '../MemoryBrowser'
import { MemoryImport } from '../MemoryImport'
import type { SectionProps } from '../ds'
import { useT } from '../../../../i18n'

type Key = keyof MemorySettings

export function MemorySection({ toast }: SectionProps) {
  const t = useT()
  const memory = useCachedFetchState(MEMORY_SETTINGS_KEY, getMemorySettings, { staleTime: 0 })
  const settings = memory.data
  const [importing, setImporting] = useState(false)
  const [exporting, setExporting] = useState(false)

  useSectionBusy(memory.initialLoading && !settings)
  const placeBack = useSectionBack()

  async function putSetting(key: Key, value: boolean, done: string) {
    try {
      const r = await authFetch(MEMORY_SETTINGS_KEY, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ [key]: value }),
      })
      if (!r.ok) {
        toast(t('settings.memory.saveFailed', { status: r.status }))
        return
      }
      void memory.refresh()
      toast(done)
    } catch {
      toast(t('settings.memory.unreachable'))
    }
  }

  async function exportMemory() {
    setExporting(true)
    try {
      await downloadMemoryExport()
      toast(t('settings.memory.exported'))
    } catch (e) {
      toast(e instanceof Error ? e.message : t('settings.memory.exportFailed'))
    } finally {
      setExporting(false)
    }
  }

  const toggle = (key: Key, label: string, done: (on: boolean) => string) => (
    <Toggle
      on={settings?.[key] ?? false}
      disabled={!settings}
      onChange={(v) => void putSetting(key, v, done(v))}
      label={label}
    />
  )

  return (
    <>
      {importing && <MemoryImport toast={toast} onClose={() => setImporting(false)} />}
      <MemoryBrowser
        toast={toast}
        placeBack={placeBack}
        disabled={settings?.enabled === false}
        header={
          <Panel sub={t('settings.memory.sub')}>
            {row(
              t('settings.memory.searchChats'),
              t('settings.memory.searchChats.help'),
              toggle('search_chats', t('settings.memory.searchChats'), (on) =>
                on ? t('settings.memory.searchChats.on') : t('settings.memory.searchChats.off'),
              ),
            )}
            {row(
              t('settings.memory.generate'),
              t('settings.memory.generate.help'),
              toggle('enabled', t('settings.memory.generate'), (on) =>
                on ? t('settings.memory.generate.on') : t('settings.memory.generate.off'),
              ),
            )}
            {row(
              t('settings.memory.sensitive'),
              t('settings.memory.sensitive.help'),
              toggle('sensitive_topics', t('settings.memory.sensitive'), (on) =>
                on ? t('settings.memory.sensitive.on') : t('settings.memory.sensitive.off'),
              ),
            )}
            {row(
              t('settings.memory.import'),
              t('settings.memory.import.help'),
              <Btn size="xs" onClick={() => setImporting(true)}>
                {t('settings.memory.import.start')}
              </Btn>,
            )}
            {row(
              t('settings.memory.export'),
              t('settings.memory.export.help'),
              <Btn size="xs" disabled={exporting} onClick={() => void exportMemory()}>
                {exporting ? t('settings.memory.exporting') : t('settings.memory.export.button')}
              </Btn>,
            )}
          </Panel>
        }
      />
    </>
  )
}
