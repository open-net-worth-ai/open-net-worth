// The one wording for the server's brute-force guard (429 + Retry-After), shared by every screen
// that can trip it: the login form and the password panel draw on the same attempt counter.
import { t as i18nT, type TFunction } from '../i18n'

/** Retry-After is seconds; the server's window is 15 minutes, which is the fallback.
 *  `t`: a component's `useT()` when called during render. */
export function tooManyAttemptsMessage(
  res: Pick<Response, 'headers'>,
  t: TFunction = i18nT,
): string {
  const seconds = Number(res.headers?.get('Retry-After'))
  const minutes = seconds > 0 ? Math.ceil(seconds / 60) : 15
  return t('misc.rateLimit.tooMany', { count: minutes })
}
