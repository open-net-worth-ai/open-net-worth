import type { FollowKind } from '../../../api/followedPortfolios'
import { t } from '../../../i18n'

// Every value is read when a screen renders (a getter or a function), never at module load, so
// it follows the interface language.
const K = 'intel.following.'
const s = (key: string, vars?: Record<string, string | number>) => t(K + key, vars)
const kindWord = (kind: FollowKind) =>
  kind === 'house_member' ? 'member' : kind === 'etf_daily' ? 'etf' : 'fund'
const RANGE_KEYS = ['1W', '1M', '3M', '6M', 'YTD', '1Y', '2Y', '3Y']

export const COPY = {
  get discoverTitle() {
    return s('discoverTitle')
  },
  get filterLabel() {
    return s('filterLabel')
  },
  get filterTitle() {
    return s('filterTitle')
  },
  get showLabel() {
    return s('showLabel')
  },
  get sortTitle() {
    return s('sortTitle')
  },
  get holdingsFilterLabel() {
    return s('holdingsFilterLabel')
  },
  get filterAllHoldings() {
    return s('filterAllHoldings')
  },
  get filterOwned() {
    return s('filterOwned')
  },
  get holdingsSearch() {
    return s('holdingsSearch')
  },
  noHoldingMatch: (q: string) => s('noHoldingMatch', { q }),
  get periodLabel() {
    return s('periodLabel')
  },
  get noMovesInPeriod() {
    return s('noMovesInPeriod')
  },
  get tradeDetails() {
    return s('tradeDetails')
  },
  tradeDetailsOf: (symbol: string) => s('tradeDetailsOf', { symbol }),
  /** The overview chart's headline: what the figure beside it is the return OF. */
  get allMovesTitle() {
    return s('allMovesTitle')
  },
  get latestTitle() {
    return s('latestTitle')
  },
  get latestInfoLabel() {
    return s('latestInfoLabel')
  },
  get latestInfoTrades() {
    return s('latestInfoTrades')
  },
  get latestInfoReport() {
    return s('latestInfoReport')
  },
  get allMovesSection() {
    return s('allMovesSection')
  },
  get backToAllMoves() {
    return s('backToAllMoves')
  },
  get bySectorTitle() {
    return s('bySectorTitle')
  },
  get legendSector() {
    return s('legendSector')
  },
  get legendStock() {
    return s('legendStock')
  },
  get legendWeight() {
    return s('legendWeight')
  },
  // The change in shares held since the previous report, across the slice's holdings.
  get legendChange() {
    return s('legendChange')
  },
  /** A sector (or stock) held for the first time this quarter. */
  get legendNew() {
    return s('legendNew')
  },
  get bySizeTitle() {
    return s('bySizeTitle')
  },
  allHoldingsTitle: (n: number) => s('allHoldingsTitle', { n }),
  get returnTitle() {
    return s('returnTitle')
  },
  /** A fund's dated trades: the filings it must make within 2 business days of each one. */
  get recentTrades() {
    return s('recentTrades')
  },
  /** A quarter's changes: from the quarterly report, which gives no trade days. */
  boughtReported: (day: string) => s('boughtReported', { day }),
  soldReported: (day: string) => s('soldReported', { day }),
  get youOwn() {
    return s('youOwn')
  },
  openStock: (symbol: string) => s('openStock', { symbol }),
  /** A range in words, after a figure: "+12.3% past year". */
  rangeWords: (range: string) =>
    RANGE_KEYS.includes(range) ? s(`range.${range}`) : s('range.sinceStart'),
  get breadcrumbLabel() {
    return s('breadcrumbLabel')
  },
  get cancel() {
    return s('cancel')
  },
  get save() {
    return s('save')
  },
  get tradesTitle() {
    return s('tradesTitle')
  },
  get form4Title() {
    return s('form4Title')
  },
  changesTitle: (kind: FollowKind) =>
    kind === 'etf_daily' ? s('changesTitleDaily') : s('changesTitleQuarter'),
  get noTicker() {
    return s('noTicker')
  },
  holdingActions: (symbol: string) => s('holdingActions', { symbol }),
  get tickerSetAction() {
    return s('tickerSetAction')
  },
  get tickerFixAction() {
    return s('tickerFixAction')
  },
  tickerFixFor: (symbol: string) => s('tickerFixFor', { symbol }),
  get tickerSetTitle() {
    return s('tickerSetTitle')
  },
  get tickerFixTitle() {
    return s('tickerFixTitle')
  },
  get tickerLabel() {
    return s('tickerLabel')
  },
  get tickerPlaceholder() {
    return s('tickerPlaceholder')
  },
  get tickerSearchLabel() {
    return s('tickerSearchLabel')
  },
  get tickerResultsLabel() {
    return s('tickerResultsLabel')
  },
  get tickerNoResults() {
    return s('tickerNoResults')
  },
  tickerUse: (symbol: string) => s('tickerUse', { symbol }),
  tickerFiledAs: (name: string) => s('tickerFiledAs', { name }),
  get tickerHelp() {
    return s('tickerHelp')
  },
  get tickerClearHelp() {
    return s('tickerClearHelp')
  },
  get tickerWatchesToo() {
    return s('tickerWatchesToo')
  },
  about: (f: { kind: FollowKind; name: string; subtitle: string }) =>
    f.kind === 'house_member'
      ? s('aboutMember', { name: f.name })
      : f.kind === 'etf_daily'
        ? s('aboutEtf', { name: f.name })
        : f.subtitle
          ? s('aboutFundRunBy', { name: f.name, by: f.subtitle })
          : s('aboutFund', { name: f.name }),
  get colStock() {
    return s('colStock')
  },
  get colChange() {
    return s('colChange')
  },
  get colShares() {
    return s('colShares')
  },
  get colTraded() {
    return s('colTraded')
  },
  get colFiled() {
    return s('colFiled')
  },
  get colDate() {
    return s('colDate')
  },
  get colAvgPrice() {
    return s('colAvgPrice')
  },
  get kpiValue() {
    return s('kpiValue')
  },
  get kpiCount() {
    return s('kpiCount')
  },
  get priceLabel() {
    return s('priceLabel')
  },
  /** A picked move's latest close, said as such: not the price they paid. */
  priceNow: (price: string) => s('priceNow', { price }),
  stocksCount: (n: number) => s('stocksCount', { n }),
  get kpiReturn() {
    return s('kpiReturn')
  },
  kpiSincePrevious: (change: string) => s('kpiSincePrevious', { change }),
  get colWeight() {
    return s('colWeight')
  },
  get colSharesHeld() {
    return s('colSharesHeld')
  },
  get colLastTrade() {
    return s('colLastTrade')
  },
  get sortLabel() {
    return s('sortLabel')
  },
  get noPriceSince() {
    return s('noPriceSince')
  },
  sectionsLabel: (name: string) => s('sectionsLabel', { name }),
  get activityFilter() {
    return {
      all: s('activityFilter.all'),
      buy: s('activityFilter.buy'),
      sell: s('activityFilter.sell'),
    }
  },
  openLabel: (name: string) => s('openLabel', { name }),
  /** After a card's return: a year of copying each report as it was filed. */
  get oneYear() {
    return s('oneYear')
  },
  get cardUnavailable() {
    return s('cardUnavailable')
  },
  get backToAll() {
    return s('backToAll')
  },
  crumbThis: (kind: FollowKind) => s(`crumbThis.${kindWord(kind)}`),
  get backToAllLabel() {
    return s('backToAllLabel')
  },
  get loadingPage() {
    return s('loadingPage')
  },
  /** A first look is slow because the app reads the source itself; the floating banner says
   *  so once the wait is real (the asset page's pattern). */
  fetchPageTitle: (kind: FollowKind, given: string) =>
    // Opened from its address alone, a page may not know the name until it loads.
    given.trim()
      ? s('fetchPageTitle', { name: given.trim() })
      : s(`fetchPageTitleThis.${kindWord(kind)}`),
  fetchPageSub: (kind: FollowKind, seconds: number) =>
    kind === 'fund_13f'
      ? s('fetchPageSub.fund', { seconds })
      : kind === 'house_member'
        ? s('fetchPageSub.member', { seconds })
        : s('fetchPageSub.etf', { seconds }),
  fetchCardsTitle: (n: number) => s('fetchCardsTitle', { n }),
  get fetchCardsSub() {
    return s('fetchCardsSub')
  },
  get searchSlowTitle() {
    return s('searchSlowTitle')
  },
  get searchSlowSub() {
    return s('searchSlowSub')
  },
  get pageErrorBody() {
    return s('pageErrorBody')
  },
  /** The date line names the source too: what was published, and when. */
  updated: (kind: FollowKind, day: string) => s(`updated.${kindWord(kind)}`, { day }),
  latestTrade: (day: string) => s('latestTrade', { day }),
  /** A Discover card's date line: one word for every source, as Moomoo's cards say it. */
  cardUpdated: (day: string) => s('cardUpdated', { day }),
  /** The snapshot every tab but Trading Activity is built on. */
  holdingsOn: (day: string) => s('holdingsOn', { day }),
  /** A fund's snapshot, named by the filing it comes from (hover: the day it describes). */
  quarterlyFiled: (day: string) => s('quarterlyFiled', { day }),
  /** The header's short form; the full wording is its tooltip. */
  filedShort: (day: string) => s('filedShort', { day }),
  holdingsAsOf: (day: string) => s('holdingsAsOf', { day }),
  disclosedOn: (day: string) => s('disclosedOn', { day }),
  /** A quarter whose filing deadline passed with no holdings report from them. */
  notDisclosed: (quarter: string) => s('notDisclosed', { quarter }),
  get watch() {
    return s('watch')
  },
  get watching() {
    return s('watching')
  },
  get watchLabel() {
    return s('watchLabel')
  },
  get unwatchLabel() {
    return s('unwatchLabel')
  },
  get unwatch() {
    return s('unwatch')
  },
  /** Said once after the bell is tapped, so the tap is never silent. */
  watchedNotice: (kind: FollowKind, name: string) => s(`watchedNotice.${kindWord(kind)}`, { name }),
  unwatchedNotice: (name: string) => s('unwatchedNotice', { name }),
  get tabActivity() {
    return s('tabActivity')
  },
  // The tab with who they are, their key figures and what they hold (owner, 2026-11-13).
  get tabHoldings() {
    return s('tabHoldings')
  },
  get tabOverview() {
    return s('tabOverview')
  },
  get tabCompare() {
    return s('tabCompare')
  },
  aboutLabel: (name: string) => s('aboutLabel', { name }),
  get aboutMore() {
    return s('aboutMore')
  },
  get aboutLess() {
    return s('aboutLess')
  },
  /** Since the day it became public: the first day a copier could have acted. */
  sinceFiled: (_source: string, day: string) => s('sinceFiled', { day }),
  get sinceFiledCol() {
    return s('sinceFiledCol')
  },

  get listTitle() {
    return s('listTitle')
  },
  get follow() {
    return s('follow')
  },
  get followShort() {
    return s('followShort')
  },
  get loadingList() {
    return s('loadingList')
  },
  get listErrorTitle() {
    return s('listErrorTitle')
  },
  get listErrorBody() {
    return s('listErrorBody')
  },
  get dialogIntro() {
    return s('dialogIntro')
  },
  get searchLabel() {
    return s('searchLabel')
  },
  get searchPlaceholder() {
    return s('searchPlaceholder')
  },
  get featured() {
    return s('featured')
  },
  results: (q: string) => s('results', { q }),
  get followAction() {
    return s('followAction')
  },
  get following() {
    return s('following')
  },
  get followBusy() {
    return s('followBusy')
  },
  get tryAgain() {
    return s('tryAgain')
  },
  get fetching() {
    return s('fetching')
  },
  followFailed: (name: string, why: string) => s('followFailed', { name, why }),
  get searching() {
    return s('searching')
  },
  get searchErrorTitle() {
    return s('searchErrorTitle')
  },
  get searchErrorBody() {
    return s('searchErrorBody')
  },
  get searchingFilings() {
    return s('searchingFilings')
  },
  noMatch: (q: string) => s('noMatch', { q }),
  get close() {
    return s('close')
  },
  get fund() {
    return s('fund')
  },
  get member() {
    return s('member')
  },
  get memberShort() {
    return s('memberShort')
  },
  get upToDate() {
    return s('upToDate')
  },
  get outOfDate() {
    return s('outOfDate')
  },
  get couldNotUpdate() {
    return s('couldNotUpdate')
  },
  get noDataYet() {
    return s('noDataYet')
  },
  get estimated() {
    return s('estimated')
  },
  /** The key figures atop Holdings: a small name over each. */
  get figValue() {
    return s('figValue')
  },
  get figStocks() {
    return s('figStocks')
  },
  get figFiled() {
    return s('figFiled')
  },
  get figHoldingsOn() {
    return s('figHoldingsOn')
  },
  get figLatestTrade() {
    return s('figLatestTrade')
  },
  get estimatedSubtitle() {
    return s('estimatedSubtitle')
  },
  get refresh() {
    return s('refresh')
  },
  get unfollow() {
    return s('unfollow')
  },
  unfollowTitle: (name: string) => s('unfollowTitle', { name }),
  get unfollowBody() {
    return s('unfollowBody')
  },
  /** Stop watching while an Auto-copy of it is running: it would keep running every week. */
  unfollowAutoCopyBody: (n: number) => s('unfollowAutoCopyBody', { n }),
  unfollowPauseAutoCopy: (n: number) => s('unfollowPauseAutoCopy', { n }),
  unwatchedPausedNotice: (name: string) => s('unwatchedPausedNotice', { name }),
  unwatchedPauseFailed: (name: string) => s('unwatchedPauseFailed', { name }),
  staleFund: (age: string) => s('staleFund', { age: age.replace(/ ago$/, '') }),
  get staleMember() {
    return s('staleMember')
  },
  updateFailed: (error: string, asOf: string) => s('updateFailed', { error, asOf }),
  refreshFailed: (error: string) => s('refreshFailed', { error }),
  saveFailed: (error: string) => s('saveFailed', { error }),
  get loadFailedTitle() {
    return s('loadFailedTitle')
  },
  get nothingYetTitle() {
    return s('nothingYetTitle')
  },
  get nothingYetBody() {
    return s('nothingYetBody')
  },
  get holdingsTitle() {
    return s('holdingsTitle')
  },
  get mapBySector() {
    return s('mapBySector')
  },
  get mapByStock() {
    return s('mapByStock')
  },
  get showAll() {
    return s('showAll')
  },
  get notCounted() {
    return s('notCounted')
  },
  showAllTrades: (n: number) => s('showAllTrades', { n }),
  get refreshing() {
    return s('refreshing')
  },
  get viewFiling() {
    return s('viewFiling')
  },
  get viewReport() {
    return s('viewReport')
  },
  positionsAsOf: (day: string, age: string) =>
    age ? s('positionsAsOfAge', { day, age }) : s('positionsAsOf', { day }),
  lastReport: (day: string, age: string) => s('lastReport', { day, age }),
  checked: (ago: string) => s('checked', { ago }),
  checkedInfo: (when: string) => s('checkedInfo', { when }),
  moreActions: (name: string) => s('moreActions', { name }),
  get changeBasis() {
    return s('changeBasis')
  },
  get noTrades() {
    return s('noTrades')
  },
  unreadReports: (n: number) => s('unreadReports', { n }),
  unmatched: (n: number) => s('unmatched', { n }),
  get copyCta() {
    return s('copyCta')
  },
  get paperCopyCta() {
    return s('paperCopyCta')
  },
  get paperCopyPitch() {
    return s('paperCopyPitch')
  },
  get copyPitch() {
    return s('copyPitch')
  },
  get askLucius() {
    return s('askLucius')
  },
  get copyTrade() {
    return s('copyTrade')
  },
  copyTradeLabel: (what: string) => s('copyTradeLabel', { what }),
  askLabel: (name: string) => s('askLabel', { name }),
  get movesTitle() {
    return s('movesTitle')
  },
  get noMoves() {
    return s('noMoves')
  },
  showAllMoves: (n: number) => s('showAllMoves', { n }),
  get perfLine() {
    return s('perfLine')
  },
  perfOn: (day: string) => s('perfOn', { day }),
  get perfPeriodLabel() {
    return s('perfPeriodLabel')
  },
  /** After the return figure, the range in words. */
  returnWhen: (range: string) =>
    s('returnWhen', {
      range: RANGE_KEYS.includes(range) ? s(`range.${range}`) : s('range.allTime'),
    }),
  get yourPortfolio() {
    return s('yourPortfolio')
  },
  /** The Overview's "You vs." section: everything that compares them with your book. */
  vsTitle: (name: string) => s('vsTitle', { name }),
  get vsLoading() {
    return s('vsLoading')
  },
  get vsUnavailable() {
    return s('vsUnavailable')
  },
  /** "Your stocks & ETFs": your side of the comparison, limited to one band. */
  yourBand: (band: 'equity' | 'crypto' | 'commodity' | 'all_assets') => s(`yourBand.${band}`),
  get compareWith() {
    return s('compareWith')
  },
  // The menu changes only YOUR side, and says so: theirs is always their whole report.
  get compareAll() {
    return s('compareAll')
  },
  // Your investments plus what you own (a home, a car): shown only when you own one.
  get compareAllAssets() {
    return s('compareAllAssets')
  },
  get compareBand() {
    return {
      equity: s('compareBand.equity'),
      crypto: s('compareBand.crypto'),
      commodity: s('compareBand.commodity'),
      all_assets: s('compareBand.all_assets'),
    } as const
  },
  // Under the risk table when your line includes what you own.
  get riskOwnedAssetsCaveat() {
    return s('riskOwnedAssetsCaveat')
  },
  get riskTitle() {
    return s('riskTitle')
  },
  get riskSwings() {
    return s('riskSwings')
  },
  get riskSwingsTip() {
    return s('riskSwingsTip')
  },
  get riskWorstFall() {
    return s('riskWorstFall')
  },
  get riskWorstFallTip() {
    return s('riskWorstFallTip')
  },
  get riskBeta() {
    return s('riskBeta')
  },
  get riskBetaTip() {
    return s('riskBetaTip')
  },
  get riskExplain() {
    return s('riskExplain')
  },
  get riskSharpe() {
    return s('riskSharpe')
  },
  get riskYou() {
    return s('riskYou')
  },
  get riskThem() {
    return s('riskThem')
  },
  /** How your line and theirs move together, read as a sentence (Pearson, weekly). */
  riskCorrelation: (name: string, yours: string, c: number) => {
    const how = c >= 0.7 ? 'close' : c >= 0.3 ? 'partly' : c > -0.3 ? 'independent' : 'opposite'
    // `yours` is a label ("Your portfolio"); mid-sentence it starts in lower case.
    return s(`riskCorrelation.${how}`, {
      name,
      yours: yours.replace(/^\S/, (ch) => ch.toLowerCase()),
      c: c.toFixed(2),
    })
  },
  get riskTooShort() {
    return s('riskTooShort')
  },
  get overlapTitle() {
    return s('overlapTitle')
  },
  overlapLead: (shared: number, total: number, heldPct: string) =>
    s('overlapLead', { shared, total, heldPct }),
  overlapNone: (name: string) => s('overlapNone', { name }),
  get overlapSame() {
    return s('overlapSame')
  },
  get overlapShared() {
    return s('overlapShared')
  },
  get overlapTotal() {
    return s('overlapTotal')
  },
  overlapUnmatched: (n: number, pct: string) =>
    s('overlapUnmatched', { n: n.toLocaleString('en-US'), pct }),
  get overlapOfTheirs() {
    return s('overlapOfTheirs')
  },
  get overlapOfYours() {
    return s('overlapOfYours')
  },
  get overlapBoth() {
    return s('overlapBoth')
  },
  get overlapTheirs() {
    return s('overlapTheirs')
  },
  get overlapYours() {
    return s('overlapYours')
  },
  overlapMissing: (list: string) => s('overlapMissing', { list }),
  get spreadTitle() {
    return s('spreadTitle')
  },
  get sectorsTitle() {
    return s('sectorsTitle')
  },
  get topFiveTitle() {
    return s('topFiveTitle')
  },
  topFiveOf: (who: string) => s('topFiveOf', { who }),
  get spreadCount() {
    return s('spreadCount')
  },
  get spreadTop5() {
    return s('spreadTop5')
  },
  get spreadLargest() {
    return s('spreadLargest')
  },
  spreadLargestOf: (symbol: string) => s('spreadLargestOf', { symbol }),
  sectorsOf: (who: string) => s('sectorsOf', { who }),
  get sectorsRest() {
    return s('sectorsRest')
  },
  sectorsMore: (n: number) => s('sectorsMore', { n }),
  get sectorsLess() {
    return s('sectorsLess')
  },
  sectorStocks: (sector: string) => s('sectorStocks', { sector }),
  sectorShowAll: (n: number) => s('sectorShowAll', { n: n.toLocaleString() }),
  get loadingYours() {
    return s('loadingYours')
  },
  /** Your line starts after the range does: from your history's first day. */
  yourSince: (day: string) => s('yourSince', { day }),
  get holdingsShort() {
    return s('holdingsShort')
  },
  get perfLineToday() {
    return s('perfLineToday')
  },
  /** How the portfolio's line is worked out, on its name. */
  get perfLineCopiedTip() {
    return s('perfLineCopiedTip')
  },
  perfChartLabelFor: (line: string) => s('perfChartLabelFor', { line }),
  get perfCaption() {
    return {
      '1M': s('perfCaption.1M'),
      '6M': s('perfCaption.6M'),
      '12M': s('perfCaption.12M'),
      FILING: s('perfCaption.FILING'),
    }
  },
  // Each stock's own price return over the window (not the fund's gain on it).
  get perfColumn() {
    return {
      '1M': s('perfColumn.1M'),
      '6M': s('perfColumn.6M'),
      '12M': s('perfColumn.12M'),
      FILING: s('perfColumn.FILING'),
    }
  },
  get perfInfo() {
    const past = (window: string) => s('perfInfoPast', { window })
    return {
      '1M': past(s('perfWindow.1M')),
      '6M': past(s('perfWindow.6M')),
      '12M': past(s('perfWindow.12M')),
      FILING: s('perfInfo.FILING'),
    }
  },
  get perfUnavailable() {
    return s('perfUnavailable')
  },
  get perfErrorTitle() {
    return s('perfErrorTitle')
  },
  get perfErrorBody() {
    return s('perfErrorBody')
  },
  get sinceTradeHead() {
    return s('sinceTradeHead')
  },
  get sinceTradeTitle() {
    return s('sinceTradeTitle')
  },
  get galleryTitle() {
    return s('galleryTitle')
  },
  get gallerySub() {
    return s('gallerySub')
  },
  get gallerySearch() {
    return s('gallerySearch')
  },
  get notAdvice() {
    return s('notAdvice')
  },
}

// Prompts Lucius reads and acts on: kept in English, the language its tools are written in.
export const askPrompt = (name: string) =>
  `What does ${name} hold, what changed in the latest filing, and how does it compare with my own portfolio?` // i18n-ignore

const COPY_TRADE_STEPS =
  'Check my broker account and what I already hold, suggest a size that makes sense for me, then draft the order with my broker for me to approve. If no broker is connected, tell me what to connect.' // i18n-ignore

/** Sent to Lucius by a row's "Copy trade": one trade, now, sized for the owner. */
export const copyTradePrompt = (who: string, what: string) =>
  `I want to copy this trade from ${who}: ${what}. ${COPY_TRADE_STEPS}` // i18n-ignore
