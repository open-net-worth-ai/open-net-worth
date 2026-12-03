import '../following/following.css'

import { useState } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { ChevronDown, Plus, Wrench } from 'lucide-react'
import '../../tabs/automations.css'
import { LuciusMark } from '../../../ui/icons'
import { AutomationMenu } from '../../tabs/automations/AutomationMenu'
import { SearchBox } from '../following/Controls'
import type { PaperCard as Card } from '../../../api/paperTrading'
import { Button, EmptyState, ErrorState, TabSkeleton } from '../../ui'
import { Spark } from '../../../lucius/identity'
import { NewPortfolioDialog } from './NewPortfolioDialog'
import { PaperCard } from './PaperCard'
import { PaperPortfolioPage } from './PaperPortfolioPage'
import { usePaperList } from './usePaper'
import { useT } from '../../../i18n'

/** A portfolio matches when its name, idea, source, benchmark or a holding's symbol does. */
function matches(p: Card, needle: string): boolean {
  if (!needle) return true
  return [p.name, p.mandate?.goal, p.source_label, p.benchmark, ...p.weights.map((w) => w.symbol)]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()
    .includes(needle)
}

/** Intelligence › Paper Trading: your paper portfolios as cards; open one to trade on paper. */
export function PaperTab({ onAskLucius }: { onAskLucius?: (text: string) => void }) {
  const t = useT()
  const LUCIUS_PROMPT = t('intel.paper.tab.luciusPrompt')
  const list = usePaperList()
  // The open portfolio lives in the address (`?paper=<id>`), as Copy Trading's does: a reload
  // or a shared link opens it again, and Back returns to the list. Copy Trading's Paper-copy
  // lands here with it.
  const navigate = useNavigate()
  const search = useSearch({ strict: false }) as { paper?: string }
  const openId = search.paper || null
  const setOpenId = (id: string | null) =>
    void navigate({
      to: '/intel',
      search: ((prev: Record<string, unknown>) => ({
        ...prev,
        paper: id ?? undefined,
        tab: undefined,
      })) as never,
    } as never)
  const [creating, setCreating] = useState(false)
  const [showArchived, setShowArchived] = useState(false)
  const [query, setQuery] = useState('')

  if (openId)
    return (
      <PaperPortfolioPage
        id={openId}
        onBack={() => setOpenId(null)}
        onOpen={setOpenId}
        onAskLucius={onAskLucius}
      />
    )
  if (list.initialLoading)
    return <TabSkeleton variant="holdings" label={t('intel.paper.tab.loading')} header={false} />
  if (!list.data)
    return (
      <ErrorState
        title={t('intel.paper.tab.loadFailed')}
        message={t('intel.paper.tab.loadFailedHint')}
        onRetry={() => void list.refresh()}
      />
    )

  const { portfolios, archived } = list.data
  // Lucius has its own create tool, so it can set one up from an idea in plain words.
  const withLucius = onAskLucius && (
    <Button
      size="sm"
      variant="primary"
      className="fi-lucius"
      iconLeft={<Spark size={15} ariaHidden />}
      onClick={() => onAskLucius(LUCIUS_PROMPT)}
    >
      {t('intel.paper.tab.createWithLucius')}
    </Button>
  )
  const dialog = (
    <NewPortfolioDialog
      open={creating}
      onClose={() => setCreating(false)}
      onCreated={(id) => {
        setCreating(false)
        setOpenId(id)
      }}
    />
  )

  if (portfolios.length === 0 && archived.length === 0)
    return (
      <div className="fol-page">
        <EmptyState
          fill
          title={t('intel.paper.tab.emptyTitle')}
          body={t('intel.paper.tab.emptyBody')}
          action={
            <div className="paper-actions">
              {withLucius}
              <Button variant="primary" size="sm" onClick={() => setCreating(true)}>
                {t('intel.paper.tab.createManually')}
              </Button>
            </div>
          }
        />
        {dialog}
      </div>
    )

  const needle = query.trim().toLowerCase()
  const shown = (showArchived ? archived : portfolios).filter((p) => matches(p, needle))
  return (
    <div className="fol-page">
      <section className="fol-sec" aria-label={t('intel.paper.tab.sectionLabel')}>
        {/* Copy Trading's toolbar row (Investments' search, filling the row; it keeps itself
            above a phone's keyboard) with the Automations page's New menu beside it. */}
        <div className="fol-discover-bar">
          <SearchBox
            value={query}
            onChange={setQuery}
            label={t('intel.paper.tab.search')}
            placeholder={t('intel.paper.tab.searchPlaceholder')}
          />
          <AutomationMenu
            triggerClassName="a3-new-button"
            popoverClassName="a3-new-pop"
            label={t('intel.paper.new.title')}
            trigger={
              <>
                <Plus className="a3-toolbar-ic" size={14} aria-hidden="true" />
                <span className="a3-toolbar-label">{t('intel.paper.new.title')}</span>
                <ChevronDown
                  className="a3-toolbar-chevron"
                  size={12}
                  strokeWidth={1.7}
                  aria-hidden="true"
                />
              </>
            }
            items={[
              ...(onAskLucius
                ? [
                    {
                      label: t('intel.paper.tab.createWithLucius'),
                      icon: (
                        <span className="a3-menu-ic lucius">
                          <LuciusMark size={13} aria-hidden="true" />
                        </span>
                      ),
                      onSelect: () => onAskLucius(LUCIUS_PROMPT),
                    },
                  ]
                : []),
              {
                label: t('intel.paper.tab.createManually'),
                icon: (
                  <span className="a3-menu-ic">
                    <Wrench size={14} aria-hidden="true" />
                  </span>
                ),
                onSelect: () => setCreating(true),
              },
            ]}
          />
        </div>
        {shown.length > 0 ? (
          <div className="fol-cards">
            {shown.map((p) => (
              <PaperCard key={p.id} p={p} onOpen={() => setOpenId(p.id)} />
            ))}
          </div>
        ) : (
          <p className="fol-by">
            {needle
              ? t('intel.paper.tab.noMatch', { query: query.trim() })
              : t('intel.paper.tab.noActive')}
          </p>
        )}
        {archived.length > 0 && (
          <Button variant="ghost" size="sm" onClick={() => setShowArchived((v) => !v)}>
            {showArchived
              ? t('intel.paper.tab.backToActive')
              : t('intel.paper.tab.archived', { n: archived.length })}
          </Button>
        )}
      </section>
      {dialog}
    </div>
  )
}
