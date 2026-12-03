import { t, translate, type MessageKey } from '../i18n'

/** A label map whose values are translated when READ (at render), never frozen at module
 *  load: each entry is a getter over its message key. Lets an exported `Record<string, string>`
 *  keep its shape for every caller while following the interface language. */
export function translatedRecord<K extends string>(keys: Record<K, MessageKey>): Record<K, string> {
  const out = {} as Record<K, string>
  for (const k of Object.keys(keys) as K[]) {
    Object.defineProperty(out, k, { get: () => t(keys[k]), enumerable: true })
  }
  return out
}

/** The same map, always in English: for text Lucius reads (screen facts, prompts), which stays
 *  English whatever the interface language. */
export function englishRecord<K extends string>(keys: Record<K, MessageKey>): Record<K, string> {
  const out = {} as Record<K, string>
  for (const k of Object.keys(keys) as K[]) out[k] = translate('en', keys[k])
  return out
}
