// Private Cloud sign-out. The gateway owns sign-out at POST /_gateway/logout (same-origin,
// Origin-checked, so a link or image on another site cannot sign anyone out). It answers with a
// redirect to the portal, so this is a real form submission — a navigation — not a fetch.
import { t } from '../i18n'

export type SignOutScope = 'app' | 'everywhere'

export const GATEWAY_LOGOUT_PATH = '/_gateway/logout'

export function signOutOfGateway(scope: SignOutScope): void {
  const form = document.createElement('form')
  form.method = 'POST'
  form.action = GATEWAY_LOGOUT_PATH
  const field = document.createElement('input')
  field.type = 'hidden'
  field.name = 'scope'
  field.value = scope
  form.appendChild(field)
  document.body.appendChild(form)
  form.submit()
}

// Getters, so each read is translated in the language active at render time (never frozen at
// module load).
function copy(scope: SignOutScope): { label: string; title: string; body: string } {
  return {
    get label() {
      return t(`misc.signOut.${scope}.label`)
    },
    get title() {
      return t(`misc.signOut.${scope}.title`)
    },
    get body() {
      return t(`misc.signOut.${scope}.body`)
    },
  }
}

export const SIGN_OUT_COPY: Record<SignOutScope, { label: string; title: string; body: string }> = {
  app: copy('app'),
  everywhere: copy('everywhere'),
}
