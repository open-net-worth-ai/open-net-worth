import type {
  ClaudeSkillMetadata,
  OpenAISkillDependency,
  OpenAISkillMetadata,
} from '../../types/skills'
import {
  Button,
  Checkbox,
  FormField,
  Grid,
  Panel,
  SegmentedControl,
  Select,
  Stack,
  Text,
  TextArea,
  TextField,
} from '../ui'
import { useT } from '../../i18n'

export type SkillEditorSection = 'instructions' | 'claude' | 'openai'

type InvocationMode = 'both' | 'manual' | 'model'

function invocationMode(claude: ClaudeSkillMetadata): InvocationMode {
  if (claude.disable_model_invocation) return 'manual'
  if (claude.user_invocable === false) return 'model'
  return 'both'
}

function lines(value: string[] | undefined): string {
  return (value ?? []).join('\n')
}

function parseLines(value: string): string[] {
  return value
    .split('\n')
    .map((item) => item.trim())
    .filter(Boolean)
}

export function ClaudeCompatibilityFields({
  value,
  onChange,
}: {
  value: ClaudeSkillMetadata
  onChange: (next: ClaudeSkillMetadata) => void
}) {
  const t = useT()
  const patch = (changes: Partial<ClaudeSkillMetadata>) => onChange({ ...value, ...changes })
  const mode = invocationMode(value)

  return (
    <Stack gap="--space-5">
      <Text tone="muted" size="sm">
        {t('skills.claude.intro')}
      </Text>
      <Panel title={t('skills.compat.invocation')} className="skill-compat-panel">
        <Stack gap="--space-4">
          <SegmentedControl
            ariaLabel={t('skills.claude.invocationAria')}
            value={mode}
            options={[
              { value: 'both', label: t('skills.claude.invocationBoth') },
              { value: 'manual', label: t('skills.claude.invocationManual') },
              { value: 'model', label: t('skills.claude.invocationModel') },
            ]}
            onChange={(next) =>
              patch({
                disable_model_invocation: next === 'manual',
                user_invocable: next !== 'model',
              })
            }
          />
          <FormField htmlFor="skill-when-to-use" label={t('skills.claude.whenToUse')}>
            <TextArea
              id="skill-when-to-use"
              rows={3}
              value={value.when_to_use ?? ''}
              placeholder={t('skills.claude.whenToUsePlaceholder')}
              onChange={(event) => patch({ when_to_use: event.target.value })}
            />
          </FormField>
          <Grid min={260} gap="--space-4">
            <FormField
              htmlFor="skill-argument-hint"
              label={t('skills.claude.argumentHint')}
              help={t('skills.claude.argumentHintHelp')}
            >
              <TextField
                id="skill-argument-hint"
                value={value.argument_hint ?? ''}
                placeholder="[account] [date-range]" // i18n-ignore
                onChange={(event) => patch({ argument_hint: event.target.value })}
              />
            </FormField>
            <FormField
              htmlFor="skill-named-arguments"
              label={t('skills.claude.namedArguments')}
              help={t('skills.claude.namedArgumentsHelp')}
            >
              <TextField
                id="skill-named-arguments"
                value={(value.arguments ?? []).join(' ')}
                placeholder="account date_range" // i18n-ignore
                onChange={(event) =>
                  patch({ arguments: event.target.value.split(/\s+/).filter(Boolean) })
                }
              />
            </FormField>
          </Grid>
        </Stack>
      </Panel>

      <Grid min={300} gap="--space-4">
        <Panel title={t('skills.claude.execution')} className="skill-compat-panel">
          <Stack gap="--space-4">
            <FormField htmlFor="skill-claude-model" label={t('skills.claude.model')}>
              <TextField
                id="skill-claude-model"
                value={value.model ?? ''}
                placeholder="inherit"
                onChange={(event) => patch({ model: event.target.value })}
              />
            </FormField>
            <FormField htmlFor="skill-claude-effort" label={t('skills.claude.effort')}>
              <Select
                id="skill-claude-effort"
                value={value.effort ?? ''}
                options={[
                  { value: '', label: t('skills.claude.effortInherit') },
                  { value: 'low', label: t('skills.claude.effortLow') },
                  { value: 'medium', label: t('skills.claude.effortMedium') },
                  { value: 'high', label: t('skills.claude.effortHigh') },
                  { value: 'xhigh', label: t('skills.claude.effortXhigh') },
                  { value: 'max', label: t('skills.claude.effortMax') },
                ]}
                onChange={(event) => patch({ effort: event.target.value })}
              />
            </FormField>
            <FormField htmlFor="skill-claude-context" label={t('skills.claude.context')}>
              <Select
                id="skill-claude-context"
                value={value.context ?? ''}
                options={[
                  { value: '', label: t('skills.claude.contextInline') },
                  { value: 'fork', label: t('skills.claude.contextFork') },
                ]}
                onChange={(event) => patch({ context: event.target.value })}
              />
            </FormField>
            {value.context === 'fork' && (
              <>
                <FormField htmlFor="skill-claude-agent" label={t('skills.claude.agent')}>
                  <TextField
                    id="skill-claude-agent"
                    value={value.agent ?? ''}
                    placeholder="general-purpose"
                    onChange={(event) => patch({ agent: event.target.value })}
                  />
                </FormField>
                <Checkbox
                  id="skill-claude-background"
                  label={t('skills.claude.background')}
                  checked={value.background !== false}
                  onChange={(event) => patch({ background: event.target.checked })}
                />
              </>
            )}
          </Stack>
        </Panel>

        <Panel title={t('skills.claude.environment')} className="skill-compat-panel">
          <Stack gap="--space-4">
            <FormField
              htmlFor="skill-claude-paths"
              label={t('skills.claude.paths')}
              help={t('skills.claude.pathsHelp')}
            >
              <TextArea
                id="skill-claude-paths"
                rows={4}
                value={lines(value.paths)}
                placeholder={'backend/**\ntests/**'} // i18n-ignore
                onChange={(event) => patch({ paths: parseLines(event.target.value) })}
              />
            </FormField>
            <FormField htmlFor="skill-claude-shell" label={t('skills.claude.shell')}>
              <Select
                id="skill-claude-shell"
                value={value.shell ?? ''}
                options={[
                  { value: '', label: t('skills.claude.shellDefault') },
                  { value: 'bash', label: 'Bash' }, // i18n-ignore
                  { value: 'powershell', label: 'PowerShell' }, // i18n-ignore
                ]}
                onChange={(event) => patch({ shell: event.target.value })}
              />
            </FormField>
            <Text tone="faint" size="xs">
              {t('skills.claude.shellNote')}
            </Text>
          </Stack>
        </Panel>
      </Grid>
    </Stack>
  )
}

function dependencyPatch(
  rows: OpenAISkillDependency[],
  index: number,
  patch: Partial<OpenAISkillDependency>,
): OpenAISkillDependency[] {
  return rows.map((row, rowIndex) => (rowIndex === index ? { ...row, ...patch } : row))
}

export function OpenAICompatibilityFields({
  value,
  onChange,
}: {
  value: OpenAISkillMetadata
  onChange: (next: OpenAISkillMetadata) => void
}) {
  const t = useT()
  const ui = value.interface ?? {}
  const dependencies = value.dependencies?.tools ?? []
  const setInterface = (patch: Record<string, string>) =>
    onChange({ ...value, interface: { ...ui, ...patch } })
  const setDependencies = (tools: OpenAISkillDependency[]) =>
    onChange({
      ...value,
      dependencies: { ...(value.dependencies ?? {}), tools },
    })

  return (
    <Stack gap="--space-5">
      <Panel title={t('skills.compat.invocation')} className="skill-compat-panel">
        <Checkbox
          id="skill-openai-implicit"
          label={t('skills.openai.implicit')}
          description={t('skills.openai.implicitHelp')}
          checked={value.policy?.allow_implicit_invocation !== false}
          onChange={(event) =>
            onChange({
              ...value,
              policy: { ...(value.policy ?? {}), allow_implicit_invocation: event.target.checked },
            })
          }
        />
      </Panel>

      <Panel title={t('skills.openai.interface')} className="skill-compat-panel">
        <Grid min={260} gap="--space-4">
          <FormField htmlFor="skill-openai-display-name" label={t('skills.openai.displayName')}>
            <TextField
              id="skill-openai-display-name"
              value={String(ui.display_name ?? '')}
              onChange={(event) => setInterface({ display_name: event.target.value })}
            />
          </FormField>
          <FormField
            htmlFor="skill-openai-short-description"
            label={t('skills.openai.shortDescription')}
          >
            <TextField
              id="skill-openai-short-description"
              value={String(ui.short_description ?? '')}
              onChange={(event) => setInterface({ short_description: event.target.value })}
            />
          </FormField>
          <FormField htmlFor="skill-openai-icon-small" label={t('skills.openai.iconSmall')}>
            <TextField
              id="skill-openai-icon-small"
              value={String(ui.icon_small ?? '')}
              placeholder="./assets/icon.svg"
              onChange={(event) => setInterface({ icon_small: event.target.value })}
            />
          </FormField>
          <FormField htmlFor="skill-openai-icon-large" label={t('skills.openai.iconLarge')}>
            <TextField
              id="skill-openai-icon-large"
              value={String(ui.icon_large ?? '')}
              placeholder="./assets/logo.png"
              onChange={(event) => setInterface({ icon_large: event.target.value })}
            />
          </FormField>
          <FormField htmlFor="skill-openai-brand-color" label={t('skills.openai.brandColor')}>
            <TextField
              id="skill-openai-brand-color"
              value={String(ui.brand_color ?? '')}
              placeholder="#3B82F6"
              onChange={(event) => setInterface({ brand_color: event.target.value })}
            />
          </FormField>
        </Grid>
        <FormField htmlFor="skill-openai-default-prompt" label={t('skills.openai.defaultPrompt')}>
          <TextArea
            id="skill-openai-default-prompt"
            rows={3}
            value={String(ui.default_prompt ?? '')}
            onChange={(event) => setInterface({ default_prompt: event.target.value })}
          />
        </FormField>
      </Panel>

      <Panel
        title={t('skills.openai.dependencies')}
        actions={
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setDependencies([...dependencies, { type: 'mcp', value: '' }])}
          >
            {t('skills.openai.addDependency')}
          </Button>
        }
        className="skill-compat-panel"
      >
        <Text tone="muted" size="xs">
          {t('skills.openai.dependenciesNote')}
        </Text>
        {dependencies.length === 0 ? (
          <Text tone="faint" size="sm">
            {t('skills.openai.noDependencies')}
          </Text>
        ) : (
          <Stack gap="--space-4">
            {dependencies.map((dependency, index) => (
              <div className="skill-dependency-row" key={index}>
                <Grid min={190} gap="--space-3">
                  <FormField
                    htmlFor={`skill-dependency-type-${index}`}
                    label={t('skills.openai.type')}
                  >
                    <TextField
                      id={`skill-dependency-type-${index}`}
                      value={dependency.type}
                      onChange={(event) =>
                        setDependencies(
                          dependencyPatch(dependencies, index, { type: event.target.value }),
                        )
                      }
                    />
                  </FormField>
                  <FormField
                    htmlFor={`skill-dependency-value-${index}`}
                    label={t('skills.openai.identifier')}
                  >
                    <TextField
                      id={`skill-dependency-value-${index}`}
                      value={dependency.value}
                      onChange={(event) =>
                        setDependencies(
                          dependencyPatch(dependencies, index, { value: event.target.value }),
                        )
                      }
                    />
                  </FormField>
                  <FormField
                    htmlFor={`skill-dependency-description-${index}`}
                    label={t('skills.editor.description')}
                  >
                    <TextField
                      id={`skill-dependency-description-${index}`}
                      value={dependency.description ?? ''}
                      onChange={(event) =>
                        setDependencies(
                          dependencyPatch(dependencies, index, {
                            description: event.target.value,
                          }),
                        )
                      }
                    />
                  </FormField>
                  <FormField
                    htmlFor={`skill-dependency-transport-${index}`}
                    label={t('skills.openai.transport')}
                  >
                    <TextField
                      id={`skill-dependency-transport-${index}`}
                      value={dependency.transport ?? ''}
                      placeholder="streamable_http"
                      onChange={(event) =>
                        setDependencies(
                          dependencyPatch(dependencies, index, { transport: event.target.value }),
                        )
                      }
                    />
                  </FormField>
                  <FormField htmlFor={`skill-dependency-url-${index}`} label="URL">
                    <TextField
                      id={`skill-dependency-url-${index}`}
                      value={dependency.url ?? ''}
                      onChange={(event) =>
                        setDependencies(
                          dependencyPatch(dependencies, index, { url: event.target.value }),
                        )
                      }
                    />
                  </FormField>
                </Grid>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    setDependencies(dependencies.filter((_row, rowIndex) => rowIndex !== index))
                  }
                >
                  {t('skills.openai.remove')}
                </Button>
              </div>
            ))}
          </Stack>
        )}
      </Panel>
    </Stack>
  )
}
