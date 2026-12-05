// A built-in Automation (seeded on a fresh install, or a connector's sync) is stored with its
// template's ENGLISH name and description. Shown as stored, a Russian screen listed "Daily
// briefing". While the text is still the template's own, show the template's translation; a name
// the person wrote themselves is shown as they wrote it.
import type { Automation } from '../../../api/automations'
import { LOCALES, type MessageKey } from '../../../i18n'

type Translate = (key: MessageKey) => string

function templateKey(automation: Automation): string | null {
  const key = automation.provenance?.system_key
  if (typeof key !== 'string' || !key) return null
  return key.startsWith('default:') ? key.slice('default:'.length) : key
}

function shown(
  automation: Automation,
  field: 'name' | 'description',
  stored: string,
  t: Translate,
): string {
  const key = templateKey(automation)
  if (!key) return stored
  const messageKey = `automations.templates.${key}.${field}`
  const english = (LOCALES.en.messages as Record<string, string>)[messageKey]
  return english !== undefined && english === stored.trim() ? t(messageKey) : stored
}

export function automationName(automation: Automation, t: Translate): string {
  return shown(automation, 'name', automation.name, t)
}

export function automationDescription(automation: Automation, t: Translate): string {
  return shown(automation, 'description', automation.description, t)
}
