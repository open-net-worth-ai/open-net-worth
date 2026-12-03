import { useState } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { ActionMenu, Button, ConfirmDialog, ErrorState, PageTabs, TabSkeleton, Tag } from '../../ui'
import { AutopilotTag } from './AutopilotTag'
import { Spark } from '../../../lucius/identity'
import { fCurrency, fDateTime, fTime } from '../../../utils/format'
import { SortTable, type Column } from '../following/SortTable'
import { NameCell } from '../following/NameCell'
import { SectorPie } from '../following/SectorPie'
import { Crumb } from '../following/Crumb'
import { signedPct, toneOf } from '../following/following.format'
import { Toast } from '../../tabs/accounts/Toast'
import { useAssetNav } from '../../../state/assetNav'
import {
  cancelPaperOrder,
  deletePaperPortfolio,
  startOverPaperPortfolio,
  type OrderSide,
  type PaperAsset,
  type PaperHolding,
  type PaperOrder,
} from '../../../api/paperTrading'
import { EditPortfolioDialog } from './EditPortfolioDialog'
import { MandateTab } from './MandateTab'
import { AutopilotTab } from './AutopilotTab'
import { OrderTicket } from './OrderTicket'
import { PaperChart } from './PaperChart'
import { PaperSource } from './PaperSource'
import { usePaperPage } from './usePaper'
import { useT, type MessageKey, type TFunction } from '../../../i18n'

type Tab = 'holdings' | 'orders' | 'activity' | 'mandate' | 'autopilot'
const TABS: readonly Tab[] = ['holdings', 'orders', 'activity', 'mandate', 'autopilot']

const assetOfHolding = (h: PaperHolding): PaperAsset => ({
  asset_key: h.asset_key,
  kind: h.kind,
  kind_label: h.kind_label,
  symbol: h.symbol ?? h.name,
  name: h.name,
  currency: h.currency,
  unit: h.unit,
  exchange: null,
})

export function PaperPortfolioPage({
  id,
  onBack,
  onOpen,
  onAskLucius,
}: {
  id: string
  onBack: () => void
  onOpen: (id: string) => void
  onAskLucius?: (text: string) => void
}) {
  const t = useT()
  // The open tab lives in the address (?tab=), as on Copy Trading: a reload keeps it.
  const navigate = useNavigate()
  const search = useSearch({ strict: false }) as { tab?: string }
  const tab: Tab = TABS.find((x) => x === search.tab) ?? 'holdings'
  const setTab = (next: Tab) =>
    void navigate({
      to: '/intel',
      search: ((prev: Record<string, unknown>) => ({
        ...prev,
        tab: next === 'holdings' ? undefined : next,
      })) as never,
      replace: true,
    } as never)
  const [ticket, setTicket] = useState<{ asset?: PaperAsset; side?: OrderSide } | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [confirm, setConfirm] = useState<'over' | 'delete' | null>(null)
  const [editing, setEditing] = useState(false)
  // A sector picked on the ring lists only its holdings, as on Copy Trading.
  const [sector, setSector] = useState<string | null>(null)
  const { openAsset } = useAssetNav()
  const [pollOpen, setPollOpen] = useState(false)
  const page = usePaperPage(id, pollOpen)
  const data = page.data
  // Poll while an order waits, or while a review runs or is about to: its memo and trades
  // then appear on their own.
  const hasOpen = (data?.figures.open_orders ?? 0) > 0 || !!data?.autopilot?.review_soon
  if (hasOpen !== pollOpen) setPollOpen(hasOpen)

  if (page.initialLoading)
    return <TabSkeleton variant="holdings" label={t('intel.paper.page.loading')} header={false} />
  if (!data)
    return (
      <div className="fol-page">
        <Crumb
          name={t('intel.paper.new.defaultName')}
          onBack={onBack}
          root={t('intel.paper.page.root')}
        />
        <ErrorState
          message={t('intel.paper.page.loadFailed')}
          onRetry={() => void page.refresh()}
        />
      </div>
    )

  const p = data.portfolio
  const f = data.figures
  const ccy = p.home_currency
  const money = (n: number | null) => (n == null ? '—' : fCurrency(n, ccy))
  const archived = p.status !== 'active'
  const shownHoldings = sector ? data.holdings.filter((h) => h.sector === sector) : data.holdings
  const run = async (fn: () => Promise<unknown>, done?: string) => {
    try {
      await fn()
      if (done) setNotice(done)
    } catch (e) {
      setNotice((e as Error).message)
    }
  }
  const menu = [
    { label: t('intel.paper.page.edit'), onSelect: () => setEditing(true) },
    ...(archived
      ? []
      : [{ label: t('intel.paper.page.startOver'), onSelect: () => setConfirm('over') }]),
    {
      label: t('intel.paper.page.delete'),
      tone: 'danger' as const,
      onSelect: () => setConfirm('delete'),
    },
  ]
  const goLive = () => onAskLucius?.(t('intel.paper.page.goLivePrompt', { name: p.name }))

  return (
    <div className="fol-page">
      <Crumb name={p.name} onBack={onBack} root={t('intel.paper.page.root')} />
      <Toast message={notice} onDone={() => setNotice(null)} />
      <div className="fol-tabs-sticky">
        <header className="fol-head">
          <div className="fol-id">
            <h2 className="fol-title paper-title">
              <span className="fol-title-name">{p.name}</span>
              <Tag>{t('intel.paper.tag')}</Tag>
              {data.autopilot?.mode === 'auto' && <AutopilotTag />}
              <span className="fol-title-by">
                {p.source && (
                  <>
                    <PaperSource source={p.source} />
                    {' · '}
                  </>
                )}
                {t('intel.paper.card.day', { n: p.day_count })}
                {p.run_no > 1 ? ` · ${t('intel.paper.card.run', { n: p.run_no })}` : ''}
                {archived ? ` · ${t('intel.paper.page.archived')}` : ''}
              </span>
            </h2>
          </div>
          <div className="fol-icons">
            <ActionMenu
              label={t('intel.paper.page.moreActions', { name: p.name })}
              title={p.name}
              items={menu}
            />
          </div>
          {!archived && (
            <div className="fol-cta paper-actions">
              {/* Lucius takes it to real money through your broker, so it is the app's Lucius
                  action: the primary button in Lucius's colour with its Spark. */}
              {onAskLucius && (
                <Button
                  size="sm"
                  variant="primary"
                  className="fi-lucius"
                  iconLeft={<Spark size={15} ariaHidden />}
                  onClick={goLive}
                >
                  {t('intel.paper.page.goLive')}
                </Button>
              )}
              <Button size="sm" variant="primary" onClick={() => setTicket({})}>
                {t('intel.paper.page.paperTrade')}
              </Button>
            </div>
          )}
        </header>
        <PageTabs
          ariaLabel={t('intel.paper.page.sections', { name: p.name })}
          value={tab}
          onChange={setTab}
          tabs={[
            { key: 'holdings', label: t('intel.paper.page.tabHoldings') },
            {
              key: 'orders',
              label: t('intel.paper.page.tabOrders'),
              badge: f.open_orders || undefined,
            },
            { key: 'activity', label: t('intel.paper.page.tabActivity') },
            {
              key: 'mandate',
              label: t('intel.paper.edit.mandate'),
              badge: data.mandate?.broken || undefined,
            },
            { key: 'autopilot', label: t('intel.paper.autopilotTag') },
          ]}
        />
      </div>
      <div className="fol-tabpanel">
        {tab === 'holdings' && (
          // Three sections spaced as Copy Trading's are: figures and chart, By sector, the table.
          <div className="paper-sections">
            <div className="fol-sec">
              <div className="fol-keyfigs">
                <div className="fol-ret3 paper-figs">
                  {/* The returns are Performance's, under its chart: each figure is said once. */}
                  <Figure label={t('intel.paper.page.paperValue')} value={money(f.value)} />
                  <Figure label={t('intel.paper.page.cashLeft')} value={money(f.cash_home)} />
                </div>
              </div>
              <PaperChart id={id} name={p.name} benchmark={p.benchmark} orders={data.orders} />
            </div>
            {(data.sectors?.length ?? 0) > 1 && (
              <div className="fol-panel">
                <h2 className="fol-sec-title">{t('intel.paper.page.bySector')}</h2>
                <SectorPie
                  tiles={(data.sectors ?? []).map((s) => ({
                    key: s.sector,
                    label: s.sector,
                    weight: s.weight,
                    change: null,
                  }))}
                  picked={sector}
                  onPick={setSector}
                  bySector
                  label={t('intel.paper.page.sectorPieLabel')}
                />
              </div>
            )}
            <div className="fol-sec">
              {data.holdings.length > 0 && (
                // Copy Trading's title; a picked sector names itself instead.
                <h2 className="fol-sec-title">
                  {sector
                    ? `${sector} (${shownHoldings.length})`
                    : t('intel.paper.page.allHoldings', { n: data.holdings.length })}
                </h2>
              )}
              {data.holdings.length > 0 ? (
                <SortTable
                  label={t('intel.paper.page.holdingsLabel', { name: p.name })}
                  rows={shownHoldings}
                  rowKey={(h) => h.asset_key}
                  initialSort="value"
                  // A row opens its asset's own page, as on Holdings. A currency or a contract
                  // has no page of its own.
                  onRowClick={(h) => {
                    const instrumentId = h.asset_key.startsWith('inst:') ? h.asset_key.slice(5) : ''
                    if (instrumentId)
                      openAsset({
                        instrumentId,
                        // A stock's ticker opens its quote; anything else opens by its id.
                        ticker: h.kind === 'listed' ? (h.symbol ?? undefined) : undefined,
                        label: h.name,
                      })
                  }}
                  columns={holdingColumns(
                    (h, side) => setTicket({ asset: assetOfHolding(h), side }),
                    !archived,
                    money,
                    t,
                  )}
                />
              ) : (
                <p className="fol-by">{t('intel.paper.page.noHoldings')}</p>
              )}
            </div>
          </div>
        )}
        {tab === 'orders' && (
          <div className="fol-sec">
            {data.orders.length > 0 ? (
              <SortTable
                label={t('intel.paper.page.ordersLabel')}
                rows={data.orders}
                rowKey={(o) => o.id}
                columns={orderColumns(
                  (oid) =>
                    void run(() => cancelPaperOrder(oid), t('intel.paper.page.orderCancelled')),
                  t,
                )}
              />
            ) : (
              <p className="fol-by">{t('intel.paper.page.noOrders')}</p>
            )}
          </div>
        )}
        {tab === 'activity' && (
          <div className="fol-sec paper-feed">
            {data.activity.map((a) => (
              <div key={a.id} className="paper-feed-item">
                <div>
                  <div>{a.label}</div>
                  {a.note && (
                    <div className="note">{t('intel.paper.page.why', { note: a.note })}</div>
                  )}
                </div>
                <div className="when">{fDateTime(a.at)}</div>
              </div>
            ))}
          </div>
        )}
        {tab === 'mandate' && (
          <MandateTab
            status={data.mandate}
            onEdit={archived ? undefined : () => setEditing(true)}
          />
        )}
        {tab === 'autopilot' && data.autopilot && (
          <AutopilotTab
            // Remount after a save, so its fields start from what is stored.
            key={`${data.autopilot.mode}-${data.autopilot.cadence}-${data.autopilot.instructions}`}
            autopilot={data.autopilot}
            mandate={p.mandate}
            archived={archived}
            portfolioId={id}
            onEditMandate={() => setEditing(true)}
            onNotice={setNotice}
          />
        )}
      </div>
      {!archived && ticket && (
        // Rendered only while open, so each opening mounts a fresh form.
        <OrderTicket
          portfolioId={id}
          portfolioName={p.name}
          homeCurrency={ccy}
          open
          initial={ticket}
          onClose={() => setTicket(null)}
          onPlaced={(toast) => {
            setTicket(null)
            setNotice(toast)
          }}
        />
      )}
      {editing && (
        <EditPortfolioDialog
          id={id}
          name={p.name}
          mandate={p.mandate}
          onClose={() => setEditing(false)}
          onSaved={() => {
            setEditing(false)
            setNotice(t('intel.paper.page.saved'))
          }}
        />
      )}
      <ConfirmDialog
        data={
          confirm === 'over'
            ? {
                title: t('intel.paper.page.startOverTitle', { name: p.name }),
                body: t('intel.paper.page.startOverBody'),
                confirmLabel: t('intel.paper.page.startOver'),
              }
            : confirm === 'delete'
              ? {
                  title: t('intel.paper.page.deleteTitle', { name: p.name }),
                  body: t('intel.paper.page.deleteBody'),
                  confirmLabel: t('intel.paper.page.delete'),
                  danger: true,
                }
              : null
        }
        onConfirm={() => {
          const which = confirm
          setConfirm(null)
          if (which === 'over')
            void startOverPaperPortfolio(id).then(
              (out) => onOpen(out.portfolio.id),
              (e: Error) => setNotice(e.message),
            )
          if (which === 'delete')
            void deletePaperPortfolio(id).then(onBack, (e: Error) => setNotice(e.message))
        }}
        onCancel={() => setConfirm(null)}
      />
    </div>
  )
}

function Figure({
  label,
  value,
  tone,
  sub,
}: {
  label: string
  value: string
  tone?: string
  sub?: string
}) {
  return (
    <div className="fol-ret3-item">
      <span className="fol-ret3-l">{label}</span>
      <span className={`fol-ret3-v ${tone ?? ''}`}>{value}</span>
      {sub && <span className="fol-keyfig-chg">{sub}</span>}
    </div>
  )
}

function holdingColumns(
  trade: (h: PaperHolding, side: OrderSide) => void,
  canTrade: boolean,
  money: (n: number | null) => string,
  t: TFunction,
): Column<PaperHolding>[] {
  const cols: Column<PaperHolding>[] = [
    {
      key: 'asset',
      label: t('intel.paper.page.colAsset'),
      left: true,
      sortValue: (h) => h.name,
      cell: (h) => <NameCell symbol={h.symbol} name={h.name} held={false} />,
    },
    {
      key: 'qty',
      label: t('intel.paper.panel.colQuantity'),
      sortValue: (h) => h.quantity,
      cell: (h) => `${h.quantity.toLocaleString()}${h.unit ? ` ${h.unit}` : ''}`,
      wide: true,
    },
    {
      key: 'price',
      label: t('intel.paper.page.colPrice'),
      sortValue: (h) => h.price,
      cell: (h) => (
        <span>
          {h.price != null ? h.price.toLocaleString() : '—'}
          {h.basis_label && <span className="fol-by"> {h.basis_label}</span>}
        </span>
      ),
      wide: true,
    },
    {
      key: 'value',
      label: t('intel.paper.panel.colValue'),
      sortValue: (h) => h.value_home,
      cell: (h) => money(h.value_home),
      primary: true,
    },
    {
      key: 'ret',
      label: t('intel.paper.panel.colReturn'),
      sortValue: (h) => h.pnl_pct,
      cell: (h) => <span className={toneOf(h.pnl_pct)}>{signedPct(h.pnl_pct)}</span>,
      secondary: true,
    },
    {
      key: 'weight',
      label: t('intel.paper.page.colWeight'),
      sortValue: (h) => h.weight,
      cell: (h) => (h.weight != null ? `${(h.weight * 100).toFixed(1)}%` : '—'),
      wide: true,
    },
  ]
  if (canTrade)
    cols.push({
      key: 'act',
      label: '',
      action: true,
      cell: (h) => (
        // The row opens the asset's page: Trade is its own click.
        <span onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
          <Button
            size="dense"
            variant="secondary"
            disabled={!!h.frozen}
            onClick={() => trade(h, 'sell')}
          >
            {t('intel.paper.page.trade')}
          </Button>
        </span>
      ),
    })
  return cols
}

/** A filled order's fill time, muted after its status on the same line so every row keeps one
 *  height: "at 9:42 PM", with the date too when it filled on a later day than it was placed
 *  (one placed after the close fills at the open). */
function fillTime(o: PaperOrder, t: TFunction): string | null {
  if (!o.fill) return null
  const placed = new Date(o.placed_at)
  const filled = new Date(o.fill.filled_at)
  if (Number.isNaN(filled.getTime())) return null
  const sameDay = placed.toDateString() === filled.toDateString()
  return t('intel.paper.page.filledAt', {
    when: sameDay ? fTime(filled) : fDateTime(o.fill.filled_at),
  })
}

const STATUS_KEYS: Record<string, MessageKey> = {
  filled: 'intel.paper.page.statusFilled',
  cancelled: 'intel.paper.page.statusCancelled',
  rejected: 'intel.paper.page.statusRejected',
  expired: 'intel.paper.page.statusExpired',
}

function orderStatus(o: PaperOrder, t: TFunction): string {
  if (o.status === 'filled' && o.fill)
    return t('intel.paper.page.filledPrice', { price: o.fill.price.toFixed(2) })
  if (o.status !== 'open') {
    const key = STATUS_KEYS[o.status]
    return key ? t(key) : o.status.charAt(0).toUpperCase() + o.status.slice(1)
  }
  if (o.order_type === 'limit' && o.limit_price != null)
    return t('intel.paper.page.waitsFor', { price: o.limit_price.toFixed(2) })
  if (o.order_type === 'stop' && o.stop_price != null)
    return t('intel.paper.page.waitsFor', { price: o.stop_price.toFixed(2) })
  if (o.order_type === 'nav') return t('intel.paper.page.fillsAtNav')
  return t('intel.paper.page.waitsForOpen')
}

function orderColumns(cancel: (id: string) => void, t: TFunction): Column<PaperOrder>[] {
  return [
    {
      key: 'what',
      label: t('intel.paper.page.colOrder'),
      left: true,
      cell: (o) => (
        <span>
          <b>
            {o.side === 'buy' ? t('intel.paper.ticket.buy') : t('intel.paper.ticket.sell')}{' '}
            {o.quantity ?? ''} {o.symbol ?? o.name}
          </b>{' '}
          <span className="fol-by">
            {
              o.origin === 'owner'
                ? t('intel.paper.page.byYou')
                : o.origin === 'autopilot'
                  ? t('intel.paper.autopilotTag')
                  : 'Lucius' /* i18n-ignore */
            }
          </span>
        </span>
      ),
    },
    {
      key: 'type',
      label: t('intel.paper.page.colType'),
      cell: (o) =>
        o.order_type === 'limit'
          ? t('intel.paper.page.typeLimit', { price: o.limit_price?.toFixed(2) ?? '' })
          : o.order_type === 'stop'
            ? t('intel.paper.page.typeStop', { price: o.stop_price?.toFixed(2) ?? '' })
            : o.order_type === 'nav'
              ? t('intel.paper.page.typeNav')
              : t('intel.paper.ticket.market'),
      wide: true,
    },
    {
      key: 'placed',
      label: t('intel.paper.page.colPlaced'),
      sortValue: (o) => o.placed_at,
      cell: (o) => fDateTime(o.placed_at),
      secondary: true,
    },
    {
      key: 'status',
      label: t('intel.paper.page.colStatus'),
      primary: true,
      // A short status; the server's full sentence (why it waits, until when) is its tooltip.
      cell: (o) => {
        const at = fillTime(o, t)
        return (
          <span title={o.state_reason ?? undefined}>
            {orderStatus(o, t)}
            {at && <span className="paper-fill-when">{at}</span>}
          </span>
        )
      },
    },
    {
      key: 'act',
      label: '',
      action: true,
      cell: (o) =>
        o.status === 'open' ? (
          <Button size="dense" variant="ghost" onClick={() => cancel(o.id)}>
            {t('intel.paper.cancel')}
          </Button>
        ) : null,
    },
  ]
}
