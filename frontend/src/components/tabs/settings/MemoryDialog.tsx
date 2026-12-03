// The memory dialog, opened from the chat header's Memory button through components/chat/MemorySheet
// (which supplies the `.onw-settings` scope these classes need). It shows the same MemoryBrowser
// as Settings → Memory, under a search box that filters it.
import { useRef, useState } from 'react'
import {
  MEMORY_SETTINGS_KEY,
  getMemorySettings,
  useMemoryFacts,
} from '../../../hooks/useMemoryFacts'
import { useCachedFetchState } from '../../../state/queryCache'
import { Btn, Modal } from './ds'
import type { Toast } from './ds'
import { ForgetConfirm } from './MemoryParts'
import { MemoryBrowser } from './MemoryBrowser'
import { useT } from '../../../i18n'

export function MemoryDialog({ onClose, toast }: { onClose: () => void; toast: Toast }) {
  const t = useT()
  const { facts, forgetAll } = useMemoryFacts(toast)
  const settings = useCachedFetchState(MEMORY_SETTINGS_KEY, getMemorySettings, { staleTime: 0 })
  const off = settings.data?.enabled === false
  const [q, setQ] = useState('')
  const [forgetEverything, setForgetEverything] = useState(false)
  const [inTopic, setInTopic] = useState(false)
  const browserEscape = useRef<(() => boolean) | null>(null)

  // The dialog owns Escape (and the X and scrim): an open confirm or edit is cancelled first.
  function close() {
    if (forgetEverything) setForgetEverything(false)
    else if (!browserEscape.current?.()) onClose()
  }

  return (
    <>
      <Modal
        title={t('settings.memory.dialog.title')}
        size="lg"
        // A fixed height: sized to its content, the dialog shrank with every keystroke of a
        // search and all but vanished on a phone when nothing matched.
        className="rd-mem-modal"
        onClose={close}
        footer={
          <div className="rd-mem-actions">
            {!inTopic && (
              <Btn
                variant="danger"
                style={{ marginRight: 'auto' }}
                disabled={!facts.length}
                onClick={() => setForgetEverything(true)}
              >
                {t('settings.memory.dialog.forgetAll')}
              </Btn>
            )}
            <Btn onClick={onClose}>{t('settings.memory.dialog.done')}</Btn>
          </div>
        }
      >
        <MemoryBrowser
          toast={toast}
          disabled={off}
          filter={q}
          escapeRef={browserEscape}
          onTopicOpen={setInTopic}
          header={
            <div className="rd-mem-head">
              <span className="rd-help">
                {off ? t('settings.memory.dialog.off') : t('settings.memory.dialog.help')}
              </span>
              <input
                className="rd-input"
                value={q}
                placeholder={t('settings.memory.dialog.search')}
                aria-label={t('settings.memory.dialog.searchLabel')}
                onChange={(e) => setQ(e.target.value)}
              />
            </div>
          }
        />
      </Modal>
      {forgetEverything && (
        <ForgetConfirm
          pending={{ kind: 'all', count: facts.length }}
          onCancel={() => setForgetEverything(false)}
          onConfirm={() => {
            setForgetEverything(false)
            void forgetAll()
          }}
        />
      )}
    </>
  )
}
