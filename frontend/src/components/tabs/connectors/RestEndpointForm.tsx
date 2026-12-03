import { useT } from '../../../i18n'
import { Checkbox } from '../../ui'
import { Trash2 } from '../../../ui/icons'
import { Icons } from './icons'
import { Btn } from './primitives'
import { RestField } from './restFormParts'
import { REST_METHODS } from './restApi'
import type { RestEndpoint, RestMethod, RestParam, RestParamPlace } from './restApi'

// One endpoint of a REST API, open for editing inside the endpoint list: its method and path,
// what it is for, and its parameters (which become the tool's arguments). In the connectors
// screen's own form language, like the rest of the form (./restFormParts).

const PLACES: { value: RestParamPlace; labelKey: string }[] = [
  { value: 'query', labelKey: 'connectors.restEndpointForm.placeQuery' },
  { value: 'path', labelKey: 'connectors.restEndpointForm.placePath' },
  { value: 'body', labelKey: 'connectors.restEndpointForm.placeBody' },
]

function newParam(): RestParam {
  return { name: '', in: 'query', required: false, description: '' }
}

interface ParamRowProps {
  id: string
  param: RestParam
  onChange: (next: RestParam) => void
  onRemove: () => void
}

function ParamRow({ id, param, onChange, onRemove }: ParamRowProps) {
  const t = useT()
  return (
    <div className="rest-param-row">
      <input
        className="rd-input"
        aria-label={t('connectors.restEndpointForm.paramName')}
        placeholder={t('connectors.restEndpointForm.paramNamePlaceholder')}
        value={param.name}
        onChange={(e) => onChange({ ...param, name: e.target.value })}
      />
      <select
        className="rd-select"
        aria-label={t('connectors.restEndpointForm.paramPlace')}
        value={param.in}
        onChange={(e) => onChange({ ...param, in: e.target.value as RestParamPlace })}
      >
        {PLACES.map((p) => (
          <option key={p.value} value={p.value}>
            {t(p.labelKey)}
          </option>
        ))}
      </select>
      <input
        className="rd-input"
        aria-label={t('connectors.restEndpointForm.paramMeaning')}
        placeholder={t('connectors.restEndpointForm.paramMeaningPlaceholder')}
        value={param.description}
        onChange={(e) => onChange({ ...param, description: e.target.value })}
      />
      <Checkbox
        id={`${id}-req`}
        label={t('connectors.restEndpointForm.required')}
        checked={param.required}
        onChange={(e) => onChange({ ...param, required: e.target.checked })}
      />
      <button
        type="button"
        className="rest-ep-icon rest-ep-icon--remove"
        title={t('connectors.common.remove')}
        aria-label={t('connectors.restEndpointForm.removeParam')}
        onClick={onRemove}
      >
        <Trash2 size={15} aria-hidden />
      </button>
    </div>
  )
}

interface EndpointFormProps {
  id: string
  endpoint: RestEndpoint
  onChange: (next: RestEndpoint) => void
  /** Take this endpoint off the list (the list asks first). */
  onRemove: () => void
  onDone: () => void
}

export function EndpointForm({ id, endpoint, onChange, onRemove, onDone }: EndpointFormProps) {
  const t = useT()
  const setParam = (i: number, next: RestParam) =>
    onChange({ ...endpoint, params: endpoint.params.map((p, j) => (j === i ? next : p)) })
  return (
    <div className="rest-ep-form">
      <div className="rest-ep-line">
        <select
          className={`rd-select rest-method-select rest-method--${endpoint.method.toLowerCase()}`}
          aria-label={t('connectors.restEndpointForm.method')}
          value={endpoint.method}
          onChange={(e) => onChange({ ...endpoint, method: e.target.value as RestMethod })}
        >
          {REST_METHODS.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
        <input
          className="rd-input rest-path"
          aria-label={t('connectors.restEndpointForm.path')}
          placeholder="/accounts/{account_id}/transactions"
          value={endpoint.path}
          autoFocus={!endpoint.path}
          onChange={(e) => onChange({ ...endpoint, path: e.target.value })}
        />
      </div>
      <RestField
        label={t('connectors.restEndpointForm.description')}
        htmlFor={`${id}-desc`}
        full={false}
        help={t('connectors.restEndpointForm.descriptionHelp')}
      >
        <input
          id={`${id}-desc`}
          className="rd-input"
          placeholder={t('connectors.restEndpointForm.descriptionPlaceholder')}
          value={endpoint.description}
          onChange={(e) => onChange({ ...endpoint, description: e.target.value })}
        />
      </RestField>
      {endpoint.params.length > 0 && (
        <div className="rd-field">
          <span className="rd-label">{t('connectors.restEndpointForm.parameters')}</span>
          {endpoint.params.map((param, i) => (
            <ParamRow
              key={i}
              id={`${id}-p${i}`}
              param={param}
              onChange={(next) => setParam(i, next)}
              onRemove={() =>
                onChange({ ...endpoint, params: endpoint.params.filter((_, j) => j !== i) })
              }
            />
          ))}
        </div>
      )}
      <div className="rest-inline rest-inline--apart">
        <Btn
          variant="ghost"
          onClick={() => onChange({ ...endpoint, params: [...endpoint.params, newParam()] })}
        >
          <Icons.plus /> {t('connectors.restEndpointForm.addParam')}
        </Btn>
        <span className="rest-inline">
          <Btn variant="ghost" onClick={onRemove}>
            {t('connectors.restEndpointForm.removeEndpoint')}
          </Btn>
          <Btn onClick={onDone}>{t('connectors.common.done')}</Btn>
        </span>
      </div>
    </div>
  )
}
