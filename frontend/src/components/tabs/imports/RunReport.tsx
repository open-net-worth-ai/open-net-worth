import { useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import {
  Badge,
  Button,
  Cluster,
  ErrorState,
  Meter,
  Modal,
  Panel,
  Skeleton,
  Stack,
  SummaryBar,
  Text,
} from '../../ui'
import { useT } from '../../../i18n'
import { fTime } from '../../../utils/format'
import { appForProvider, type BudgetAppInfo } from '../automations/datasync/budgetApps'
import { ProblemList, ResultsTable, VerificationBody } from './ReportTables'
import { planNoun } from './planWord'
import { SyncSections } from './SyncReport'
import {
  KIND_LABEL,
  STATUS_LABEL,
  STATUS_TONE,
  formatDuration,
  formatWhen,
  runTitle,
  setArchived,
  useRun,
  type Preview,
  type RunRecord,
} from './runs'

const BOOK_STATE_LABEL: Record<NonNullable<RunRecord['book_state']>, string> = {
  fresh: 'imports.report.bookFresh',
  rerun: 'imports.report.bookRerun',
  foreign: 'imports.report.bookForeign',
}

const titled = (word: string) => `${word[0]!.toUpperCase()}${word.slice(1)}`

// One run, opened as a page. A running run polls and fills in as it goes; a failed or
// interrupted one shows everything it captured before it stopped.
/** Everything under a run's header: its facts, outcome, problems, sections and log. */
function RunReportBody({ r }: { r: RunRecord }) {
  const t = useT()
  const app = appForProvider(r.provider)
  return (
    <>
      <SummaryBar
        cards={[
          { label: t('imports.report.kind'), value: KIND_LABEL[r.kind] },
          {
            label: t('imports.report.trigger'),
            value:
              r.trigger === 'scheduled'
                ? t('imports.report.scheduled')
                : t('imports.report.manual'),
          },
          { label: t('imports.report.started'), value: formatWhen(r.started_at) },
          { label: t('imports.report.duration'), value: formatDuration(r) },
          { label: titled(planNoun(t, app)), value: r.plan_name || r.plan_id },
          ...(app.showsRequests && r.kind === 'sync' && r.requests_used != null
            ? [
                {
                  label: t('imports.report.requests', { name: app.name }),
                  value: String(r.requests_used),
                },
              ]
            : []),
        ]}
      />
      {r.outcome && <Text size="sm">{r.outcome}</Text>}
      {r.status === 'failed' && (
        <ErrorState title={t('imports.report.runFailed')} message={r.error} />
      )}
      {r.status === 'interrupted' && (
        <Text size="sm" tone="warn">
          {r.error}
        </Text>
      )}
      {r.status === 'running' && <Progress run={r} />}
      <Sections app={app} run={r} />
      <Log run={r} />
    </>
  )
}

/** One run's report, as a modal over the page it was opened from (the YNAB data sync), so
 *  closing it returns to the step the user was on. The caller keeps it in the URL. */
export function RunReportModal({ runId, onClose }: { runId: string; onClose: () => void }) {
  const t = useT()
  const run = useRun(runId)
  const [actionError, setActionError] = useState<string | null>(null)
  const r = run.data

  async function toggleArchive(rec: RunRecord) {
    setActionError(await setArchived(rec.id, !rec.archived_at))
    void run.refresh()
  }

  return (
    <Modal
      open
      size="xl"
      onClose={onClose}
      title={
        r ? (
          <Cluster gap="--space-3">
            {runTitle(r)}
            <Badge tone={STATUS_TONE[r.status]}>{STATUS_LABEL[r.status]}</Badge>
          </Cluster>
        ) : (
          t('imports.report.title')
        )
      }
      headerActions={
        r ? (
          <Button
            size="sm"
            variant="secondary"
            disabled={r.status === 'running'}
            onClick={() => void toggleArchive(r)}
          >
            {r.archived_at ? t('imports.report.unarchive') : t('imports.report.archive')}
          </Button>
        ) : undefined
      }
    >
      {run.error ? (
        <ErrorState
          message={run.error instanceof Error ? run.error.message : t('imports.runs.loadRunFailed')}
          onRetry={() => void run.refresh()}
        />
      ) : !r ? (
        <Skeleton height={160} />
      ) : (
        <Stack gap="--space-6">
          {actionError && (
            <Text size="sm" tone="bad">
              {actionError}
            </Text>
          )}
          <RunReportBody r={r} />
        </Stack>
      )}
    </Modal>
  )
}

function Progress({ run }: { run: RunRecord }) {
  const t = useT()
  const { done, total } = run.progress
  return (
    <Panel title={t('imports.report.progress')}>
      <Stack gap="--space-2">
        <Text size="sm" weight={600}>
          {run.phase}
        </Text>
        {total > 0 && (
          <Meter
            value={(done / total) * 100}
            ariaLabel={t('imports.report.runProgress')}
            valueText={t('imports.report.doneOf', { done, total })}
          />
        )}
      </Stack>
    </Panel>
  )
}

function Sections({ app, run }: { app: BudgetAppInfo; run: RunRecord }) {
  const t = useT()
  if (run.kind === 'sync') return <SyncSections app={app} run={run} />
  const problems = [...run.problems, ...run.warnings]
  return (
    <>
      {run.kind === 'import' && <Setup app={app} run={run} />}
      {run.kind === 'preview' && run.preview && <WouldCreate preview={run.preview} />}
      {run.kind === 'import' && (
        <Panel title={t('imports.report.results')}>
          <ResultsTable counts={run.counts} />
        </Panel>
      )}
      {problems.length > 0 && (
        <Panel title={t('imports.report.needsAttention')} badge={problems.length}>
          <ProblemList problems={problems} />
        </Panel>
      )}
      {run.verification && (
        <Panel
          title={t('imports.report.verification')}
          subtitle={t('imports.report.checksSummary', {
            total: run.verification.checks_total,
            matching: run.verification.checks_matching,
          })}
        >
          <VerificationBody app={app} verification={run.verification} />
        </Panel>
      )}
    </>
  )
}

function Setup({ app, run }: { app: BudgetAppInfo; run: RunRecord }) {
  const t = useT()
  const navigate = useNavigate()
  return (
    <Panel title={t('imports.report.setup')}>
      <Stack gap="--space-2">
        <Text size="sm">
          {run.book_state ? t(BOOK_STATE_LABEL[run.book_state], { plan: planNoun(t, app) }) : '—'}
        </Text>
        {run.backup_name && (
          <Cluster gap="--space-2">
            <Text size="sm">{t('imports.report.backupFirst', { name: run.backup_name })}</Text>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => void navigate({ to: '/settings', search: { sub: 'data' } } as never)}
            >
              {t('imports.report.settingsData')}
            </Button>
          </Cluster>
        )}
      </Stack>
    </Panel>
  )
}

function WouldCreate({ preview: p }: { preview: Preview }) {
  const t = useT()
  return (
    <Panel title={t('imports.report.wouldCreate')} subtitle={t('imports.report.nothingWritten')}>
      <SummaryBar
        cards={[
          { label: t('imports.results.accounts'), value: String(p.accounts.length) },
          { label: t('imports.results.transactions'), value: String(p.transactions) },
          {
            label: t('imports.results.categories'),
            value: String(p.categories),
            caption: t('imports.report.groups', { n: p.groups }),
          },
          { label: t('imports.report.budgetMonths'), value: String(p.budget_months) },
        ]}
      />
    </Panel>
  )
}

function Log({ run }: { run: RunRecord }) {
  const t = useT()
  if (run.log.length === 0) return null
  const live = run.status === 'running'
  return (
    <Panel
      title={t('imports.report.log')}
      collapsible
      defaultCollapsed={!live}
      key={live ? 'live' : 'done'}
    >
      <Stack gap="--space-1">
        {run.log.map((e, i) => (
          <Text key={i} size="xs" tone="faint">
            {fTime(new Date(e.at))} · {e.line}
          </Text>
        ))}
      </Stack>
    </Panel>
  )
}
