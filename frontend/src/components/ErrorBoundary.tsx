import { Component, type ErrorInfo, type ReactNode } from 'react'
import { openReportProblem } from '../state/reportProblem'
import { useT, type MessageKey } from '../i18n'

// A render error in any single tab/component used to unmount the ENTIRE React
// tree to a blank white screen (React's default with no boundary). This catches
// it and shows an inline "this section failed" panel instead, so one bad data
// record or component bug degrades to a recoverable error — not a dead app.
//
// Wrap it with a `key` that changes on navigation (e.g. the active tab) so
// moving to another tab re-mounts the boundary and clears a prior error.

interface Props {
  children: ReactNode
  /** Shown in the fallback to orient the user, e.g. the section/tab name. */
  label?: string
  /** The same, as a message key — for a label that is interface text rather than a tab name. */
  labelKey?: MessageKey
  /** Overrides the default full-panel fallback with a smaller, caller-supplied
   * one — e.g. a dashboard widget card that wants its own title/Remove chrome
   * to stay put and just the broken content area to show a compact message. */
  fallback?: ReactNode
}

interface State {
  error: Error | null
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    // Surface in the console for debugging; never rethrow (that would re-blank).
    console.error('ErrorBoundary caught an error', error, info.componentStack) // i18n-ignore
  }

  reset = () => this.setState({ error: null })

  render(): ReactNode {
    const { error } = this.state
    if (!error) return this.props.children
    if (this.props.fallback) return this.props.fallback

    return (
      <ErrorFallback
        error={error}
        label={this.props.label}
        labelKey={this.props.labelKey}
        reset={this.reset}
      />
    )
  }
}

function ErrorFallback({
  error,
  label,
  labelKey,
  reset,
}: {
  error: Error
  label?: string
  labelKey?: MessageKey
  reset: () => void
}) {
  const t = useT()
  const where = labelKey ? t(labelKey) : label
  return (
    <div className="error-boundary" role="alert">
      <div className="error-boundary-title">
        {where
          ? t('shell.errorBoundary.titleIn', { label: where })
          : t('shell.errorBoundary.title')}
      </div>
      <div className="error-boundary-detail">{error.message}</div>
      <div className="error-boundary-actions">
        <button className="btn-secondary" onClick={reset}>
          {t('shell.errorBoundary.tryAgain')}
        </button>
        <button className="btn-secondary" onClick={() => window.location.reload()}>
          {t('shell.errorBoundary.reloadApp')}
        </button>
        <button
          className="btn-secondary"
          onClick={() => openReportProblem({ error: error.message })}
        >
          {t('shell.errorBoundary.report')}
        </button>
      </div>
    </div>
  )
}
