// Settings → Security → Password: set, change, reset or remove the instance password.
//
// Which form shows is the SERVER's answer for this very request (`/api/auth/settings`), never a
// client guess: `current_password_required` is false only for the desktop app's own session,
// which may set a new password without the old one (a forgotten password is reset from here).
import { useState } from 'react'
import { authFetch } from '../../../../api/client'
import { tooManyAttemptsMessage } from '../../../../api/rateLimit'
import { PasswordField } from '../../../ui/PasswordField'
import { Btn, Field, Panel, Toggle, row } from '../ds'
import { Trans } from '../../../../i18n/Trans'
import { useT } from '../../../../i18n'

export interface PasswordState {
  password_set: boolean
  current_password_required: boolean
  trust_loopback: boolean
}

// Matches the first-run step and the server's floor.
const MIN_PASSWORD_LENGTH = 8
// The server's `detail` for a wrong current password (backend/api/auth.py).
const WRONG_CURRENT_DETAIL = 'current password incorrect'

export function PasswordPanel({
  state,
  refresh,
  toast,
}: {
  state: PasswordState | undefined
  refresh: () => Promise<unknown> | void
  toast: (message: string) => void
}) {
  const t = useT()
  const [oldPw, setOldPw] = useState('')
  const [newPw, setNewPw] = useState('')
  const [confirmPw, setConfirmPw] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirmingRemove, setConfirmingRemove] = useState(false)
  // On by default: most people change a password because someone else may have it.
  const [signOutOthers, setSignOutOthers] = useState(true)

  // Until settings load, assume the strictest panel (Current + New + Confirm) rather than
  // flashing a no-current-password form that the server may then refuse.
  const isSet = state?.password_set ?? true
  const needsCurrent = state?.current_password_required ?? true
  // Outside the desktop app the server refuses removal while this computer is asked for the
  // password: an unconfigured instance opens loopback, which would override that choice.
  const removalBlocked = needsCurrent && state?.trust_loopback === false
  const verb = !isSet ? 'set' : needsCurrent ? 'change' : 'reset'
  const primaryLabel = {
    set: t('settings.password.set'),
    change: t('settings.password.change'),
    reset: t('settings.password.reset'),
  }[verb]
  const verbFailed = {
    set: t('settings.password.setFailed'),
    change: t('settings.password.changeFailed'),
    reset: t('settings.password.resetFailed'),
  }[verb]

  function clearFields() {
    setOldPw('')
    setNewPw('')
    setConfirmPw('')
  }

  // Both writes share the same wrong-current-password and transport handling.
  async function submit(path: string, body: Record<string, unknown>, failure: string) {
    setBusy(true)
    try {
      const res = await authFetch(path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          old_password: needsCurrent ? oldPw || undefined : undefined,
          ...body,
        }),
      })
      if (!res.ok) {
        if (res.status === 429) {
          toast(tooManyAttemptsMessage(res))
          return false
        }
        const detail = (await res.json().catch(() => null))?.detail
        // 403, not 401: a 401 would be read by authFetch as an expired session (sign-in screen).
        if (res.status === 403 && detail === WRONG_CURRENT_DETAIL) {
          toast(t('settings.password.wrongCurrent'))
          return false
        }
        toast(
          typeof detail === 'string'
            ? detail
            : t('settings.password.failedHttp', { failure, status: res.status }),
        )
        return false
      }
      clearFields()
      void refresh()
      return true
    } catch {
      toast(t('settings.password.unreachable'))
      return false
    } finally {
      setBusy(false)
    }
  }

  async function savePassword() {
    // Passwords are kept exactly as typed, spaces included — but all spaces is no password.
    if (!newPw.trim()) {
      toast(t('settings.password.enterNew'))
      return
    }
    if (newPw.length < MIN_PASSWORD_LENGTH) {
      toast(t('settings.password.tooShort', { count: MIN_PASSWORD_LENGTH }))
      return
    }
    if (newPw !== confirmPw) {
      toast(t('settings.password.mismatch'))
      return
    }
    const ok = await submit(
      '/api/auth/change-password',
      { new_password: newPw, sign_out_others: signOutOthers },
      verbFailed,
    )
    if (!ok) return
    if (!isSet) toast(t('settings.password.setDone'))
    else
      toast(
        signOutOthers
          ? t('settings.password.changedSignedOut')
          : t('settings.password.changedKept'),
      )
  }

  // Ends every other browser and app session; this one and the password stay.
  async function signOutOtherDevices() {
    setBusy(true)
    try {
      const res = await authFetch('/api/auth/sign-out-others', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      })
      toast(
        res.ok
          ? t('settings.password.signedOutOthers')
          : t('settings.password.signOutOthersFailed'),
      )
    } catch {
      toast(t('settings.password.unreachable'))
    } finally {
      setBusy(false)
    }
  }

  async function removePassword() {
    if (needsCurrent && !oldPw) {
      toast(t('settings.password.enterCurrentToRemove'))
      return
    }
    const ok = await submit('/api/auth/remove-password', {}, t('settings.password.removeFailed'))
    if (!ok) return
    setConfirmingRemove(false)
    toast(t('settings.password.removed'))
  }

  return (
    <Panel
      title={isSet ? t('settings.password.title') : t('settings.password.titleUnset')}
      sub={t('settings.password.sub')}
    >
      <div className="rd-formgrid">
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
        {needsCurrent && (
          <Field label={t('settings.password.current')}>
            <PasswordField
              className="rd-input"
              autoComplete="current-password"
              value={oldPw}
              onChange={(e) => setOldPw(e.target.value)}
            />
          </Field>
        )}
        {/* Removing needs only the current password (where it is required), never a new one. */}
        {!confirmingRemove && (
          <>
            <Field
              label={t('settings.password.new')}
              help={
                <>
                  {t('settings.password.minHelp', { count: MIN_PASSWORD_LENGTH })}
                  {isSet && !needsCurrent && <> {t('settings.password.ownBookHelp')}</>}
                  {isSet && needsCurrent && (
                    <>
                      {' '}
                      <Trans
                        k="settings.password.forgotHelp"
                        values={{ code: (c) => <code>{c}</code> }}
                      />
                    </>
                  )}
                </>
              }
            >
              <PasswordField
                className="rd-input"
                autoComplete="new-password"
                value={newPw}
                onChange={(e) => setNewPw(e.target.value)}
              />
            </Field>
            <Field label={t('settings.password.confirm')}>
              <PasswordField
                className="rd-input"
                autoComplete="new-password"
                value={confirmPw}
                onChange={(e) => setConfirmPw(e.target.value)}
              />
            </Field>
          </>
        )}
      </div>
      {isSet &&
        !confirmingRemove &&
        row(
          t('settings.password.signOutOthers'),
          t('settings.password.signOutOthersHelp'),
          <Toggle
            on={signOutOthers}
            disabled={busy}
            label={t('settings.password.signOutOthers')}
            onChange={setSignOutOthers}
          />,
        )}
      {confirmingRemove && (
        <div className="rd-help">
          {removalBlocked
            ? t('settings.password.removalBlocked')
            : t('settings.password.removeConfirm')}
        </div>
      )}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {confirmingRemove ? (
          <>
            <Btn
              variant="danger-solid"
              disabled={busy || removalBlocked}
              onClick={() => void removePassword()}
            >
              {t('settings.password.remove')}
            </Btn>
            <Btn disabled={busy} onClick={() => setConfirmingRemove(false)}>
              {t('settings.password.cancel')}
            </Btn>
          </>
        ) : (
          <>
            <Btn variant="primary" disabled={busy} onClick={() => void savePassword()}>
              {primaryLabel}
            </Btn>
            {isSet && (
              <Btn disabled={busy} onClick={() => void signOutOtherDevices()}>
                {t('settings.password.signOutOthersNow')}
              </Btn>
            )}
            {isSet && (
              <Btn disabled={busy} onClick={() => setConfirmingRemove(true)}>
                {t('settings.password.remove')}
              </Btn>
            )}
          </>
        )}
      </div>
    </Panel>
  )
}
