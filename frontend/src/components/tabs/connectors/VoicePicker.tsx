import { useState } from 'react'
import { FormField, Select, type SelectProps, TextField } from '../../ui'
import { OTHER_VOICE, speakerChoice, speakerOptions, voiceLibrary } from './voiceOptions'
import { ChevronDown } from '../../../ui/icons'
import { useT } from '../../../i18n'
import { Trans } from '../../../i18n/Trans'

/** A select with the model picker's own chevron beside it, so every field here reads as one kind
 *  of dropdown — the browser's chevron next to the picker's looked like two (owner, 2026-11-03). */
export function FieldSelect(props: SelectProps) {
  return (
    <div className="vc-select-wrap">
      <Select {...props} className="vc-select" />
      <ChevronDown size={14} className="vc-select-chev" aria-hidden="true" />
    </div>
  )
}

/** Who speaks on this model. The menu names what LiveKit's docs name; the box takes the rest of a
 *  provider's library. Render it with `key={model}`: a new model starts from its own menu. */
export function VoicePicker({
  model,
  voiceId,
  onChange,
}: {
  model: string
  voiceId: string
  onChange: (voiceId: string) => void
}) {
  // Choosing "another voice" clears the id, which alone would read as the default again.
  const t = useT()
  const [typing, setTyping] = useState(false)
  const choice = speakerChoice(model, voiceId, typing)
  const library = voiceLibrary(model)

  const pick = (value: string) => {
    setTyping(value === OTHER_VOICE)
    onChange(value === OTHER_VOICE ? '' : value)
  }

  return (
    <>
      <FormField label={t('connectors.voicePicker.voice')} htmlFor="conn-voice-voice">
        <FieldSelect
          id="conn-voice-voice"
          value={choice}
          options={speakerOptions(model, t)}
          onChange={(e) => pick(e.target.value)}
        />
      </FormField>
      {choice === OTHER_VOICE && (
        <FormField
          label={t('connectors.voicePicker.voiceId')}
          htmlFor="conn-voice-voice-id"
          help={
            library ? (
              <Trans
                k="connectors.voicePicker.libraryHelp"
                values={{
                  name: library.name,
                  link: (c) => (
                    <a href={library.url} target="_blank" rel="noreferrer">
                      {c}
                    </a>
                  ),
                }}
              />
            ) : (
              t('connectors.voicePicker.providerHelp')
            )
          }
        >
          <TextField
            id="conn-voice-voice-id"
            value={voiceId}
            onChange={(e) => onChange(e.target.value)}
          />
        </FormField>
      )}
    </>
  )
}
