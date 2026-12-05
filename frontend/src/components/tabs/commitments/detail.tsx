// Commitment detail screen — the full port of detail3.jsx: header (inline name/note edit,
// tags, risk chip, Mark completed / kebab menu with cancel+delete confirm strips), stat strip,
// insight ribbon (at-risk fix / loan early-payoff / autopilot / fully-funded), the payments-on-
// the-timeline strip, and the 4-tab body (Overview/Schedule/Funding/Actions & events). See
// docs/adr/2026-07-22-commitments-tab-redesign-faithful-port.md for the port strategy — every
// write is real (detailMutations.ts), every Lucius touchpoint opens the real dock
// (onAskLucius), and the funding-waterfall/loan math is pure client-side reuse of
// utils/commitments.ts over data hydrated by fundingValue.ts.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import type { Commitment } from '../../../types/commitments'
import {
  fBase,
  fPct,
  getBaseCurrency,
  getCurrencySymbol,
  moneyClass,
  toBase,
} from '../../../utils/format'
import {
  KIND_LABELS,
  fmtDate,
  isTracker,
  loanIntel,
  nativeTotalBase,
  nextInstallment,
  paidBase,
  paidPct,
  remainingBase,
} from '../../../utils/commitments'
import { Button, Container, Modal, Stack } from '../../ui'
import { DotsIcon, PencilIcon, Spark } from './icons'
import { useNarrow } from './useNarrow'
import { useCommitmentDetailData } from './fundingValue'
import { useDetailMutations } from './detailMutations'
import type { DetailMutations } from './detailTypes'
import { computeCoverage } from './detailFunding'
import { lateFundingHint } from './coverageEngine'
import { entityRefProps } from '../../../utils/mentionable'
import { buildCtxFields } from '../../../lucius/ctxFields'
import { filterByDescriptor } from '../../../lucius/entityRegistry'
import { TimelineStrip } from './timelineStrip'
import { OverviewTab } from './detailOverview'
import { Schedule } from './detailSchedule'
import { Funding } from './detailFunding'
import { Actions } from './detailActions'
import { useT } from '../../../i18n'
import { Trans } from '../../../i18n/Trans'
import { kindLabel, statusLabel } from './labels'

interface CommitmentDetailProps {
  commitment: Commitment
  fx: Record<string, number>
  onBack: () => void
  onAskLucius: (text: string) => void
  onChanged: () => void
  onOpenCommitment: (id: string) => void
}

type TabKey = 'overview' | 'schedule' | 'funding' | 'actions'

export function CommitmentDetail({
  commitment,
  fx,
  onBack,
  onAskLucius,
  onChanged,
  onOpenCommitment,
}: CommitmentDetailProps) {
  const t = useT()
  const [nameDraft, setNameDraft] = useState<string | null>(null)
  const [noteDraft, setNoteDraft] = useState<string | null>(null)
  const [confirmDel, setConfirmDel] = useState(false)
  const [confirmCancel, setConfirmCancel] = useState(false)
  const [menu, setMenu] = useState(false)
  const [tab, setTab] = useState<TabKey>('overview')
  const bodyRef = useRef<HTMLDivElement>(null)
  const [bodyHeight, setBodyHeight] = useState(0)
  const [maxBodyHeight, setMaxBodyHeight] = useState(0)
  useLayoutEffect(() => {
    setMaxBodyHeight(0)
  }, [tab])
  useLayoutEffect(() => {
    const h = bodyRef.current?.offsetHeight
    if (h == null) return
    setBodyHeight(h)
    setMaxBodyHeight((m) => Math.max(m, h))
  })
  // iOS Safari can still visibly snap the scroll pane on a sub-tab tap even with the height
  // spacer above: a finger-thrown pane still has momentum decelerating when the tap lands, and
  // WebKit reconciles that inertia against the mid-flight layout change with a visible jump
  // instead of a clean clamp. Pinning scrollTop back explicitly (which also kills the leftover
  // momentum) is the only reliable fix for that case.
  const pendingScrollRef = useRef<number | null>(null)
  const pinTab = (k: TabKey) => {
    pendingScrollRef.current = document.querySelector<HTMLElement>('.app-layout')?.scrollTop ?? null
    setTab(k)
  }
  useLayoutEffect(() => {
    if (pendingScrollRef.current == null) return
    const el = document.querySelector<HTMLElement>('.app-layout')
    if (el) el.scrollTop = pendingScrollRef.current
    pendingScrollRef.current = null
  }, [tab])
  const narrow = useNarrow()

  // The list and detail screens share ONE scrolling element (.app-layout) — swapping to this
  // component doesn't reset it, so opening a commitment while the list was scrolled down lands
  // here mid-scroll instead of at the top. Reset on mount and again whenever a DIFFERENT
  // commitment opens (cross-links like a loan's "repayment plan →" swap the id without
  // unmounting this component).
  useEffect(() => {
    document.querySelector('.app-layout')?.scrollTo(0, 0)
  }, [commitment.id])

  const navigate = useNavigate()
  const { hydrated: c, positions, envelope } = useCommitmentDetailData(commitment, fx)
  const writes = useDetailMutations(commitment, onChanged)
  const m: DetailMutations = {
    ...writes,
    onAskLucius,
    onOpenCommitment,
    // Deep-links the SAME transaction drawer the register opens (mirrors the write-receipt
    // chip's /accounts?txn=<id> precedent) — a real navigation, not a chat-mediated lookup.
    onOpenTxn: (txnId) =>
      void navigate({
        to: '/accounts',
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        search: ((prev: any) => ({ ...prev, txn: txnId })) as any,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
      } as any),
  }

  const next = nextInstallment(c)
  const tracker = isTracker(c)
  const remB = remainingBase(c, fx)
  const { gap } = computeCoverage(c, fx, envelope)
  const funded = remB - gap
  const atRisk = !!c.coverage?.at_risk && c.status === 'active'
  const base = getBaseCurrency()
  const nonBase = c.currency !== base
  const loan = loanIntel(c)

  let insight: React.ReactNode
  let insightBtnLabel = 'Lucius'
  // " with Lucius" is dropped from the button on phone (kept in the DOM via
  // .c2-ribbon-btn-rest, same idiom as the list masthead's "Fix with Lucius" → "Fix") — the
  // Spark icon beside the button and the ribbon's own Lucius-tinted border already say whose
  // suggestion this is, so spelling it out again in the button itself is the one truly
  // redundant word here. Only set for the two branches whose CORE label needs it restored on
  // desktop ("Fix", "Draft early payoff"); the bare 'Lucius' default has nothing to append.
  let insightBtnSuffix: string | null = null
  let insightHot = true
  let insightPrompt: string

  if (atRisk && c.coverage) {
    const lateDraw = (c.funding_plan || []).find(
      (f) =>
        f.available_date &&
        c.coverage?.earliest_shortfall_date &&
        f.available_date > c.coverage.earliest_shortfall_date,
    )
    const weeks =
      lateDraw && c.coverage.earliest_shortfall_date
        ? Math.round(
            (new Date(lateDraw.available_date as string).getTime() -
              new Date(c.coverage.earliest_shortfall_date).getTime()) /
              (7 * 86400000),
          )
        : null
    insight = (
      <>
        {/* .c2-ribbon-core (desktop) / .c2-ribbon-lite (phone) — same toggle the list masthead's
            ribbon already uses (global CSS, no new rule needed). On phone the mechanism-level
            elaboration ("the funding arrives ~4 weeks late, pulling it forward closes the
            gap...") was costing 2 extra lines on a screen where this ribbon is now the FIRST
            substantive content the reader hits (owner: "too much space is consumed here") — the
            headline number+date is the part worth reading at a glance; the reasoning is what
            tapping "Fix" is for. */}
        <span className="c2-ribbon-core">
          <Trans
            k={
              lateDraw && weeks != null
                ? 'commitments.detail.ribbonShortHint'
                : 'commitments.detail.ribbonShort'
            }
            values={{
              amount: fBase(c.coverage.shortfall_base),
              date: c.coverage.earliest_shortfall_date
                ? fmtDate(c.coverage.earliest_shortfall_date)
                : '',
              // The message ends its own sentence (its language's full stop), so the hint is
              // only the hint — never a hardcoded Western ". " in front of it.
              hint:
                lateDraw && weeks != null
                  ? lateFundingHint(
                      lateDraw.label,
                      lateDraw.available_date as string,
                      weeks,
                      lateDraw.type === 'asset_sale',
                      t,
                    )
                  : '',
              money: (ch) => <b className="money">{ch}</b>,
              b: (ch) => <b>{ch}</b>,
            }}
          />
        </span>
        <span className="c2-ribbon-lite">
          <Trans
            k="commitments.detail.ribbonShortLite"
            values={{
              amount: fBase(c.coverage.shortfall_base),
              date: c.coverage.earliest_shortfall_date
                ? fmtDate(c.coverage.earliest_shortfall_date)
                : '',
              money: (ch) => <b className="money">{ch}</b>,
              b: (ch) => <b>{ch}</b>,
            }}
          />
        </span>
      </>
    )
    insightBtnLabel = t('commitments.detail.fix')
    insightBtnSuffix = ' ' + t('commitments.detail.withLucius')
    insightPrompt = `The "${c.name}" commitment's funding runs ${fBase(c.coverage.shortfall_base)} short of its payments by ${c.coverage.earliest_shortfall_date ? fmtDate(c.coverage.earliest_shortfall_date) : 'an upcoming date'}${lateDraw && weeks != null ? `. The "${lateDraw.label}" funding does not arrive until about ${weeks} weeks after the payment` : ''}. This counts only the funding sources on this commitment, not my account balances. Help me close this gap.`
  } else if (loan && c.status === 'active') {
    insight = (
      <>
        <span className="c2-ribbon-core">
          <Trans
            k="commitments.detail.ribbonLoan"
            values={{
              paid: loan.paidCount,
              term: loan.term,
              balance: fBase(loan.balance),
              apr: loan.apr,
              extra: fBase(loan.extra),
              months: loan.monthsSaved,
              interest: fBase(loan.interestSaved),
              money: (ch) => <b className="money">{ch}</b>,
              b: (ch) => <b>{ch}</b>,
            }}
          />
        </span>
        <span className="c2-ribbon-lite">
          <Trans
            k="commitments.detail.ribbonLoanLite"
            values={{
              paid: loan.paidCount,
              term: loan.term,
              balance: fBase(loan.balance),
              apr: loan.apr,
              money: (ch) => <b className="money">{ch}</b>,
              b: (ch) => <b>{ch}</b>,
            }}
          />
        </span>
      </>
    )
    insightBtnLabel = t('commitments.detail.draftPayoff')
    insightBtnSuffix = ' ' + t('commitments.detail.withLucius')
    insightHot = false
    insightPrompt = `Help me draft an early-payoff plan for my "${c.name}" loan — paying an extra ${fBase(loan.extra)}/mo would clear it about ${loan.monthsSaved} months early and save roughly ${fBase(loan.interestSaved)} in interest.`
  } else {
    const envSource = envelope
      ? (c.funding_plan || []).find((f) => f.type === 'income' && !f.disabled)
      : null
    insight =
      envSource && envelope ? (
        <Trans
          k="commitments.detail.ribbonAutopilot"
          values={{
            amount: fBase(envSource.value_base ?? 0),
            envelope: envelope.envelope,
            saved: fBase(envelope.accumulated),
            money: (ch) => <b className="money">{ch}</b>,
            b: (ch) => <b>{ch}</b>,
          }}
        />
      ) : (
        <>
          {t(
            tracker
              ? 'commitments.detail.ribbonFundedTracker'
              : 'commitments.detail.ribbonFundedInstallments',
          )}
        </>
      )
    insightPrompt = `My "${c.name}" commitment looks fully funded. Take a look and let me know if there's anything worth tightening up.`
  }

  const unpaidN = c.installments.filter((i) => i.status !== 'paid').length
  const srcN = (c.funding_plan || []).length
  const pendingActsN = (c.actions || []).filter((a) => a.status === 'pending').length
  const actsOverdue = (c.actions || []).some(
    (a) =>
      a.status === 'pending' &&
      a.due_date &&
      new Date(a.due_date + 'T00:00:00') < new Date(new Date().toDateString()),
  )
  const fundGap = !tracker && funded < remB - 0.5

  const fxCcy = fx[c.currency]
  const fxBase = fx[base]
  const nativePerBase = fxCcy && fxBase ? fxBase / fxCcy : null

  // On phone, everything the standalone Mark completed button and the inline rename/note
  // pencils used to do folds into this ONE menu instead — desktop keeps those as separate,
  // always-visible controls (see the `!narrow` checks around this component's icon buttons
  // and the primary button below).
  const menuItems = (
    <>
      {narrow && (
        <>
          <button
            className="c3-menu-it"
            role="menuitem"
            onClick={() => {
              setMenu(false)
              setNameDraft(c.name)
            }}
          >
            {t('commitments.detail.rename')}
          </button>
          <button
            className="c3-menu-it"
            role="menuitem"
            onClick={() => {
              setMenu(false)
              setNoteDraft(c.note || '')
            }}
          >
            {c.note ? t('commitments.detail.editNote') : t('commitments.detail.addNote')}
          </button>
          <button
            className="c3-menu-it"
            role="menuitem"
            onClick={() => {
              setMenu(false)
              void writes.setStatus(c.status === 'active' ? 'completed' : 'active')
            }}
          >
            {c.status === 'active'
              ? t('commitments.detail.markCompleted')
              : t('commitments.detail.reactivate')}
          </button>
          <div className="c3-menu-divider" />
        </>
      )}
      {c.status === 'active' && (
        <button
          className="c3-menu-it"
          role="menuitem"
          onClick={() => {
            setMenu(false)
            setConfirmCancel(true)
            setConfirmDel(false)
          }}
        >
          {t('commitments.detail.cancelCommitment')}
        </button>
      )}
      <button
        className="c3-menu-it danger"
        role="menuitem"
        onClick={() => {
          setMenu(false)
          setConfirmDel(true)
          setConfirmCancel(false)
        }}
      >
        {t('commitments.detail.deleteCommitment')}
      </button>
    </>
  )

  const kebabTrigger = (
    <button
      className={'c3-kebab' + (menu ? ' open' : '')}
      aria-label={t('commitments.detail.moreActions')}
      aria-expanded={menu}
      onClick={() => setMenu(!menu)}
    >
      <DotsIcon />
    </button>
  )

  // Desktop: an anchored dropdown (position:relative wrapper + absolute popup), same as
  // before. Phone: a small floating "..." button is a poor anchor for a menu, and Modal
  // already owns the phone bottom-sheet geometry (see note editor above) — reuse it instead
  // of a bespoke dropdown, so the menu opens as a full-width sheet with normal-sized tap
  // targets rather than a cramped popup pinned to a tiny trigger.
  const kebab = narrow ? (
    <>
      {kebabTrigger}
      {menu && (
        <Modal open onClose={() => setMenu(false)} title={c.name}>
          <div className="c3-menu-sheet" role="menu">
            {menuItems}
          </div>
        </Modal>
      )}
    </>
  ) : (
    <div className="c3-menu-wrap">
      {kebabTrigger}
      {menu && (
        <>
          <div className="c3-menu-veil" onClick={() => setMenu(false)} />
          <div className="c3-menu" role="menu">
            {menuItems}
          </div>
        </>
      )}
    </div>
  )

  return (
    // i18n-ignore — data-ctx-title is Lucius's screen context, not interface text
    <Container size="wide" data-ctx-region="content" data-ctx-title={'Commitment: ' + c.name}>
      <Stack>
        {/* The open commitment is itself mentionable: data-entity-id makes it right-clickable
            ("Ask Lucius about this") and draggable into the dock, and data-ctx-* puts it in the
            screen snapshot so "this commitment" resolves while the detail is open. */}
        {/* i18n-ignore — data-screen-label is Lucius's screen context */}
        <section className="c2-det c3-flat" data-screen-label={'Commitment: ' + c.name}>
          <div className="c2-det-pad">
            {/* The commitment identity lives on the HEADER, not the whole section: a
                draggable ancestor made every child without its own entity — the Overview
                preview rows — drag as the commitment. */}
            <div
              className="c2-det-head"
              {...entityRefProps(
                'commitment',
                c.id,
                c.name || '(unnamed)',
                `${c.name} ${KIND_LABELS[c.kind]} ${c.note}`,
                `${KIND_LABELS[c.kind]} • ${c.status}`,
              )}
              data-ctx=""
              data-ctx-type="commitment"
              data-ctx-fields={buildCtxFields(
                filterByDescriptor('commitment', {
                  name: c.name,
                  kind: c.kind,
                  currency: c.currency,
                  status: c.status,
                  note: c.note,
                  created_at: c.created_at,
                }),
              )}
              draggable
            >
              <div style={{ minWidth: 0, flex: 1 }}>
                {nameDraft != null ? (
                  <input
                    className="c2-input c2-det-name-input"
                    type="text"
                    value={nameDraft}
                    autoFocus
                    onChange={(e) => setNameDraft(e.target.value)}
                    onBlur={() => {
                      if (nameDraft.trim()) void writes.rename(nameDraft.trim())
                      setNameDraft(null)
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
                      if (e.key === 'Escape') setNameDraft(null)
                    }}
                  />
                ) : (
                  <div className="c2-det-name">
                    {/* Truncates instead of wrapping on phone (see .c2-det-name-text), so a
                        long name never pushes the kebab onto a second line — it stays pinned
                        at the end of the SAME row as the title, not floating below it. */}
                    <span className="c2-det-name-text">{c.name}</span>
                    {!narrow && (
                      <button
                        className="c2-iconbtn on"
                        aria-label={t('commitments.detail.rename')}
                        onClick={() => setNameDraft(c.name)}
                      >
                        <PencilIcon />
                      </button>
                    )}
                    {narrow && kebab}
                  </div>
                )}
                <div className="c2-det-tags">
                  <span className="c2-tag">{kindLabel(t, c.kind)}</span>
                  <span className="c2-tag">{c.currency}</span>
                  {nonBase && nativePerBase != null && (
                    <span className="c2-tag c3-fx" title={t('commitments.detail.fxTitle')}>
                      {getCurrencySymbol(c.currency)}
                      {nativePerBase.toLocaleString('en-US', {
                        maximumFractionDigits: nativePerBase >= 100 ? 0 : 2,
                      })}{' '}
                      / {getCurrencySymbol(base)} • {t('commitments.detail.today')}
                    </span>
                  )}
                  <span className={`c2-tag status-${c.status}`}>{statusLabel(t, c.status)}</span>
                  {atRisk && c.coverage && (
                    <span className="c2-chip short">
                      <Trans
                        k="commitments.detail.unfundedBy"
                        values={{
                          amount: fBase(c.coverage.shortfall_base),
                          date: c.coverage.earliest_shortfall_date
                            ? fmtDate(c.coverage.earliest_shortfall_date)
                            : '',
                          money: (ch) => <span className="money">{ch}</span>,
                        }}
                      />
                    </span>
                  )}
                  {c.coverage?.assessed && !atRisk && c.status === 'active' && (
                    <span className="c2-chip ok">{t('commitments.detail.onTrack')}</span>
                  )}
                </div>
                {narrow ? (
                  c.note && <div className="c2-det-note">{c.note}</div>
                ) : noteDraft != null ? (
                  <div className="c2-edit" style={{ marginTop: 8, maxWidth: 560 }}>
                    <input
                      className="c2-input grow"
                      style={{ width: '100%' }}
                      type="text"
                      value={noteDraft}
                      autoFocus
                      placeholder={t('commitments.detail.notePlaceholder')}
                      onChange={(e) => setNoteDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          void writes.updateNote(noteDraft.trim())
                          setNoteDraft(null)
                        }
                        if (e.key === 'Escape') setNoteDraft(null)
                      }}
                    />
                    <div className="c2-edit-btns">
                      <button className="c2-mini-btn" onClick={() => setNoteDraft(null)}>
                        {t('commitments.common.cancel')}
                      </button>
                      <button
                        className="c2-mini-btn pri"
                        onClick={() => {
                          void writes.updateNote(noteDraft.trim())
                          setNoteDraft(null)
                        }}
                      >
                        {t('commitments.common.save')}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="c2-det-note c2-note-row">
                    {c.note || (
                      <span style={{ fontStyle: 'italic' }}>{t('commitments.detail.noNote')}</span>
                    )}
                    <button
                      className="c2-iconbtn on"
                      aria-label={t('commitments.detail.editNote')}
                      onClick={() => setNoteDraft(c.note || '')}
                    >
                      <PencilIcon />
                    </button>
                  </div>
                )}
              </div>
              <div className="c2-det-acts">
                {!narrow && (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() =>
                      void writes.setStatus(c.status === 'active' ? 'completed' : 'active')
                    }
                  >
                    {c.status === 'active'
                      ? t('commitments.detail.markCompleted')
                      : t('commitments.detail.reactivate')}
                  </Button>
                )}
                {!narrow && kebab}
              </div>
            </div>

            {narrow && noteDraft != null && (
              <Modal
                open
                onClose={() => setNoteDraft(null)}
                title={t('commitments.detail.note')}
                footer={
                  <>
                    <Button variant="secondary" size="sm" onClick={() => setNoteDraft(null)}>
                      {t('commitments.common.cancel')}
                    </Button>
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => {
                        void writes.updateNote(noteDraft.trim())
                        setNoteDraft(null)
                      }}
                    >
                      {t('commitments.common.save')}
                    </Button>
                  </>
                }
              >
                <textarea
                  className="c2-input c2-note-sheet-textarea"
                  autoFocus
                  rows={4}
                  placeholder={t('commitments.detail.notePlaceholder')}
                  value={noteDraft}
                  onChange={(e) => setNoteDraft(e.target.value)}
                />
              </Modal>
            )}

            {(confirmDel || confirmCancel) && (
              <div className="c3-confirmbar">
                {confirmDel ? (
                  <span className="c2-del-confirm">
                    {t('commitments.detail.confirmDelete', { name: c.name })}
                    <button className="c2-mini-btn" onClick={() => setConfirmDel(false)}>
                      {t('commitments.detail.keep')}
                    </button>
                    <button
                      className="c2-mini-btn danger"
                      onClick={() => {
                        void writes.deleteCommitment().then(onBack)
                      }}
                    >
                      {t('commitments.common.delete')}
                    </button>
                  </span>
                ) : (
                  <span className="c2-del-confirm">
                    {t('commitments.detail.confirmCancel', { name: c.name })}
                    <button className="c2-mini-btn" onClick={() => setConfirmCancel(false)}>
                      {t('commitments.detail.keep')}
                    </button>
                    <button
                      className="c2-mini-btn danger"
                      onClick={() => {
                        void writes.setStatus('cancelled')
                        setConfirmCancel(false)
                      }}
                    >
                      {t('commitments.detail.cancelCommitment')}
                    </button>
                  </span>
                )}
              </div>
            )}

            <div className="c2-exp-figs">
              <div className="c2-stat">
                <span className="k">
                  {tracker ? t('commitments.detail.contributed') : t('commitments.detail.paid')}
                </span>
                <span className={moneyClass('v')}>{fBase(paidBase(c, fx))}</span>
                <span className="u">
                  <Trans
                    k="commitments.detail.pctOfTotal"
                    values={{
                      pct: fPct(paidPct(c)),
                      total: fBase(nativeTotalBase(c, fx)),
                      money: (ch) => <span className="money">{ch}</span>,
                    }}
                  />
                </span>
              </div>
              <div className="c2-stat">
                <span className="k">{t('commitments.detail.remaining')}</span>
                <span className={moneyClass('v')}>{fBase(remB)}</span>
                <span className="u">
                  {t('commitments.detail.installmentsLeft', {
                    count: c.installments.filter((i) => i.status !== 'paid').length,
                  })}
                </span>
              </div>
              <div className="c2-stat">
                <span className="k">
                  {tracker
                    ? t('commitments.detail.nextContribution')
                    : t('commitments.detail.nextPayment')}
                </span>
                <span className={moneyClass('v')}>
                  {next ? fBase(toBase(next.amount, c.currency, fx)) : '—'}
                </span>
                <span className="u">
                  {next ? fmtDate(next.due_date) : t('commitments.detail.complete')}
                </span>
              </div>
              {loan && (
                <div className="c2-stat">
                  <span className="k">{t('commitments.detail.loanBalance')}</span>
                  <span className={moneyClass('v')}>{fBase(loan.balance)}</span>
                  <span className="u">
                    <Trans
                      k="commitments.detail.aprMonthsLeft"
                      values={{
                        apr: loan.apr,
                        months: loan.monthsLeft,
                        money: (ch) => <span className="money">{ch}</span>,
                      }}
                    />
                  </span>
                </div>
              )}
              {!tracker && !loan && (
                <div className="c2-stat">
                  <span className="k">{t('commitments.detail.fundingLinedUp')}</span>
                  <span className={moneyClass('v', fundGap ? 'warn' : undefined)}>
                    {fBase(funded)}
                  </span>
                  <span className="u">
                    {fundGap ? (
                      <Trans
                        k="commitments.detail.shortOfRemaining"
                        values={{
                          amount: fBase(remB - funded),
                          money: (ch) => <span className="money">{ch}</span>,
                        }}
                      />
                    ) : (
                      t('commitments.detail.coversRemaining')
                    )}
                  </span>
                </div>
              )}
            </div>

            <div className="c2-ribbon c2-det-ribbon">
              <span className="c2-ribbon-spark">
                <Spark />
              </span>
              <span className="c2-ribbon-text">{insight}</span>
              <span className="c2-ribbon-acts">
                <button
                  className={'c2-ribbon-act' + (insightHot ? ' hot' : '')}
                  onClick={() => onAskLucius(insightPrompt)}
                >
                  <Spark size={13} />
                  {insightBtnLabel}
                  {insightBtnSuffix && (
                    <span className="c2-ribbon-btn-rest">{insightBtnSuffix}</span>
                  )}
                </button>
              </span>
            </div>

            {!tracker && c.status === 'active' && <TimelineStrip commitment={c} fx={fx} />}

            <div className="c2-seg c3-dettabs" role="tablist">
              <TabButton
                k="overview"
                label={t('commitments.detail.tabOverview')}
                tab={tab}
                setTab={pinTab}
              />
              <TabButton
                k="schedule"
                label={
                  tracker
                    ? t('commitments.detail.tabContributions')
                    : t('commitments.detail.tabSchedule')
                }
                n={unpaidN || null}
                tab={tab}
                setTab={pinTab}
              />
              <TabButton
                k="funding"
                label={t('commitments.detail.tabFunding')}
                n={srcN || null}
                dot={fundGap ? 'warn' : null}
                tab={tab}
                setTab={pinTab}
              />
              <TabButton
                k="actions"
                label={t('commitments.detail.tabActions')}
                n={pendingActsN || null}
                dot={actsOverdue ? 'bad' : null}
                tab={tab}
                setTab={pinTab}
              />
            </div>

            <div className="c3-det-body" ref={bodyRef}>
              {tab === 'overview' && (
                <OverviewTab
                  commitment={c}
                  fx={fx}
                  envelope={envelope}
                  positions={positions}
                  goTo={pinTab}
                  m={m}
                />
              )}
              {tab === 'schedule' && <Schedule commitment={c} fx={fx} envelope={envelope} m={m} />}
              {tab === 'funding' && (
                <Funding commitment={c} fx={fx} envelope={envelope} positions={positions} m={m} />
              )}
              {tab === 'actions' && <Actions commitment={c} fx={fx} m={m} />}
            </div>
            {maxBodyHeight > bodyHeight && (
              <div
                className="c2-scroll-spacer"
                style={{ height: maxBodyHeight - bodyHeight, order: 8 }}
                aria-hidden="true"
              />
            )}
          </div>
        </section>
      </Stack>
    </Container>
  )
}

function TabButton({
  k,
  label,
  n,
  dot,
  tab,
  setTab,
}: {
  k: TabKey
  label: string
  n?: number | null
  dot?: 'warn' | 'bad' | null
  tab: TabKey
  setTab: (k: TabKey) => void
}) {
  return (
    <button
      className={tab === k ? 'on' : ''}
      role="tab"
      aria-selected={tab === k}
      onClick={() => setTab(k)}
    >
      {label}
      {n != null && <span className="c3-tabn">{n}</span>}
      {dot && <span className={'c3-tabdot' + (dot === 'bad' ? ' bad' : '')} />}
    </button>
  )
}
