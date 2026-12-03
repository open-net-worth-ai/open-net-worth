import { t } from '../../../i18n'

/** Who the featured portfolios are: a sentence or two each, written once and kept to what is
 *  widely documented about the investor or institution (their role and approach, never a holding
 *  or a figure, which the page reads from the filings). A portfolio not listed here gets no
 *  profile: the description then rests on its data alone, never on a guess. Keyed by
 *  "<kind>:<source_ref>", the follow's own identity; the words live in the intel catalog under
 *  `intel.following.profile.<id>` (the id with every non-word character as `_`). */
const PROFILE_IDS = new Set([
  'fund_13f:1067983',
  'fund_13f:1336528',
  'fund_13f:1350694',
  'fund_13f:1697748',
  'fund_13f:1536411',
  'fund_13f:1656456',
  'fund_13f:1061768',
  'fund_13f:1040273',
  'fund_13f:1167483',
  'fund_13f:1029160',
  'fund_13f:921669',
  'fund_13f:1709323',
  'fund_13f:1021944',
  'fund_13f:949509',
  'fund_13f:1037389',
  'fund_13f:1423053',
  'fund_13f:1791786',
  'fund_13f:1135730',
  'fund_13f:1103804',
  'fund_13f:1061165',
  'fund_13f:1096343',
  'fund_13f:1056831',
  'fund_13f:1166559',
  'fund_13f:1112520',
  'fund_13f:1345471',
  'fund_13f:1517137',
  'fund_13f:1541617',
  'fund_13f:1747057',
  'fund_13f:1798849',
  'fund_13f:1045810',
  'house_member:pelosi|nancy',
  'house_member:gottheimer|josh',
  'house_member:moskowitz|jared',
  'house_member:hern|kevin',
  'house_member:wasserman schultz|debbie',
  'etf_daily:ARKK',
  'etf_daily:ARKW',
])

/** The written profile of a featured portfolio, in the interface language; undefined if none. */
export function profileOf(id: string): string | undefined {
  return PROFILE_IDS.has(id) ? t(`intel.following.profile.${id.replace(/\W/g, '_')}`) : undefined
}
