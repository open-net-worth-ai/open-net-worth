import '../../tabs/automations.css'

import { useState } from 'react'
import { ChevronRight, Clock3, Pencil, Play, Zap } from 'lucide-react'
import { Button, FormField, Modal, Switch, TextArea, groupModels, modelRefOf } from '../../ui'
import { FieldSelect } from '../../tabs/connectors/VoicePicker'
import type { SelectOptGroup } from '../../ui'
import type { ModelOption } from '../../../api/models'
import { useModels } from '../../../hooks/useModels'
import { fDateTime, fScheduleWhen } from '../../../utils/format'
import {
  runPaperAutopilot,
  setPaperAutopilot,
  type AutopilotCadence,
  type AutopilotEffort,
  type AutopilotProposal,
  type AutopilotRun,
  type PaperAutopilot,
  type PaperMandate,
} from '../../../api/paperTrading'
import { useT, type MessageKey, type TFunction } from '../../../i18n'

const CADENCE: { value: AutopilotCadence; labelKey: MessageKey }[] = [
  { value: 'daily', labelKey: 'intel.paper.autopilot.cadenceDaily' },
  { value: 'weekly', labelKey: 'intel.paper.autopilot.cadenceWeekly' },
]

const EFFORT_KEYS: Record<AutopilotEffort, MessageKey> = {
  low: 'intel.paper.autopilot.effortLow',
  medium: 'intel.paper.autopilot.effortMedium',
  high: 'intel.paper.autopilot.effortHigh',
}
const EFFORTS: AutopilotEffort[] = ['low', 'medium', 'high']

/** The model choices as Select groups: Default first (naming what it is now), then each
 *  provider's models. A stored model the list no longer offers stays selectable. */
function modelName(models: ModelOption[], ref: string): string {
  const m = models.find((x) => modelRefOf(x) === ref || x.id === ref)
  return m ? `${m.id} · ${m.provider_label ?? m.provider_key ?? ''}`.replace(/ · $/, '') : ref
}

function modelOptions(
  models: ModelOption[],
  defaultRef: string | undefined,
  current: string,
  t: TFunction,
): SelectOptGroup[] {
  const name = (ref: string) => modelName(models, ref)
  const groups: SelectOptGroup[] = [
    {
      group: t('intel.paper.autopilot.default'),
      options: [
        {
          value: '',
          label: defaultRef
            ? t('intel.paper.autopilot.defaultNamed', { model: name(defaultRef) })
            : t('intel.paper.autopilot.default'),
        },
      ],
    },
    // "Preferred" repeats models listed under their provider: one place each.
    ...groupModels(models)
      .filter((g) => g.label !== 'Preferred')
      .map((g) => ({
        group: g.label,
        options: g.models.map((m) => ({ value: modelRefOf(m), label: m.label ?? m.id })),
      })),
  ]
  const known = groups.some((g) => g.options.some((o) => o.value === current))
  if (current && !known)
    groups.push({
      group: t('intel.paper.autopilot.savedGroup'),
      options: [{ value: current, label: current }],
    })
  return groups
}

const at = (iso: string) => fDateTime(iso)
const effortLabel = (t: TFunction, e?: string) => {
  const key = EFFORT_KEYS[(e || 'medium') as AutopilotEffort]
  return key
    ? t(key)
    : t('intel.paper.autopilot.effortOther', { effort: `${e![0]!.toUpperCase()}${e!.slice(1)}` })
}
/** "Default", or the model's own name without its provider. */
const modelLabel = (t: TFunction, m?: string) =>
  m ? (m.split(':').pop() ?? m) : t('intel.paper.autopilot.default')

/** A paper portfolio's autopilot, laid out as an Automation's page is (the same classes): the
 *  on/off switch and Review now, then what it works within and its schedule on the left, and
 *  its history on the right, where a review opens to show Lucius's memo and its trades. */
export function AutopilotTab({
  autopilot: a,
  mandate,
  archived,
  onEditMandate,
  onNotice,
  portfolioId,
}: {
  autopilot: PaperAutopilot
  mandate: PaperMandate | null
  archived: boolean
  onEditMandate: () => void
  onNotice: (text: string) => void
  portfolioId: string
}) {
  const t = useT()
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [editing, setEditing] = useState(false)
  const models = useModels(true)
  const auto = a.mode === 'auto'

  async function act(key: string, fn: () => Promise<unknown>, done: string) {
    setBusy(key)
    setError(null)
    try {
      await fn()
      onNotice(done)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="paper-ap">
      <div className="a3-detail-bar">
        <div className="a3-detail-state">
          {!archived && (
            <Switch
              id={`paper-autopilot-${portfolioId}`}
              checked={auto}
              disabled={busy === 'mode' || (!auto && !mandate)}
              disabledReason={
                !auto && !mandate ? t('intel.paper.autopilot.setMandateFirst') : undefined
              }
              onChange={() =>
                void act(
                  'mode',
                  () => setPaperAutopilot(portfolioId, { mode: auto ? 'manual' : 'auto' }),
                  auto ? t('intel.paper.autopilot.off') : t('intel.paper.autopilot.on'),
                )
              }
              aria-label={
                auto ? t('intel.paper.autopilot.turnOff') : t('intel.paper.autopilot.turnOn')
              }
            />
          )}
          <span className={a.paused_reason ? 'paper-mandate-broken' : undefined}>
            {stateLine(a, t)}
          </span>
        </div>
        {!archived && (
          <div className="a3-detail-actions">
            <button
              type="button"
              className="a3-iconbtn"
              aria-label={t('intel.paper.autopilot.edit')}
              title={t('intel.paper.autopilot.edit')}
              onClick={() => setEditing(true)}
            >
              <Pencil size={14} aria-hidden="true" />
            </button>
            {auto && (
              <Button
                size="sm"
                variant="primary"
                iconLeft={<Play size={13} aria-hidden="true" />}
                disabled={a.running}
                loading={busy === 'run'}
                onClick={() =>
                  void act(
                    'run',
                    () => runPaperAutopilot(portfolioId),
                    t('intel.paper.autopilot.reviewStarts'),
                  )
                }
              >
                {t('intel.paper.autopilot.reviewNow')}
              </Button>
            )}
          </div>
        )}
      </div>
      {error && <p className="paper-next bad">{error}</p>}
      <div className="a3-cols">
        <div className="a3-col-setup">
          <section className="a3-block">
            <div className="a3-block-h">{t('intel.paper.autopilot.worksWithin')}</div>
            {mandate ? (
              <Mandate mandate={mandate} onEdit={archived ? undefined : onEditMandate} />
            ) : (
              <>
                <p className="a3-muted">{t('intel.paper.autopilot.needsMandate')}</p>
                {!archived && (
                  <div>
                    <Button size="sm" variant="secondary" onClick={onEditMandate}>
                      {t('intel.paper.mandate.set')}
                    </Button>
                  </div>
                )}
              </>
            )}
          </section>
          <section className="a3-block">
            <div className="a3-block-h">{t('intel.paper.autopilot.schedule')}</div>
            <div className="a3-trigger-detail">
              <Clock3 size={14} aria-hidden="true" />
              <span>
                {(() => {
                  const c = CADENCE.find((x) => x.value === a.cadence)
                  return c ? t(c.labelKey) : undefined
                })()}
              </span>
            </div>
          </section>
          <section className="a3-block">
            <div className="a3-block-h">{t('intel.paper.autopilot.model')}</div>
            <div className="a3-model-detail">
              <Zap size={14} aria-hidden="true" />
              <b>
                {a.model
                  ? modelName(models.models, a.model)
                  : models.defaultModel
                    ? t('intel.paper.autopilot.defaultNamed', {
                        model: modelName(models.models, models.defaultModel),
                      })
                    : t('intel.paper.autopilot.default')}
              </b>
              <span>•</span>
              <span>{effortLabel(t, a.effort)}</span>
            </div>
          </section>
          <section className="a3-block">
            <div className="a3-block-h">{t('intel.paper.autopilot.instructions')}</div>
            {a.instructions ? (
              <p className="paper-ap-goal">{a.instructions}</p>
            ) : (
              <p className="a3-muted">{t('intel.paper.autopilot.noInstructions')}</p>
            )}
          </section>
          <section className="a3-block">
            <div className="a3-block-h">{t('intel.paper.autopilot.howItTrades')}</div>
            <p className="a3-muted">
              {auto ? t('intel.paper.autopilot.howOn') : t('intel.paper.autopilot.howOff')}
            </p>
          </section>
        </div>
        <section className="a3-block a3-col-history">
          <div className="a3-block-h">
            {t('intel.paper.autopilot.history')}{' '}
            <span className="count">
              {t('intel.paper.autopilot.reviewCount', { count: a.runs.length })}
            </span>
          </div>
          <History runs={a.runs} auto={auto} />
        </section>
      </div>
      {editing && (
        <SettingsDialog
          autopilot={a}
          saving={busy === 'save'}
          onClose={() => setEditing(false)}
          onSave={(body) =>
            void act(
              'save',
              async () => {
                await setPaperAutopilot(portfolioId, body)
                setEditing(false)
              },
              t('intel.paper.page.saved'),
            )
          }
        />
      )}
    </div>
  )
}

function stateLine(a: PaperAutopilot, t: TFunction): string {
  if (a.mode === 'manual') return t('intel.paper.autopilot.off')
  if (a.paused_reason) return a.paused_reason
  if (a.running) return t('intel.paper.autopilot.reviewing')
  return a.next_run_at
    ? t('intel.paper.autopilot.nextReview', { when: fScheduleWhen(a.next_run_at) })
    : t('intel.paper.autopilot.on')
}

function Mandate({ mandate: m, onEdit }: { mandate: PaperMandate; onEdit?: () => void }) {
  const t = useT()
  const limits = [
    m.max_position_pct != null &&
      t('intel.paper.autopilot.limitPosition', { pct: m.max_position_pct }),
    m.max_sector_pct != null && t('intel.paper.autopilot.limitSector', { pct: m.max_sector_pct }),
    m.min_cash_pct != null && t('intel.paper.autopilot.limitCash', { pct: m.min_cash_pct }),
    m.max_positions != null &&
      t('intel.paper.autopilot.limitPositions', { count: m.max_positions }),
    m.stop_loss_pct != null && t('intel.paper.autopilot.limitStop', { pct: m.stop_loss_pct }),
    !!m.universe?.length &&
      t('intel.paper.autopilot.limitUniverse', { symbols: m.universe.join(', ') }),
  ].filter(Boolean) as string[]
  return (
    <>
      {m.goal && <p className="paper-ap-goal">{m.goal}</p>}
      {limits.length > 0 && (
        <ul className="paper-ap-limits">
          {limits.map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
      )}
      {onEdit && (
        <div>
          <button type="button" className="a3-linkbtn" onClick={onEdit}>
            {t('intel.paper.mandate.edit')}
          </button>
        </div>
      )}
    </>
  )
}

/** The autopilot's settings, edited as an Automation's are: in a dialog, not on the page. */
function SettingsDialog({
  autopilot,
  saving,
  onClose,
  onSave,
}: {
  autopilot: PaperAutopilot
  saving: boolean
  onClose: () => void
  onSave: (body: {
    cadence: AutopilotCadence
    instructions: string
    model: string
    effort: AutopilotEffort
  }) => void
}) {
  const t = useT()
  const [cadence, setCadence] = useState<AutopilotCadence>(autopilot.cadence)
  const [instructions, setInstructions] = useState(autopilot.instructions)
  const [model, setModel] = useState(autopilot.model)
  const [effort, setEffort] = useState<AutopilotEffort>(autopilot.effort)
  const models = useModels(true)
  const changed =
    cadence !== autopilot.cadence ||
    instructions.trim() !== autopilot.instructions ||
    model !== autopilot.model ||
    effort !== autopilot.effort
  return (
    <Modal
      open
      onClose={onClose}
      title={t('intel.paper.autopilot.edit')}
      size="md"
      footer={
        <>
          <Button size="sm" variant="secondary" onClick={onClose}>
            {t('intel.paper.cancel')}
          </Button>
          <Button
            size="sm"
            variant="primary"
            disabled={!changed}
            loading={saving}
            onClick={() => onSave({ cadence, instructions: instructions.trim(), model, effort })}
          >
            {t('intel.paper.save')}
          </Button>
        </>
      }
    >
      <div className="paper-form">
        <FormField label={t('intel.paper.autopilot.schedule')} htmlFor="pp-ap-cadence">
          <FieldSelect
            id="pp-ap-cadence"
            value={cadence}
            options={CADENCE.map((c) => ({ value: c.value, label: t(c.labelKey) }))}
            onChange={(e) => setCadence(e.target.value as AutopilotCadence)}
          />
        </FormField>
        <div className="paper-ap-model">
          <FormField label={t('intel.paper.autopilot.model')} htmlFor="pp-ap-model">
            <FieldSelect
              id="pp-ap-model"
              value={model}
              options={modelOptions(models.models, models.defaultModel, model, t)}
              onChange={(e) => setModel(e.target.value)}
            />
          </FormField>
          <FormField label={t('intel.paper.autopilot.effort')} htmlFor="pp-ap-effort">
            <FieldSelect
              id="pp-ap-effort"
              value={effort}
              options={EFFORTS.map((e) => ({ value: e, label: t(EFFORT_KEYS[e]) }))}
              onChange={(e) => setEffort(e.target.value as AutopilotEffort)}
            />
          </FormField>
        </div>
        <FormField label={t('intel.paper.autopilot.instructionsOptional')} htmlFor="pp-ap-notes">
          <TextArea
            id="pp-ap-notes"
            rows={3}
            maxLength={600}
            placeholder={t('intel.paper.autopilot.instructionsPlaceholder')}
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
          />
        </FormField>
      </div>
    </Modal>
  )
}

const ACTION: Record<AutopilotProposal['action'], MessageKey> = {
  buy: 'intel.paper.autopilot.actionBuy',
  trim: 'intel.paper.autopilot.actionTrim',
  sell: 'intel.paper.autopilot.actionSell',
}

/** Server words shown as they are when no translation knows them. */
const WORD: Record<string, MessageKey> = {
  low: 'intel.paper.autopilot.wordLow',
  medium: 'intel.paper.autopilot.wordMedium',
  high: 'intel.paper.autopilot.wordHigh',
  placed: 'intel.paper.autopilot.wordPlaced',
  skipped: 'intel.paper.autopilot.wordSkipped',
  refused: 'intel.paper.autopilot.wordRefused',
  dropped: 'intel.paper.autopilot.wordDropped',
  keep: 'intel.paper.autopilot.wordKeep',
  shrink: 'intel.paper.autopilot.wordShrink',
  drop: 'intel.paper.autopilot.wordDrop',
  approve: 'intel.paper.autopilot.wordApprove',
  trim: 'intel.paper.autopilot.wordTrim',
}
const word = (t: TFunction, w: string) => (WORD[w] ? t(WORD[w]) : w)

/** "Buy ACME (high): placed, to 10% (high conviction). Paper buy filled: 98 ACME at 100.05" */
export function proposalLine(p: AutopilotProposal, t: TFunction): string {
  const sure = p.conviction ? ` (${word(t, p.conviction)})` : ''
  const order = p.order ? `. ${p.order}` : ''
  return `${t(ACTION[p.action])} ${p.symbol}${sure}: ${word(t, p.status)}, ${p.detail}${order}`
}

function outcome(r: AutopilotRun, t: TFunction): string {
  if (r.status === 'failed') return t('intel.paper.autopilot.didntFinish')
  if (!r.orders.length) return t('intel.paper.autopilot.noTrades')
  return t('intel.paper.autopilot.tradeCount', { count: r.orders.length })
}

/** Each review as an Automation run row; the open one shows Lucius's memo and its trades. */
function History({ runs, auto }: { runs: AutopilotRun[]; auto: boolean }) {
  const t = useT()
  const [open, setOpen] = useState<string | null>(runs[0]?.id ?? null)
  if (!runs.length)
    return (
      <div className="a3-history-empty">
        {auto ? t('intel.paper.autopilot.firstReview') : t('intel.paper.autopilot.noReviews')}
      </div>
    )
  return (
    <div className="a3-hist">
      {runs.map((r) => {
        const on = open === r.id
        return (
          <div key={r.id}>
            <button
              type="button"
              className={`a3-hist-row${on ? ' on' : ''}`}
              aria-expanded={on}
              onClick={() => setOpen(on ? null : r.id)}
            >
              <span className={`rd-dot ${r.status === 'failed' ? 'bad' : 'good'}`} />
              <span className="when">{at(r.finished_at)}</span>
              <span className="note">{outcome(r, t)}</span>
              <ChevronRight
                size={13}
                className={`a3-hist-chevron paper-ap-chev${on ? ' on' : ''}`}
                aria-hidden="true"
              />
            </button>
            {on && (
              <div className="paper-ap-run">
                <p>
                  {r.status === 'failed'
                    ? (r.error ?? t('intel.paper.autopilot.unknownError'))
                    : r.memo}
                </p>
                {r.watching && r.status !== 'failed' && (
                  <p className="paper-ap-watching">
                    {t('intel.paper.autopilot.watching', { what: r.watching })}
                  </p>
                )}
                {(r.looked_up?.length ?? 0) > 0 && (
                  <p className="paper-ap-watching">
                    {t('intel.paper.autopilot.lookedUp', {
                      what: (r.looked_up ?? []).map((l) => lookupLabel(l, t)).join('; '),
                    })}
                  </p>
                )}
                {(r.lessons ?? []).map((l) => (
                  <p key={l.symbol} className="paper-ap-watching">
                    {t('intel.paper.autopilot.lesson', { symbol: l.symbol, lesson: l.lesson })}
                  </p>
                ))}
                <div className="a3-muted">
                  {r.trigger
                    ? t('intel.paper.autopilot.startedBy', { trigger: r.trigger })
                    : t('intel.paper.autopilot.startedOnSchedule')}{' '}
                  • {t('intel.paper.autopilot.ranOn', { model: modelLabel(t, r.model) })} •{' '}
                  {effortLabel(t, r.effort)}
                </div>
                {(r.proposals?.length ?? 0) > 0 ? (
                  <ul className="paper-ap-trades">
                    {(r.proposals ?? []).map((p) => (
                      <li key={p.asset}>
                        {proposalLine(p, t)}
                        <span className="paper-ap-why">
                          {t('intel.paper.page.why', { note: p.why })}
                        </span>
                        {p.challenge && (
                          <span className="paper-ap-why">
                            {t('intel.paper.autopilot.against', {
                              verdict: word(t, p.challenge.verdict),
                              text: p.challenge.against,
                            })}
                          </span>
                        )}
                        {p.risk && (
                          <span className="paper-ap-why">
                            {t('intel.paper.autopilot.risk', {
                              verdict: word(t, p.risk.verdict),
                              text: p.risk.reason,
                            })}
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                ) : (
                  r.orders.length > 0 && (
                    <ul className="paper-ap-trades">
                      {r.orders.map((o) => (
                        <li key={o.id}>{o.label}</li>
                      ))}
                    </ul>
                  )
                )}
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}

const LOOKUP_KIND: Record<string, MessageKey> = {
  web_search: 'intel.paper.autopilot.lookupSearched',
  x_search: 'intel.paper.autopilot.lookupX',
  yahoo_get_price_history: 'intel.paper.autopilot.lookupHistory',
  coingecko_get_price_history: 'intel.paper.autopilot.lookupHistory',
}

function lookupLabel(l: { tool: string; query: string }, t: TFunction): string {
  const key = LOOKUP_KIND[l.tool]
  return key ? t(key, { query: l.query }) : `${l.tool} “${l.query}”`
}
