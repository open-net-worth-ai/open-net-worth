import { ArrowLeft, ArrowRight, PanelLeft } from 'lucide-react'
import { Tooltip } from './ui/Tooltip'
import { useT } from '../i18n'

interface Props {
  sidebarExpanded: boolean
  onToggleSidebar: () => void
  /** Pointer entered / left the toggle: drives the collapsed rail's hover peek. */
  onToggleHover?: () => void
  onToggleLeave?: () => void
  canGoBack: boolean
  canGoForward: boolean
  onBack: () => void
  onForward: () => void
}

// The macOS desktop window has no title bar: this cluster sits just right of the traffic lights
// (src/index.css, "macOS desktop shell"), the way native apps put sidebar + history controls.
export function DesktopNavControls({
  sidebarExpanded,
  onToggleSidebar,
  onToggleHover,
  onToggleLeave,
  canGoBack,
  canGoForward,
  onBack,
  onForward,
}: Props) {
  const t = useT()
  return (
    <div className="desktop-nav" role="toolbar" aria-label={t('shell.desktopNav.label')}>
      <Tooltip
        label={
          sidebarExpanded ? t('shell.desktopNav.hideSidebar') : t('shell.desktopNav.showSidebar')
        }
        shortcut={['Mod', 'B']} // i18n-ignore — key names
      >
        <button
          className="desktop-nav-btn"
          onClick={onToggleSidebar}
          onMouseEnter={onToggleHover}
          onMouseLeave={onToggleLeave}
          aria-label={
            sidebarExpanded
              ? t('shell.desktopNav.collapseSidebar')
              : t('shell.sidebar.expandSidebar')
          }
          aria-pressed={sidebarExpanded}
        >
          <PanelLeft size={16} strokeWidth={1.5} aria-hidden="true" />
        </button>
      </Tooltip>
      {/* i18n-ignore — key names */}
      <Tooltip label={t('shell.shortcuts.back')} shortcut={['Mod', '[']}>
        <button
          className="desktop-nav-btn"
          onClick={onBack}
          disabled={!canGoBack}
          aria-label={t('shell.shortcuts.back')}
        >
          <ArrowLeft size={16} strokeWidth={1.5} aria-hidden="true" />
        </button>
      </Tooltip>
      {/* i18n-ignore — key names */}
      <Tooltip label={t('shell.shortcuts.forward')} shortcut={['Mod', ']']}>
        <button
          className="desktop-nav-btn"
          onClick={onForward}
          disabled={!canGoForward}
          aria-label={t('shell.shortcuts.forward')}
        >
          <ArrowRight size={16} strokeWidth={1.5} aria-hidden="true" />
        </button>
      </Tooltip>
    </div>
  )
}
