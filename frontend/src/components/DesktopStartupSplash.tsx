import { useT } from '../i18n'

export function DesktopStartupSplash() {
  const t = useT()
  const path = window.location.pathname
  const label =
    path === '/setup/restore'
      ? t('shell.splash.restore')
      : path.startsWith('/setup')
        ? t('shell.splash.setup')
        : t('shell.splash.opening')

  return (
    <div className="desktop-startup-splash" role="status" aria-label={label}>
      <img src="/logo-mark.svg" alt="" data-builtin-logo width={64} height={64} />
      <div className="desktop-startup-progress">
        <span className="desktop-startup-spinner" aria-hidden="true" />
        <span>{label}</span>
      </div>
    </div>
  )
}
