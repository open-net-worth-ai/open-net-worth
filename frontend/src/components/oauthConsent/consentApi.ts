// What /oauth/consent shows and sends (see ConsentPage). The request id in the URL names the
// staged sign-in; approving needs the password typed for THIS request in the last few minutes, so
// the page signs the owner in first when `signed_in` is false.
import { t } from '../../i18n'
import { tooManyAttemptsMessage } from '../../api/rateLimit'

export interface ConsentDetails {
  app_name: string
  app_host: string
  redirect_host: string
  requested_scopes: string[]
  expires_at: string
  signed_in: boolean
  /** Private Cloud: the owner approves with the portal session, not a password. */
  portal?: boolean
  portal_email?: string | null
}

export type DecideResult =
  | { ok: true; redirect: string }
  | { ok: false; reason: 'signin' | 'expired' | 'failed' }

export type SignInResult = { ok: true } | { ok: false; message: string }

export async function loadConsent(request: string): Promise<ConsentDetails> {
  const r = await fetch(`/api/oauth/consent?request=${encodeURIComponent(request)}`, {
    credentials: 'same-origin',
  })
  if (!r.ok) throw new Error(String(r.status))
  return (await r.json()) as ConsentDetails
}

export async function signIn(request: string, password: string): Promise<SignInResult> {
  try {
    // Signs in for THIS request only: a short cookie for the consent page, never the app session.
    const r = await fetch('/api/oauth/consent/sign-in', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ request, password }),
    })
    if (r.ok) return { ok: true }
    if (r.status === 401) return { ok: false, message: t('shell.consent.wrongPassword') }
    if (r.status === 429) return { ok: false, message: tooManyAttemptsMessage(r) }
    return { ok: false, message: t('shell.consent.signInFailed', { status: r.status }) }
  } catch {
    return { ok: false, message: t('shell.consent.unreachable') }
  }
}

export async function decideConsent(body: {
  request: string
  decision: 'allow' | 'deny'
  allow_write?: boolean
  talk_only?: boolean
}): Promise<DecideResult> {
  let r: Response
  try {
    r = await fetch('/api/oauth/consent', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
  } catch {
    return { ok: false, reason: 'failed' }
  }
  if (r.ok) return { ok: true, redirect: ((await r.json()) as { redirect: string }).redirect }
  if (r.status === 401) return { ok: false, reason: 'signin' }
  if (r.status === 404) return { ok: false, reason: 'expired' }
  return { ok: false, reason: 'failed' }
}
