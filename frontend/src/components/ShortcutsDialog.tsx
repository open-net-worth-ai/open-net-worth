import { Modal } from './ui/Modal'
import { useT, type MessageKey } from '../i18n'
import { desktopBridge, desktopClientBridge } from '../platform/desktop'
import { isMacPlatform, shortcutKeys } from '../utils/shortcuts'

interface Shortcut {
  labelKey: MessageKey
  keys: readonly string[]
}

const EVERYWHERE: Shortcut[] = [
  { labelKey: 'shell.shortcuts.commandPalette', keys: ['Mod', 'K'] },
  { labelKey: 'shell.shortcuts.toggleSidebar', keys: ['Mod', 'B'] },
  { labelKey: 'shell.shortcuts.toggleLucius', keys: ['Mod', '/'] },
  { labelKey: 'shell.shortcuts.hideAmounts', keys: ['H'] },
  { labelKey: 'shell.shortcuts.keyboardShortcuts', keys: ['Mod', 'Shift', '/'] },
]

function desktopShortcuts(mac: boolean): Shortcut[] {
  return [
    { labelKey: 'shell.shortcuts.openLucius', keys: ['Mod', 'L'] },
    { labelKey: 'shell.shortcuts.newConversation', keys: ['Mod', 'N'] },
    { labelKey: 'shell.shortcuts.newTransaction', keys: ['Mod', 'Shift', 'N'] },
    { labelKey: 'shell.shortcuts.import', keys: ['Mod', 'O'] },
    { labelKey: 'shell.shortcuts.exportBook', keys: ['Mod', 'Shift', 'E'] },
    { labelKey: 'shell.shortcuts.settings', keys: ['Mod', ','] },
    { labelKey: 'shell.shortcuts.back', keys: mac ? ['Mod', '['] : ['Alt', '←'] },
    { labelKey: 'shell.shortcuts.forward', keys: mac ? ['Mod', ']'] : ['Alt', '→'] },
    { labelKey: 'shell.shortcuts.goToScreen', keys: ['Mod', '1–8'] },
    { labelKey: 'shell.shortcuts.reload', keys: ['Mod', 'R'] },
  ]
}

function Group({ title, rows }: { title: string; rows: Shortcut[] }) {
  const t = useT()
  return (
    <section className="shortcuts-group" aria-label={title}>
      <h3 className="shortcuts-group__title">{title}</h3>
      <ul className="shortcuts-list">
        {rows.map((row) => (
          <li key={row.labelKey} className="shortcuts-row">
            <span>{t(row.labelKey)}</span>
            <span className="shortcuts-keys">
              {shortcutKeys(row.keys).map((key) => (
                <kbd key={key}>{key}</kbd>
              ))}
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** The real shortcuts, listed from one place. The desktop group only appears inside the desktop
 *  app, whose native menu owns those keys. */
export function ShortcutsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useT()
  const desktop = Boolean(desktopBridge() ?? desktopClientBridge())
  return (
    <Modal open={open} onClose={onClose} title={t('shell.shortcuts.keyboardShortcuts')} size="md">
      <div className="shortcuts">
        <Group title={t('shell.shortcuts.anywhere')} rows={EVERYWHERE} />
        {desktop && (
          <Group title={t('shell.shortcuts.desktopApp')} rows={desktopShortcuts(isMacPlatform())} />
        )}
      </div>
    </Modal>
  )
}
