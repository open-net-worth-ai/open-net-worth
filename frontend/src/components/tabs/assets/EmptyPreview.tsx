// The empty Assets page is the populated page with nothing in it yet: the same grid and card
// shapes, each card an empty slot that adds the thing it names. Account classes come first,
// as they do once filled, because their money arrives from Accounts rather than from here.
import type { AssetCategory } from '../../../types/assets'
import { Icons } from './icons'
import { useT } from '../../../i18n'
import { inSentence } from './detailsFacts'

interface Slot {
  key: string
  icon: string
  name: string
  hint: string
  color: string
  /** Accessible name; the visible label is just "Add". */
  label: string
  onPick: () => void
}

const ACCOUNT_SLOTS = [
  {
    key: 'cash',
    type: 'cash',
    nameKey: 'assets.class.cash.name',
    hintKey: 'assets.empty.cashHint',
    color: 'var(--cat-cash)',
    labelKey: 'assets.empty.addBank',
  },
  {
    key: 'investments',
    type: 'investment',
    nameKey: 'assets.class.investments.label',
    hintKey: 'assets.empty.investHint',
    color: 'var(--cat-invest)',
    labelKey: 'assets.empty.addBrokerage',
  },
  {
    key: 'retirement',
    type: 'retirement',
    nameKey: 'assets.class.retirement.label',
    hintKey: 'assets.empty.retirementHint',
    color: 'var(--cat-retirement)',
    labelKey: 'assets.empty.addRetirement',
  },
  {
    key: 'card',
    type: 'credit',
    nameKey: 'assets.empty.cards',
    hintKey: 'assets.empty.cardsHint',
    color: 'var(--contingent)',
    labelKey: 'assets.empty.addCard',
  },
]

// The built-in kinds a tile is offered for; each one's examples are assets.empty.hint.<key>.
const ASSET_HINTS = new Set(['property', 'vehicle', 'watch', 'art', 'metal', 'policy'])

// The tour lights the first slot of each kind.
const TOUR_TARGETS: Record<string, string> = {
  cash: 'assets-accounts',
  property: 'assets-things',
}

interface EmptyPreviewProps {
  cats: AssetCategory[]
  onAddAccount: (accountType: string) => void
  /** Null opens the wizard on its first step, every kind on offer. */
  onAddAsset: (category: string | null) => void
  /** Off for the populated page's "Add more", where accounts already have their own cards. */
  accounts?: boolean
}

export function EmptyPreview({
  cats,
  onAddAccount,
  onAddAsset,
  accounts = true,
}: EmptyPreviewProps) {
  const t = useT()
  const slots: Slot[] = [
    ...(accounts ? ACCOUNT_SLOTS : []).map((a) => ({
      key: a.key,
      color: a.color,
      name: t(a.nameKey),
      hint: t(a.hintKey),
      label: t(a.labelKey),
      icon: a.key,
      onPick: () => onAddAccount(a.type),
    })),
    ...cats
      .filter((c) => ASSET_HINTS.has(c.key))
      .map((c) => ({
        key: c.key,
        icon: c.key,
        name: c.label,
        hint: t(`assets.empty.hint.${c.key}`),
        color: c.color,
        label: t('assets.empty.addKind', { kind: inSentence(c.label) }),
        onPick: () => onAddAsset(c.key),
      })),
    // The tiles list the common kinds; this one says the list isn't the limit. It opens the
    // wizard at its first step, where every kind (and making your own) is on offer.
    {
      key: 'other',
      icon: 'other',
      name: t('assets.cat.other.label'),
      hint: t('assets.empty.custom'),
      color: 'var(--faint)',
      label: t('assets.empty.addAnother'),
      onPick: () => onAddAsset(null),
    },
  ]
  return (
    <div className="as-tiles">
      {slots.map((s) => (
        <button
          key={s.key}
          type="button"
          className="as-tile"
          aria-label={s.label}
          data-tour={TOUR_TARGETS[s.key]}
          onClick={s.onPick}
        >
          <span
            className="as-tile-thumb"
            style={{
              background: `color-mix(in srgb, ${s.color} 15%, var(--bg-2))`,
              borderColor: `color-mix(in srgb, ${s.color} 32%, var(--line))`,
              color: s.color,
            }}
          >
            {(Icons[s.icon] ?? Icons.other)!({ width: 18, height: 18 })}
          </span>
          <span className="as-tile-id">
            <span className="as-tile-nm">{s.name}</span>
            <span className="as-tile-ex">{s.hint}</span>
          </span>
          <span className="as-tile-plus" aria-hidden="true">
            {Icons.plus!({ width: 15, height: 15 })}
          </span>
        </button>
      ))}
    </div>
  )
}
