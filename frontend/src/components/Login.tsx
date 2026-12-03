import { useState } from 'react'
import { authFetch } from '../api/client'
import { tooManyAttemptsMessage } from '../api/rateLimit'
import { useBrand } from '../brand-context'
import { PasswordField } from './ui'
import { Trans } from '../i18n/Trans'
import { useT } from '../i18n'

// Full-screen pre-app gate (P3-AUTH S3). Rendered by App.tsx INSTEAD of the
// tabs/sidebar/chat when auth is required and this request isn't authenticated.
// On success the server sets the HttpOnly `onw_session` cookie; we call back to
// App.tsx to re-check GET /api/auth/status and render the app.

export function Login({ onAuthenticated }: { onAuthenticated: () => void }) {
  const t = useT()
  const brand = useBrand()
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (submitting || !password) return
    setSubmitting(true)
    setError(null)
    try {
      const res = await authFetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      })
      if (res.status === 401) {
        setError(t('shell.login.incorrect'))
        setSubmitting(false)
        return
      }
      if (res.status === 429) {
        setError(tooManyAttemptsMessage(res))
        setSubmitting(false)
        return
      }
      if (!res.ok) {
        setError(t('shell.login.failed', { status: res.status }))
        setSubmitting(false)
        return
      }
      // Cookie is set; let App re-check status and render the app.
      setPassword('')
      onAuthenticated()
    } catch {
      setError(t('shell.login.unreachable'))
      setSubmitting(false)
    }
  }

  return (
    <div className="login-screen">
      <form className="login-card" onSubmit={submit}>
        <div className="login-brand">{brand.app_name.toUpperCase()}</div>
        <p className="login-sub">{t('shell.login.sub')}</p>
        <input
          type="text"
          name="username"
          autoComplete="username"
          defaultValue="opennetworth"
          readOnly
          tabIndex={-1}
          aria-hidden="true"
          className="sr-only"
        />
        <label className="form-label" htmlFor="login-password">
          {t('shell.login.password')}
        </label>
        <PasswordField
          id="login-password"
          name="password"
          value={password}
          autoFocus
          autoComplete="current-password"
          placeholder={t('shell.login.password')}
          onChange={(e) => {
            setPassword(e.target.value)
            if (error) setError(null)
          }}
        />
        {error && <div className="login-error">{error}</div>}
        <button
          className="btn-primary login-submit"
          type="submit"
          disabled={submitting || !password}
        >
          {submitting ? t('shell.login.signingIn') : t('shell.login.signIn')}
        </button>
        <p className="login-help">
          <Trans
            k="shell.login.lostPassword"
            values={{
              cmd: <code>onw reset-password</code>, // i18n-ignore — a command
            }}
          />{' '}
          <a
            href="https://docs.opennetworth.ai/troubleshooting/lost-password/"
            target="_blank"
            rel="noreferrer"
          >
            {t('shell.login.moreOptions')}
          </a>
        </p>
      </form>
    </div>
  )
}
