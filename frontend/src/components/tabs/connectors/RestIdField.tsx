// A REST API's id, in its form: shown under the Name field while the name is typed, and typed
// directly when the owner asks. It names the API's tools (`rest__<id>__…`) and the permissions
// set for them, so it is chosen once, before the first save, and never changes.

import type { ReactNode } from 'react'
import { useT } from '../../../i18n'
import { Trans } from '../../../i18n/Trans'
import { RestField } from './restFormParts'
import { cleanRestId, restIdFromName } from './restApi'
import type { RestApiDraft } from './restApi'

interface IdHelpProps {
  draft: RestApiDraft
  onCustomize: () => void
}

/** The API's id, under its name: it is made from the name on the first save and never changes,
 *  so it is shown while the name is still being typed and the choice is still open. */
const idCode = (c: ReactNode) => <code className="rest-path">{c}</code>

export function IdHelp({ draft, onCustomize }: IdHelpProps) {
  const t = useT()
  if (draft.id) {
    return <Trans k="connectors.restIdField.savedId" values={{ id: draft.id, code: idCode }} />
  }
  const id = restIdFromName(draft.name)
  return (
    <>
      {id ? (
        <Trans k="connectors.restIdField.newId" values={{ id, code: idCode }} />
      ) : (
        t('connectors.restIdField.fromName')
      )}{' '}
      {t('connectors.restIdField.idRule')}{' '}
      <button type="button" className="rest-id-link" onClick={onCustomize}>
        {t('connectors.restIdField.changeId')}
      </button>
    </>
  )
}

interface IdFieldProps {
  value: string
  onChange: (next: string) => void
  onUseName: () => void
}

/** The id, typed by the owner instead of taken from the name. Offered only before the first
 *  save: it is their one chance to choose it. */
export function IdField({ value, onChange, onUseName }: IdFieldProps) {
  const t = useT()
  return (
    <RestField
      label={t('connectors.restIdField.label')}
      htmlFor="rest-id"
      required
      help={
        <>
          {t('connectors.restIdField.fieldHelp')} {t('connectors.restIdField.idRule')}{' '}
          <button type="button" className="rest-id-link" onClick={onUseName}>
            {t('connectors.restIdField.useName')}
          </button>
        </>
      }
    >
      <input
        id="rest-id"
        className="rd-input rest-path"
        placeholder="my_bank"
        value={value}
        autoFocus
        spellCheck={false}
        autoCapitalize="none"
        onChange={(e) => onChange(cleanRestId(e.target.value))}
      />
    </RestField>
  )
}
