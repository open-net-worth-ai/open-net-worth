import { useT } from '../../../i18n'
import { Button, FormField, TextArea } from '../../ui'

// A certificate the person trusts for their own Actual server: self-signed, or from a private
// authority. Pasted as text; a saved one shows by its fingerprint. Trusting it adds to the normal
// checks for this server only, and a new address drops it, as it does the sign-in.

const BEGIN = '-----BEGIN CERTIFICATE-----'

export function certLooksRight(text: string) {
  const t = text.trim()
  return !t || (t.startsWith(BEGIN) && t.includes('-----END CERTIFICATE-----'))
}

export function ActualCertField(props: {
  value: string
  onChange: (value: string) => void
  fingerprints: string[]
  moved: boolean
  clearing: boolean
  onClear: (clear: boolean) => void
}) {
  const t = useT()
  const { value, fingerprints, moved, clearing } = props
  const saved = fingerprints.length > 0 && !moved && !clearing
  const valid = certLooksRight(value)
  return (
    <FormField
      label={t('connectors.actualCertField.label')}
      htmlFor="conn-actual-cert"
      help={
        moved && fingerprints.length > 0 ? (
          t('connectors.actualCertField.moved')
        ) : clearing ? (
          <>
            {t('connectors.actualCertField.removedOnSave')}{' '}
            <Button size="sm" variant="ghost" onClick={() => props.onClear(false)}>
              {t('connectors.actualCertField.keepIt')}
            </Button>
          </>
        ) : saved ? (
          <>
            {t('connectors.actualCertField.trusted', { fingerprints: fingerprints.join(', ') })}{' '}
            <Button size="sm" variant="ghost" onClick={() => props.onClear(true)}>
              {t('connectors.common.remove')}
            </Button>
          </>
        ) : (
          t('connectors.actualCertField.help')
        )
      }
      error={valid ? undefined : t('connectors.actualCertField.invalid', { begin: BEGIN })}
    >
      <TextArea
        id="conn-actual-cert"
        mono
        rows={2}
        value={value}
        placeholder={saved ? '••••••••' : BEGIN}
        autoComplete="off"
        spellCheck={false}
        autoCapitalize="none"
        invalid={!valid}
        onChange={(e) => {
          props.onChange(e.target.value)
          if (e.target.value.trim()) props.onClear(false)
        }}
      />
    </FormField>
  )
}
