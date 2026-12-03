import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import {
  getBuilderRun,
  getBuilderStatus,
  startBuilderRun,
  stopBuilderRun,
  type BuilderEngineId,
  type BuilderEvent,
  type BuilderMode,
  type BuilderRun,
  type BuilderStatus,
} from '../../api/builder'
import { useBrand } from '../../brand-context'
import { FileCode, ShieldCheck, LuciusMark, Wrench } from '../../ui/icons'
import {
  Badge,
  Button,
  Cluster,
  Container,
  ErrorState,
  FormField,
  Modal,
  PageHeader,
  Panel,
  SegmentedControl,
  Select,
  Stack,
  Text,
  TabSkeleton,
  TextArea,
} from '../ui'
import { useT, type MessageKey } from '../../i18n'
import './builder.css'

type Translate = ReturnType<typeof useT>

const STARTERS: { labelKey: MessageKey; promptKey: MessageKey }[] = [
  { labelKey: 'misc.builder.starter.newLabel', promptKey: 'misc.builder.starter.newPrompt' },
  { labelKey: 'misc.builder.starter.lookLabel', promptKey: 'misc.builder.starter.lookPrompt' },
  {
    labelKey: 'misc.builder.starter.workflowLabel',
    promptKey: 'misc.builder.starter.workflowPrompt',
  },
]

const MODE_OPTIONS: { value: BuilderMode; labelKey: MessageKey }[] = [
  { value: 'plan', labelKey: 'misc.builder.mode.plan' },
  { value: 'build', labelKey: 'misc.builder.mode.build' },
]

const ACTIVE = new Set(['queued', 'running'])

function mergeEvents(current: BuilderEvent[], incoming: BuilderEvent[]): BuilderEvent[] {
  const bySequence = new Map(current.map((event) => [event.seq, event]))
  for (const event of incoming) bySequence.set(event.seq, event)
  return [...bySequence.values()].sort((a, b) => a.seq - b.seq)
}

function mergeRun(current: BuilderRun | null, incoming: BuilderRun): BuilderRun {
  return {
    ...incoming,
    events: mergeEvents(current?.events ?? [], incoming.events ?? []),
  }
}

function runLabel(t: Translate, status: BuilderRun['status']): string {
  if (status === 'succeeded') return t('misc.builder.run.finished')
  if (status === 'failed') return t('misc.builder.run.needsAttention')
  if (status === 'cancelled') return t('misc.builder.run.stopped')
  if (status === 'queued') return t('misc.builder.run.queued')
  return t('misc.builder.run.working')
}

function runTone(status: BuilderRun['status']): 'pos' | 'neg' | 'warn' | 'neutral' {
  if (status === 'succeeded') return 'pos'
  if (status === 'failed') return 'neg'
  if (status === 'cancelled') return 'warn'
  return 'neutral'
}

function eventGlyph(kind: BuilderEvent['kind']): ReactNode {
  if (kind === 'assistant') return <LuciusMark size="1em" aria-hidden="true" />
  if (kind === 'tool') return '›'
  if (kind === 'output') return '•'
  if (kind === 'error') return '!'
  return '○'
}

function reviewTitle(t: Translate, run: BuilderRun): string {
  if (run.status === 'succeeded') {
    return run.mode === 'plan'
      ? t('misc.builder.review.planReady')
      : t('misc.builder.review.changeReady')
  }
  if (run.status === 'failed') return t('misc.builder.review.failed')
  if (run.status === 'cancelled') return t('misc.builder.review.stopped')
  return t('misc.builder.review.inProgress')
}

function reviewSummary(t: Translate, run: BuilderRun): string {
  if (run.error) return run.error
  const assistantResult = [...run.events].reverse().find((event) => event.kind === 'assistant')
  if (assistantResult) return assistantResult.text
  if (run.status === 'cancelled') return t('misc.builder.review.stoppedEarly')
  return run.mode === 'plan'
    ? t('misc.builder.review.planSummary')
    : t('misc.builder.review.buildSummary')
}

export function Builder({ pollIntervalMs = 1000 }: { pollIntervalMs?: number }) {
  const t = useT()
  const brand = useBrand()
  const [status, setStatus] = useState<BuilderStatus | null>(null)
  const [loadError, setLoadError] = useState(false)
  const [engine, setEngine] = useState<BuilderEngineId>('codex')
  const [mode, setMode] = useState<BuilderMode>('plan')
  const [prompt, setPrompt] = useState('')
  const [run, setRun] = useState<BuilderRun | null>(null)
  const [actionError, setActionError] = useState('')
  const [starting, setStarting] = useState(false)
  const [stopping, setStopping] = useState(false)
  const [confirmingBuild, setConfirmingBuild] = useState(false)
  const pollAbort = useRef<AbortController | null>(null)

  const load = useCallback(async () => {
    setLoadError(false)
    try {
      const next = await getBuilderStatus()
      setStatus(next)
      const firstAvailable = next.engines.find((item) => item.installed)
      if (firstAvailable) setEngine(firstAvailable.id)
      if (next.active_run_id) {
        try {
          setRun(await getBuilderRun(next.active_run_id))
        } catch {
          // A process-local run can disappear after a server restart; readiness still works.
        }
      }
    } catch {
      setLoadError(true)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const lastSequence = run?.events.at(-1)?.seq ?? 0
  useEffect(() => {
    if (!run || !ACTIVE.has(run.status)) return
    let disposed = false
    const controller = new AbortController()
    pollAbort.current = controller
    const timer = window.setTimeout(async () => {
      try {
        const next = await getBuilderRun(run.id, lastSequence, controller.signal)
        if (!disposed) setRun((current) => mergeRun(current, next))
      } catch (error) {
        if (!disposed && !controller.signal.aborted) {
          setActionError(error instanceof Error ? error.message : t('misc.builder.error.refresh'))
        }
      }
    }, pollIntervalMs)
    return () => {
      disposed = true
      window.clearTimeout(timer)
      controller.abort()
      if (pollAbort.current === controller) pollAbort.current = null
    }
  }, [lastSequence, pollIntervalMs, run, t])

  const selectedEngine = useMemo(
    () => status?.engines.find((item) => item.id === engine) ?? null,
    [engine, status],
  )
  const hasInstalledEngine = status?.engines.some((item) => item.installed) ?? false
  const active = !!run && ACTIVE.has(run.status)
  const canStart =
    !!prompt.trim() && !!selectedEngine?.installed && !!status?.workspace_valid && !active

  async function start() {
    if (!canStart) return
    setConfirmingBuild(false)
    setStarting(true)
    setActionError('')
    try {
      const created = await startBuilderRun({ engine, mode, prompt: prompt.trim() })
      setRun(created)
    } catch (error) {
      setActionError(error instanceof Error ? error.message : t('misc.builder.error.start'))
    } finally {
      setStarting(false)
    }
  }

  function requestStart() {
    if (mode === 'build') {
      setConfirmingBuild(true)
      return
    }
    void start()
  }

  async function stop() {
    if (!run) return
    pollAbort.current?.abort()
    setStopping(true)
    setActionError('')
    try {
      const stopped = await stopBuilderRun(run.id)
      setRun((current) => mergeRun(current, stopped))
    } catch (error) {
      setActionError(error instanceof Error ? error.message : t('misc.builder.error.stop'))
    } finally {
      setStopping(false)
    }
  }

  if (loadError) {
    return (
      <Container size="default" className="builder-page">
        <ErrorState message={t('misc.builder.loadError')} onRetry={() => void load()} />
      </Container>
    )
  }
  if (!status)
    return (
      <Container size="wide" className="builder-page">
        <Stack gap="--space-6">
          <TabSkeleton variant="builder" label={t('misc.builder.checking')} />
        </Stack>
      </Container>
    )

  const appName = brand.app_name || 'Open Net Worth'
  const progressEvents =
    run?.events.filter((event) => event.kind !== 'tool' && event.kind !== 'output') ?? []
  const technicalEvents =
    run?.events.filter((event) => event.kind === 'tool' || event.kind === 'output') ?? []

  return (
    <Container size="wide" className="builder-page">
      <Stack gap="--space-6">
        <PageHeader
          title={t('misc.builder.title', { appName })}
          subtitle={t('misc.builder.subtitle')}
          actions={
            <Badge tone={status.workspace_valid ? 'pos' : 'neg'}>
              {status.workspace_valid
                ? t('misc.builder.workspaceReady')
                : t('misc.builder.workspaceUnavailable')}
            </Badge>
          }
        />

        <div className="builder-thesis">
          <div className="builder-thesis__mark" aria-hidden="true">
            <LuciusMark size={20} strokeWidth={1.5} />
          </div>
          <div className="builder-thesis__copy">
            <Text as="h2" size="2xl" weight={600}>
              {t('misc.builder.thesisTitle')}
            </Text>
            <Text as="p" size="sm" tone="muted">
              {t('misc.builder.thesisBody')}
            </Text>
          </div>
          <div
            className={`builder-rail${active ? ' builder-rail--live' : ''}`}
            aria-label={t('misc.builder.sequence')}
          >
            <span>
              <b>1</b> {t('misc.builder.step.engine')}
            </span>
            <i aria-hidden="true" />
            <span>
              <b>2</b> {t('misc.builder.step.authority')}
            </span>
            <i aria-hidden="true" />
            <span>
              <b>3</b> {t('misc.builder.step.run')}
            </span>
          </div>
        </div>

        <div className="builder-layout">
          <Stack gap="--space-5" className="builder-main">
            {!hasInstalledEngine ? (
              <Panel>
                <Stack gap="--space-5">
                  <div>
                    <Text as="h2" size="lg" weight={600}>
                      {t('misc.builder.setup.title')}
                    </Text>
                    <Text as="p" size="sm" tone="muted">
                      {t('misc.builder.setup.body')}
                    </Text>
                  </div>
                  <div className="builder-setup__engines">
                    {status.engines.map((item) => (
                      <div key={item.id} className="builder-engine">
                        <div className="builder-engine__icon" aria-hidden="true">
                          <FileCode size={18} strokeWidth={1.5} />
                        </div>
                        <div className="builder-engine__body">
                          <Text weight={600}>
                            {t('misc.builder.setup.install', { engine: item.label })}
                          </Text>
                          <Text as="p" size="sm" tone="muted">
                            {item.guidance}
                          </Text>
                        </div>
                      </div>
                    ))}
                  </div>
                  <Cluster justify="between" align="center" className="builder-submit">
                    <Text size="xs" tone="faint">
                      {t('misc.builder.setup.credentials')}
                    </Text>
                    <Button variant="primary" onClick={() => void load()}>
                      {t('misc.builder.setup.checkAgain')}
                    </Button>
                  </Cluster>
                </Stack>
              </Panel>
            ) : (
              <Panel className="builder-compose">
                <Stack gap="--space-5">
                  <div>
                    <Text as="h2" size="lg" weight={600}>
                      {t('misc.builder.compose.title')}
                    </Text>
                    <Text as="p" size="sm" tone="muted">
                      {t('misc.builder.compose.hint')}
                    </Text>
                  </div>
                  <Cluster gap="--space-2" className="builder-starters">
                    {STARTERS.map((starter) => (
                      <Button
                        key={starter.labelKey}
                        size="sm"
                        variant="ghost"
                        onClick={() => setPrompt(t(starter.promptKey))}
                        disabled={active}
                      >
                        {t(starter.labelKey)}
                      </Button>
                    ))}
                  </Cluster>
                  <FormField
                    label={t('misc.builder.compose.label', { appName })}
                    htmlFor="builder-prompt"
                  >
                    <TextArea
                      id="builder-prompt"
                      rows={7}
                      value={prompt}
                      onChange={(event) => setPrompt(event.target.value)}
                      placeholder={t('misc.builder.compose.placeholder')}
                      disabled={active}
                    />
                  </FormField>

                  <div className="builder-authority">
                    <div className="builder-authority__control">
                      <Text as="div" size="xs" tone="faint" weight={600}>
                        {t('misc.builder.authority.title')}
                      </Text>
                      <SegmentedControl
                        options={MODE_OPTIONS.map((o) => ({
                          value: o.value,
                          label: t(o.labelKey),
                        }))}
                        value={mode}
                        onChange={setMode}
                        ariaLabel={t('misc.builder.authority.aria')}
                      />
                    </div>
                    <div
                      className={`builder-authority__explain builder-authority__explain--${mode}`}
                    >
                      {mode === 'plan' ? (
                        <ShieldCheck size={18} strokeWidth={1.5} aria-hidden="true" />
                      ) : (
                        <Wrench size={18} strokeWidth={1.5} aria-hidden="true" />
                      )}
                      <Text size="sm">
                        {mode === 'plan'
                          ? t('misc.builder.authority.plan')
                          : t('misc.builder.authority.build')}
                      </Text>
                    </div>
                  </div>

                  {actionError && (
                    <Text as="p" size="sm" tone="bad">
                      {actionError}
                    </Text>
                  )}
                  <Cluster justify="between" align="center" className="builder-submit">
                    <Text size="xs" tone="faint">
                      {t('misc.builder.noRelease')}
                    </Text>
                    {active ? (
                      <Button variant="danger" onClick={() => void stop()} loading={stopping}>
                        {t('misc.builder.stopRun')}
                      </Button>
                    ) : (
                      <Button
                        variant="primary"
                        onClick={requestStart}
                        loading={starting}
                        disabled={!canStart}
                      >
                        {mode === 'plan'
                          ? t('misc.builder.planChange')
                          : t('misc.builder.buildChange')}
                      </Button>
                    )}
                  </Cluster>
                </Stack>
              </Panel>
            )}

            {run && (
              <Panel
                title={t('misc.builder.activity')}
                badge={<Badge tone={runTone(run.status)}>{runLabel(t, run.status)}</Badge>}
              >
                {!active && (
                  <div
                    className={`builder-result builder-result--${runTone(run.status)}`}
                    role="status"
                  >
                    <Text as="h2" size="lg" weight={600}>
                      {reviewTitle(t, run)}
                    </Text>
                    <Text as="p" size="sm" tone="muted">
                      {reviewSummary(t, run)}
                    </Text>
                  </div>
                )}
                {run.events.length === 0 ? (
                  <Text size="sm" tone="muted">
                    {t('misc.builder.waiting')}
                  </Text>
                ) : (
                  <>
                    {progressEvents.length > 0 && (
                      <ol className="builder-events" aria-live="polite">
                        {progressEvents.map((event) => (
                          <li
                            key={event.seq}
                            className={`builder-event builder-event--${event.kind}`}
                          >
                            <span className="builder-event__glyph" aria-hidden="true">
                              {eventGlyph(event.kind)}
                            </span>
                            <Text as="div" size="sm" className="builder-event__text">
                              {event.text}
                            </Text>
                          </li>
                        ))}
                      </ol>
                    )}
                    {technicalEvents.length > 0 && (
                      <details className="builder-technical">
                        <summary>
                          {t('misc.builder.technical', { count: technicalEvents.length })}
                        </summary>
                        <ol className="builder-events">
                          {technicalEvents.map((event) => (
                            <li
                              key={event.seq}
                              className={`builder-event builder-event--${event.kind}`}
                            >
                              <span className="builder-event__glyph" aria-hidden="true">
                                {eventGlyph(event.kind)}
                              </span>
                              <Text as="div" size="sm" className="builder-event__text">
                                {event.text}
                              </Text>
                            </li>
                          ))}
                        </ol>
                      </details>
                    )}
                  </>
                )}
              </Panel>
            )}
          </Stack>

          <Stack gap="--space-5" className="builder-side">
            {hasInstalledEngine && (
              <Panel
                title={t('misc.builder.engine.title')}
                subtitle={t('misc.builder.engine.subtitle')}
              >
                <Stack gap="--space-4">
                  <FormField label={t('misc.builder.engine.label')} htmlFor="builder-engine">
                    <Select
                      id="builder-engine"
                      value={engine}
                      onChange={(event) => setEngine(event.target.value as BuilderEngineId)}
                      disabled={active}
                      options={status.engines.map((item) => ({
                        value: item.id,
                        label: item.installed
                          ? item.label
                          : t('misc.builder.engine.optionNotInstalled', { engine: item.label }),
                        disabled: !item.installed,
                      }))}
                    />
                  </FormField>
                  <Stack gap="--space-3">
                    {status.engines.map((item) => (
                      <div
                        key={item.id}
                        className={`builder-engine${item.id === engine ? ' builder-engine--selected' : ''}`}
                      >
                        <div className="builder-engine__icon" aria-hidden="true">
                          <FileCode size={18} strokeWidth={1.5} />
                        </div>
                        <div className="builder-engine__body">
                          <Cluster justify="between" align="center">
                            <Text weight={600}>{item.label}</Text>
                            <Badge tone={item.installed ? 'pos' : 'muted'}>
                              {item.installed
                                ? t('misc.builder.engine.ready')
                                : t('misc.builder.engine.notInstalled')}
                            </Badge>
                          </Cluster>
                          {item.installed ? (
                            <Text as="div" size="xs" tone="faint" className="builder-mono">
                              {item.version || item.command}
                            </Text>
                          ) : (
                            <Text as="p" size="xs" tone="muted">
                              {item.guidance}
                            </Text>
                          )}
                          {item.installed && (
                            <Text as="div" size="xs" tone="faint">
                              {item.build_is_sandboxed
                                ? t('misc.builder.engine.sandboxed')
                                : t('misc.builder.engine.claudePermissions')}
                            </Text>
                          )}
                        </div>
                      </div>
                    ))}
                  </Stack>
                </Stack>
              </Panel>
            )}

            <Panel
              title={t('misc.builder.workspace.title')}
              subtitle={t('misc.builder.workspace.subtitle')}
            >
              <div className="builder-workspace">
                <span className="builder-workspace__dot" aria-hidden="true" />
                <Text size="sm" className="builder-mono">
                  {status.workspace}
                </Text>
              </div>
              {status.error && (
                <Text as="p" size="sm" tone="bad">
                  {status.error}
                </Text>
              )}
            </Panel>

            {run && run.workspace_changes.length > 0 && (
              <Panel
                title={t('misc.builder.changes.title')}
                subtitle={t('misc.builder.changes.subtitle')}
              >
                <ul className="builder-changes">
                  {run.workspace_changes.map((change) => (
                    <li key={change}>
                      <Text size="xs" className="builder-mono">
                        {change}
                      </Text>
                    </li>
                  ))}
                </ul>
              </Panel>
            )}
          </Stack>
        </div>

        <Modal
          open={confirmingBuild}
          onClose={() => setConfirmingBuild(false)}
          size="sm"
          title={t('misc.builder.confirm.title', {
            engine: selectedEngine?.label ?? t('misc.builder.confirm.thisEngine'),
            appName,
          })}
          footer={
            <Cluster justify="end" gap="--space-2">
              <Button variant="ghost" onClick={() => setConfirmingBuild(false)}>
                {t('misc.builder.confirm.back')}
              </Button>
              <Button variant="primary" onClick={() => void start()} loading={starting}>
                {t('misc.builder.confirm.start')}
              </Button>
            </Cluster>
          }
        >
          <Stack gap="--space-4">
            <Text as="p" size="sm" tone="muted">
              {t('misc.builder.confirm.body')}
            </Text>
            <div className="builder-confirm-boundary">
              <Text as="div" size="xs" tone="faint" weight={600}>
                {t('misc.builder.confirm.fixedWorkspace')}
              </Text>
              <Text as="div" size="sm" className="builder-mono">
                {status.workspace}
              </Text>
              <Text as="p" size="sm">
                {t('misc.builder.confirm.noRelease')}
              </Text>
            </div>
          </Stack>
        </Modal>
      </Stack>
    </Container>
  )
}
