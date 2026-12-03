// WatchColumnsModal — Manage Columns for the Watchlist table: tick a column on (it joins the end)
// or off, grouped the way a broker groups them; the shown columns can be nudged left/right.

import { Button, Checkbox, Modal } from '../../ui'
import { ChevronLeft, ChevronRight } from '../../../ui/icons'
import {
  DEFAULT_WATCH_COLUMNS,
  WATCH_COLUMN_GROUPS,
  WATCH_COLUMNS,
  WATCH_GROUP_KEYS,
  columnsFor,
} from './watchColumns'
import { useT } from '../../../i18n'

interface Props {
  open: boolean
  value: string[]
  onChange: (keys: string[]) => void
  onClose: () => void
}

export function WatchColumnsModal({ open, value, onChange, onClose }: Props) {
  const t = useT()
  const toggle = (key: string) =>
    onChange(value.includes(key) ? value.filter((k) => k !== key) : [...value, key])
  const move = (i: number, by: -1 | 1) => {
    const next = [...value]
    const j = i + by
    if (j < 0 || j >= next.length) return
    ;[next[i], next[j]] = [next[j]!, next[i]!]
    onChange(next)
  }
  const shown = columnsFor(value)

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('investments.watchColumnsModal.title')}
      subtitle={t('investments.watchColumnsModal.subtitle')}
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={() => onChange(DEFAULT_WATCH_COLUMNS)}>
            {t('investments.watchColumnsModal.reset')}
          </Button>
          <Button variant="primary" size="sm" onClick={onClose}>
            {t('investments.watchColumnsModal.done')}
          </Button>
        </>
      }
    >
      <div className="mk-wcols">
        <section>
          <h4 className="mk-wcols-h">{t('investments.watchColumnsModal.shown')}</h4>
          {shown.length === 0 ? (
            <p className="mk-wcols-empty">{t('investments.watchColumnsModal.empty')}</p>
          ) : (
            <ol className="mk-wcols-order">
              {shown.map((c, i) => (
                <li key={c.key} className="mk-wcols-chip">
                  <button
                    type="button"
                    aria-label={t('investments.watchColumnsModal.moveLeft', {
                      column: t(c.labelKey),
                    })}
                    disabled={i === 0}
                    onClick={() => move(i, -1)}
                  >
                    <ChevronLeft size={13} aria-hidden="true" />
                  </button>
                  <span>{t(c.labelKey)}</span>
                  <button
                    type="button"
                    aria-label={t('investments.watchColumnsModal.moveRight', {
                      column: t(c.labelKey),
                    })}
                    disabled={i === shown.length - 1}
                    onClick={() => move(i, 1)}
                  >
                    <ChevronRight size={13} aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ol>
          )}
        </section>
        {WATCH_COLUMN_GROUPS.map((g) => (
          <section key={g}>
            <h4 className="mk-wcols-h">{t(WATCH_GROUP_KEYS[g])}</h4>
            <div className="mk-wcols-grid">
              {WATCH_COLUMNS.filter((c) => c.group === g).map((c) => (
                <Checkbox
                  key={c.key}
                  id={`wcol-${c.key}`}
                  label={t(c.labelKey)}
                  checked={value.includes(c.key)}
                  onChange={() => toggle(c.key)}
                />
              ))}
            </div>
          </section>
        ))}
      </div>
    </Modal>
  )
}
