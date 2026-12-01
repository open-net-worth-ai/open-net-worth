// @vitest-environment node
//
// A new install starts with the Recommended templates ON: the backend seeds them from
// `default_automations.json`, which cannot import this file. This fails when the two drift —
// edit both together.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { RECOMMENDED_TEMPLATES } from './automationTemplates'

const SPECS = resolve(process.cwd(), '../backend/services/automations/default_automations.json')

const FIELDS = [
  'key',
  'name',
  'description',
  'instructions',
  'trigger',
  'permission_mode',
  'always_allowed',
] as const

describe('default Automations', () => {
  it('are exactly the Recommended templates', () => {
    const specs = JSON.parse(readFileSync(SPECS, 'utf8')) as Record<string, unknown>[]
    const fromTemplates = RECOMMENDED_TEMPLATES.map((template) =>
      Object.fromEntries(FIELDS.map((field) => [field, template[field]])),
    )
    expect(specs).toEqual(fromTemplates)
  })
})
