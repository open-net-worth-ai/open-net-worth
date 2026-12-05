// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import type { Automation } from '../../../api/automations'
import { setLocalePreference, t } from '../../../i18n'
import { automationDescription, automationName } from './automationDisplay'

const auto = (over: Partial<Automation>): Automation =>
  ({
    name: 'Daily briefing',
    description: "A short, friendly update on yesterday's money and investments.",
    provenance: { system_key: 'default:daily-briefing' },
    ...over,
  }) as Automation

afterEach(() => setLocalePreference('system'))

describe('built-in Automation names', () => {
  it('shows a seeded Automation in the screen language', () => {
    setLocalePreference('ru')
    expect(automationName(auto({}), t)).toBe(t('automations.templates.daily-briefing.name'))
    expect(automationName(auto({}), t)).not.toBe('Daily briefing')
    expect(automationDescription(auto({}), t)).toBe(
      t('automations.templates.daily-briefing.description'),
    )
  })

  it('keeps a name the person wrote themselves', () => {
    setLocalePreference('ru')
    expect(automationName(auto({ name: 'My morning note' }), t)).toBe('My morning note')
  })

  it('leaves an Automation with no template as stored', () => {
    setLocalePreference('de')
    const own = auto({ provenance: {} })
    expect(automationName(own, t)).toBe('Daily briefing')
  })

  it('translates a connector sync, whose key has no prefix', () => {
    setLocalePreference('de')
    const sync = auto({
      name: 'Sync YNAB',
      description: '',
      provenance: { system_key: 'sync_ynab' },
    })
    expect(automationName(sync, t)).toBe(t('automations.templates.sync_ynab.name'))
  })
})
