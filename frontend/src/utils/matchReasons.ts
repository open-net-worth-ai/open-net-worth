// The duplicate matcher (backend/services/matching.py) explains each candidate in English, and
// the sentences are stored on review rows, so they are translated here from their fixed shapes.
// An unrecognised sentence (an older or newer server) is shown as the server wrote it.
import type { TFunction } from '../i18n'

type Reason = (m: RegExpMatchArray, t: TFunction) => string

const gap = (when: string, t: TFunction): string => {
  const m = when.match(/^(\d+)-day gap$/)
  return m ? t('dedup.reason.gapDays', { count: Number(m[1]) }) : t('dedup.reason.sameDay')
}

const SUFFIX: [string, string][] = [
  [' (unconfirmed route — review)', 'dedup.reason.suffixUnconfirmedRoute'],
  [' (fee-bearing transfer — review)', 'dedup.reason.suffixFee'],
  [' (categorized leg — review)', 'dedup.reason.suffixCategorized'],
]

const REASONS: [RegExp, Reason][] = [
  [
    /^opposite-direction legs across two accounts, same base amount & near date((?: \([^)]*— review\))*)$/,
    (m, t) =>
      SUFFIX.filter(([s]) => m[1]?.includes(s)).reduce(
        (text, [, key]) => t('dedup.reason.withSuffix', { reason: text, suffix: t(key) }),
        t('dedup.reason.oppositeLegs'),
      ),
  ],
  [/^same transfer route, same amount, near date$/, (_m, t) => t('dedup.reason.sameRoute')],
  [
    /^same amount, similar description, near date, different source$/,
    (_m, t) => t('dedup.reason.differentSource'),
  ],
  [
    /^This (debit|credit) entry matches one leg of an existing transfer\.$/,
    (m, t) => t(m[1] === 'debit' ? 'dedup.reason.echoDebit' : 'dedup.reason.echoCredit'),
  ],
  [/^shared reference (.+)$/, (m, t) => t('dedup.reason.sharedRef', { token: m[1] ?? '' })],
  [
    /^same account, exact original foreign amount, (same day|\d+-day gap) \(review\)$/,
    (m, t) => t('dedup.reason.foreignAmount', { when: gap(m[1] ?? '', t) }),
  ],
  [
    /^same account, same amount, (same day|\d+-day gap) — wording differs \(review\)$/,
    (m, t) => t('dedup.reason.wordingDiffers', { when: gap(m[1] ?? '', t) }),
  ],
  [
    /^same account, settled ([\d.]+)% off, (same day|\d+-day gap) — wording overlaps \((.*)\)$/,
    (m, t) =>
      t('dedup.reason.settledDrift', {
        pct: m[1] ?? '',
        when: gap(m[2] ?? '', t),
        words: m[3] ?? '',
      }),
  ],
  [
    /^exact external ref already present \((.+)\)$/,
    (m, t) => t('dedup.reason.externalRef', { ref: m[1] ?? '' }),
  ],
  [/^exact id$/, (_m, t) => t('dedup.reason.exactId')],
  [
    /^unique pairing in a complete statement window \(books-close\)$/,
    (_m, t) => t('dedup.reason.uniquePairing'),
  ],
  [/^Possible match with an existing transaction\.$/, (_m, t) => t('dedup.reason.possibleMatch')],
]

export function matchReasonText(reason: string, t: TFunction): string {
  for (const [re, build] of REASONS) {
    const m = reason.match(re)
    if (m) return build(m, t)
  }
  return reason
}
