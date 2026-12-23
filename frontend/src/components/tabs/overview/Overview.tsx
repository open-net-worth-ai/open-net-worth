// Overview v2 — the redesigned Overview tab: a customizable widget dashboard
// (Datadog-style grid, add/drag/resize/rename/duplicate/remove, sections,
// multiple named views) replacing the old static single-column layout.
// Faithful port of frontend/design_handoffs/overview_handoff/; see
// docs/adr/2026-07-22-overview-tab-redesign-faithful-port.md for the scope
// decisions (unified widget model, instanceId/defId naming, Lucius-widget
// integration via the REAL side panel — never a reimplementation of it).

import type { RegisterDeepLink } from './types'
import { useEffect, useState } from 'react'
import { Pencil } from 'lucide-react'
import type { ComputedRow } from '../../../types/portfolio'
import { Button, Container, ErrorState, Modal, PageHeader, TabSkeleton, Text } from '../../ui'
import { useRegisterHandles, useRegisterScreenPrompts } from '../../../lucius/useScreenContract'
import { Spark } from '../../../lucius/identity'
import { AddWidgetPicker } from './AddWidgetPicker'
import { DashboardGrid } from './DashboardGrid'
import { OvToast } from './OvToast'
import { ViewTabs } from './ViewTabs'
import { YearWrapEntry } from './yearWrap/YearWrapEntry'
import { DataInHero } from '../../dataIn/DataInHero'
import { installOvTooltip } from './tooltip'
import { useDashboardLayout } from './useDashboardLayout'
import { stickyTopbarOffset } from '../../../utils/stickyTopbarOffset'
import './registry' // ensure every widget-group module registers before first render
import './overview.css'
import { useT } from '../../../i18n'

interface Props {
  /** Used ONLY to gate the empty state and to resolve a clicked label back to a row for the
   *  asset drawer. No money is read off these here — every figure the widgets render comes
   *  from `/api/overview/*` via OverviewDataContext
   *  (ADR 2026-07-31-overview-aggregates-are-server-computed). */
  rows: ComputedRow[]
  /** The portfolio read has not answered yet. The shell no longer withholds this tab while it
   *  is in flight, so without this an owner with holdings would be told their dashboard is
   *  empty (and offered demo data) for as long as the fetch takes. */
  loading?: boolean
  onChatSuggest?: (text: string) => void
  onNavigate?: (tab: string, search?: Record<string, string>) => void
  onOpenAsset?: (row: ComputedRow) => void
  /** The portfolio read failed — an error, never the empty-book welcome. */
  loadFailed?: boolean
  onRetry?: () => void
  onOpenRegister?: (filter: RegisterDeepLink) => void
}

export function Overview({
  rows,
  loading,
  onChatSuggest,
  onNavigate,
  onOpenAsset,
  loadFailed = false,
  onRetry,
  onOpenRegister,
}: Props) {
  const t = useT()
  const layout = useDashboardLayout()
  const [editing, setEditing] = useState(false)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [addingSection, setAddingSection] = useState(false)
  const [sectionName, setSectionName] = useState('')
  const [confirmDeleteViewId, setConfirmDeleteViewId] = useState<string | null>(null)
  const [toastMsg, setToastMsg] = useState<string | null>(null)

  useEffect(() => installOvTooltip(), [])

  // Tablet/desktop scroll the document, so the shell bar and this header share a sticky
  // containing block even though they are siblings. Phone scrolls .app-layout instead.
  useEffect(() => {
    const topbar = document.querySelector<HTMLElement>('.topbar')
    if (!topbar) return
    const root = document.documentElement
    const measure = () => {
      root.style.setProperty('--ov-topbar-h', stickyTopbarOffset(topbar, window.innerWidth) + 'px')
    }
    const ro = new ResizeObserver(measure)
    measure()
    ro.observe(topbar)
    window.addEventListener('resize', measure)
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', measure)
      root.style.removeProperty('--ov-topbar-h')
    }
  }, [rows.length, loading, editing])

  useRegisterHandles([
    {
      id: 'series-nw',
      type: 'series',
      label: 'Net-worth history', // i18n-ignore — Lucius's screen context
      descriptor: 'Net-worth trend (last 12 months)',
      source: 'net_worth_series:1Y',
    },
    {
      id: 'tbl-alloc',
      type: 'table',
      label: 'Allocation breakdown', // i18n-ignore — Lucius's screen context
      descriptor: 'Asset allocation',
      source: 'holdings:all',
    },
  ])
  useRegisterScreenPrompts(() => [
    t('dashboard.overview.prompt.allocation'),
    t('dashboard.overview.prompt.growth'),
    t('dashboard.overview.prompt.movers'),
    t('dashboard.overview.prompt.concentration'),
  ])

  const onAskLucius = onChatSuggest
  const onShareWithLucius = onChatSuggest
    ? (label: string) => onChatSuggest(t('dashboard.overview.shareWidget', { label }))
    : undefined
  const onOpenAssetByLabel = onOpenAsset
    ? (label: string) => {
        const match = rows.find(
          (r) => r.label === label || r.symbol === label || r.ticker === label,
        )
        if (match) onOpenAsset(match)
      }
    : undefined

  const enterCustomize = () => {
    layout.snapshot()
    setEditing(true)
  }
  const cancelCustomize = () => {
    layout.restoreSnapshot()
    setEditing(false)
  }
  const saveCustomize = () => setEditing(false)
  const resetChanges = () => layout.restoreSnapshot()

  if (!rows.length) {
    // "Nothing yet" is not "nothing at all": while the portfolio read is still in flight the
    // empty state below would tell an owner with holdings to load demo data.
    if (loading) {
      return (
        <Container size="wide">
          <div className="ov-page">
            <TabSkeleton variant="dashboard" label={t('dashboard.overview.loading')} />
          </div>
        </Container>
      )
    }
    if (loadFailed) {
      return (
        <Container size="wide">
          <ErrorState
            title={t('dashboard.overview.loadFailedTitle')}
            message={t('dashboard.overview.loadFailedMessage')}
            onRetry={onRetry}
          />
        </Container>
      )
    }

    return (
      <Container size="wide">
        <DataInHero
          title={t('dashboard.overview.emptyTitle')}
          body={t('dashboard.overview.emptyBody')}
          onAddAccount={() => onNavigate?.('accounts')}
          luciusMessage={t('dashboard.overview.emptyLuciusMessage')}
          onAskLucius={onChatSuggest}
        />
      </Container>
    )
  }

  const hasWidgets = !!layout.activeView?.widgets.length

  return (
    <>
      <Container size="wide">
        <div
          data-ctx-region="content"
          data-ctx-title="Dashboard"
          className={'ov-page' + (editing ? ' ov-page--editing' : '')}
        >
          <div className="ov-pagehead">
            <PageHeader
              title={t('dashboard.overview.title')}
              subtitle={t('dashboard.overview.subtitle')}
              actions={
                editing ? (
                  <span className="ov-page-actions">
                    <span className="ov-page-actions__tools">
                      <Button
                        size="sm"
                        variant="ghost"
                        className="ov-reset-changes"
                        onClick={resetChanges}
                        disabled={!layout.isDirty}
                      >
                        {t('dashboard.overview.resetChanges')}
                      </Button>
                      <Button size="sm" variant="secondary" onClick={() => setAddingSection(true)}>
                        {t('dashboard.overview.addSection')}
                      </Button>
                      <Button size="sm" variant="secondary" onClick={() => setPickerOpen(true)}>
                        {t('dashboard.overview.addWidget')}
                      </Button>
                    </span>
                    <span className="ov-page-actions__commit">
                      <Button size="sm" variant="ghost" onClick={cancelCustomize}>
                        {t('dashboard.overview.cancel')}
                      </Button>
                      <Button size="sm" variant="primary" onClick={saveCustomize}>
                        {t('dashboard.overview.save')}
                      </Button>
                    </span>
                  </span>
                ) : (
                  <Button
                    size="sm"
                    variant="secondary"
                    className="ov-customize-button"
                    aria-label={t('dashboard.overview.customizeAria')}
                    onClick={enterCustomize}
                    data-tour="setup-dashboard"
                  >
                    <Pencil size={15} strokeWidth={1.8} aria-hidden="true" />
                    <span className="ov-customize-label">{t('dashboard.overview.customize')}</span>
                  </Button>
                )
              }
            />

            <ViewTabs
              views={layout.views}
              activeViewId={layout.activeViewId}
              onSelect={layout.setActiveViewId}
              onAdd={layout.addView}
              onRename={layout.renameView}
              onRequestDelete={setConfirmDeleteViewId}
              onReorder={layout.reorderViews}
              editing={editing}
            />
          </div>

          {editing && (
            <div
              className="ov-mobile-edit-dock mb-anchored"
              aria-label={t('dashboard.overview.customizeActions')}
            >
              <Button size="sm" variant="ghost" onClick={resetChanges} disabled={!layout.isDirty}>
                {t('dashboard.overview.resetAll')}
              </Button>
              <Button size="sm" variant="secondary" onClick={cancelCustomize}>
                {t('dashboard.overview.cancel')}
              </Button>
              <Button size="sm" variant="primary" onClick={saveCustomize}>
                {t('dashboard.overview.save')}
              </Button>
            </div>
          )}

          {layout.error && (
            <Text as="p" size="xs" tone="bad">
              {layout.error}
            </Text>
          )}

          {!editing && <YearWrapEntry onAskLucius={onAskLucius} />}

          {!layout.loading && !hasWidgets && (
            <div className="overview-empty">
              <Text as="h2" size="lg" weight={600}>
                {t('dashboard.overview.buildView')}
              </Text>
              <Text as="p" size="base" tone="muted">
                {t('dashboard.overview.buildViewBody')}
              </Text>
              <div className="overview-empty__actions">
                <Button variant="primary" size="md" onClick={() => setPickerOpen(true)}>
                  {t('dashboard.overview.addWidget')}
                </Button>
                {onAskLucius && (
                  <Button
                    variant="primary"
                    size="md"
                    className="fi-lucius"
                    iconLeft={<Spark size={15} ariaHidden />}
                    onClick={() => onAskLucius(t('dashboard.overview.buildWithLuciusPrompt'))}
                  >
                    {t('dashboard.overview.buildWithLucius')}
                  </Button>
                )}
              </div>
            </div>
          )}

          <DashboardGrid
            layout={layout}
            editing={editing}
            onNavigate={onNavigate}
            onOpenAsset={onOpenAssetByLabel}
            onOpenRegister={onOpenRegister}
            onAskLucius={onAskLucius}
            onShareWithLucius={onShareWithLucius}
          />
        </div>
      </Container>

      <AddWidgetPicker
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        definitions={layout.pickerDefinitions}
        onPick={layout.addWidget}
        onPickWithConfig={layout.addWidgetWithConfig}
        onAskLucius={onAskLucius}
        onAdded={setToastMsg}
      />

      <OvToast message={toastMsg} onDone={() => setToastMsg(null)} />

      {addingSection && (
        <Modal
          open
          onClose={() => setAddingSection(false)}
          title={t('dashboard.overview.addSection')}
          size="sm"
          className="ov-section-prompt"
          footer={
            <div className="ov-section-prompt-actions">
              <Button size="sm" variant="ghost" onClick={() => setAddingSection(false)}>
                {t('dashboard.overview.cancel')}
              </Button>
              <Button
                size="sm"
                variant="primary"
                onClick={() => {
                  layout.addSection(sectionName || t('dashboard.overview.defaultSection'))
                  setSectionName('')
                  setAddingSection(false)
                }}
              >
                {t('dashboard.overview.add')}
              </Button>
            </div>
          }
        >
          <input
            className="ui-input"
            data-autofocus
            placeholder={t('dashboard.overview.sectionName')}
            value={sectionName}
            onChange={(e) => setSectionName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                layout.addSection(sectionName || t('dashboard.overview.defaultSection'))
                setSectionName('')
                setAddingSection(false)
              }
            }}
          />
        </Modal>
      )}

      {confirmDeleteViewId &&
        (() => {
          const v = layout.views.find((x) => x.viewId === confirmDeleteViewId)
          const name = v?.name || t('dashboard.overview.thisView')
          return (
            <Modal
              open
              onClose={() => setConfirmDeleteViewId(null)}
              title={t('dashboard.overview.deleteViewTitle', { name })}
              size="sm"
              className="ov-confirm"
              footer={
                <div className="ov-confirm-actions">
                  <Button size="sm" variant="ghost" onClick={() => setConfirmDeleteViewId(null)}>
                    {t('dashboard.overview.cancel')}
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={() => {
                      layout.deleteView(confirmDeleteViewId)
                      setConfirmDeleteViewId(null)
                    }}
                  >
                    {t('dashboard.overview.deleteView')}
                  </Button>
                </div>
              }
            >
              <Text as="p" size="sm" tone="muted">
                {t('dashboard.overview.deleteViewBody')}
              </Text>
            </Modal>
          )
        })()}
    </>
  )
}
