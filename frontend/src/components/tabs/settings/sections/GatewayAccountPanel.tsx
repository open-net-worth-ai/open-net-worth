// Settings → Security, Private Cloud only: who is signed in, the way back to the portal, and the
// two ways to sign out.
import { useState } from 'react'
import { useGatewayIdentity } from '../../../../hooks/useGatewayIdentity'
import { signOutOfGateway, type SignOutScope } from '../../../../utils/gatewaySignOut'
import { useT } from '../../../../i18n'
import { Btn, Panel, row } from '../ds'
import { ConfirmDialog } from '../../../ui/ConfirmDialog'

// The same words as utils/gatewaySignOut's SIGN_OUT_COPY, held as keys so they translate.
const SIGN_OUT_KEYS: Record<SignOutScope, { labelKey: string; titleKey: string; bodyKey: string }> =
  {
    app: {
      labelKey: 'settings.gateway.signOutApp.label',
      titleKey: 'settings.gateway.signOutApp.title',
      bodyKey: 'settings.gateway.signOutApp.body',
    },
    everywhere: {
      labelKey: 'settings.gateway.signOutEverywhere.label',
      titleKey: 'settings.gateway.signOutEverywhere.title',
      bodyKey: 'settings.gateway.signOutEverywhere.body',
    },
  }

export function GatewayAccountPanel() {
  const t = useT()
  const identity = useGatewayIdentity(true)
  const [confirming, setConfirming] = useState<SignOutScope | null>(null)
  const copy = confirming ? SIGN_OUT_KEYS[confirming] : null

  return (
    <Panel title={t('settings.gateway.title')} sub={t('settings.gateway.sub')}>
      {row(
        t('settings.gateway.signedInAs'),
        identity?.portal_url ? t('settings.gateway.portalHelp') : undefined,
        <span className="rd-gw-identity">
          {identity?.email ?? '…'}
          {identity?.portal_url && (
            <>
              {' · '}
              <a href={identity.portal_url} target="_blank" rel="noopener noreferrer">
                {t('settings.gateway.portal')}
              </a>
            </>
          )}
        </span>,
        { className: 'rd-gw-identity-row' },
      )}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <Btn onClick={() => setConfirming('app')}>{t(SIGN_OUT_KEYS.app.labelKey)}</Btn>
        <Btn variant="danger" onClick={() => setConfirming('everywhere')}>
          {t(SIGN_OUT_KEYS.everywhere.labelKey)}
        </Btn>
      </div>
      <ConfirmDialog
        data={
          copy && confirming
            ? {
                title: t(copy.titleKey),
                body: t(copy.bodyKey),
                confirmLabel: t('settings.gateway.signOut'),
                danger: true,
              }
            : null
        }
        onConfirm={() => confirming && signOutOfGateway(confirming)}
        onCancel={() => setConfirming(null)}
      />
    </Panel>
  )
}
