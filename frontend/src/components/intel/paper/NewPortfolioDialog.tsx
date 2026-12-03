import { useState } from 'react'
import { Button, FormField, Modal, NumberField, RadioGroup, Select, TextField } from '../../ui'
import { fCurrency } from '../../../utils/format'
import { createPaperPortfolio } from '../../../api/paperTrading'
import { usePaperDefaults } from './usePaper'
import { useT } from '../../../i18n'

type StartWith = 'cash' | 'holdings' | 'followed'

export function NewPortfolioDialog({
  open,
  onClose,
  onCreated,
}: {
  open: boolean
  onClose: () => void
  onCreated: (id: string) => void
}) {
  const t = useT()
  const defaults = usePaperDefaults(open).data
  const ccy = defaults?.base_currency ?? 'USD'
  const [name, setName] = useState('')
  const [startWith, setStartWith] = useState<StartWith>('cash')
  const [preset, setPreset] = useState('mine')
  const [other, setOther] = useState('')
  const [followedId, setFollowedId] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const mine = defaults?.default_cash ?? 10000
  const cash = preset === 'mine' ? mine : preset === 'other' ? Number(other) : Number(preset)
  const needsCash = startWith !== 'holdings'
  const followed = defaults?.followed ?? []
  const ok = (!needsCash || cash > 0) && (startWith !== 'followed' || !!followedId) && !busy
  const whole = (n: number) => fCurrency(n, ccy, { maximumFractionDigits: 0 })

  async function create() {
    setBusy(true)
    setError(null)
    try {
      const out = await createPaperPortfolio({
        name: name.trim() || t('intel.paper.new.defaultName'),
        start_with: startWith,
        ...(needsCash ? { cash } : {}),
        ...(startWith === 'followed' ? { followed_id: followedId } : {}),
      })
      onCreated(out.portfolio.id)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('intel.paper.new.title')}
      size="md"
      footer={
        <>
          <Button size="sm" variant="secondary" onClick={onClose}>
            {t('intel.paper.cancel')}
          </Button>
          <Button
            size="sm"
            variant="primary"
            disabled={!ok}
            loading={busy}
            onClick={() => void create()}
          >
            {t('intel.paper.new.create')}
          </Button>
        </>
      }
    >
      <div className="paper-form">
        <FormField label={t('intel.paper.name')} htmlFor="pp-name">
          <TextField
            id="pp-name"
            placeholder={t('intel.paper.new.defaultName')}
            value={name}
            maxLength={80}
            onChange={(e) => setName(e.target.value)}
          />
        </FormField>
        <FormField label={t('intel.paper.new.startWith')}>
          <RadioGroup
            name="pp-start"
            value={startWith}
            onChange={(v) => setStartWith(v as StartWith)}
            options={[
              { value: 'cash', label: t('intel.paper.new.cash') },
              {
                value: 'holdings',
                label: t('intel.paper.new.copyHoldings'),
                description: t('intel.paper.new.copyHoldingsHint'),
              },
              {
                value: 'followed',
                label: t('intel.paper.new.followed'),
                description: followed.length
                  ? t('intel.paper.new.followedHint')
                  : t('intel.paper.new.followedNone'),
                disabled: followed.length === 0,
              },
            ]}
          />
        </FormField>
        {startWith === 'followed' && (
          <FormField label={t('intel.paper.new.portfolio')} htmlFor="pp-followed">
            <Select
              id="pp-followed"
              placeholder={t('intel.paper.new.choosePortfolio')}
              value={followedId}
              onChange={(e) => setFollowedId(e.target.value)}
              options={followed.map((f) => ({ value: f.id, label: f.name }))}
            />
          </FormField>
        )}
        {needsCash && (
          <FormField label={t('intel.paper.new.startingCash')}>
            <RadioGroup
              name="pp-cash"
              value={preset}
              onChange={setPreset}
              options={[
                { value: 'mine', label: t('intel.paper.new.sameAsYours', { amount: whole(mine) }) },
                { value: '10000', label: whole(10000) },
                { value: '100000', label: whole(100000) },
                { value: 'other', label: t('intel.paper.new.otherAmount') },
              ]}
            />
          </FormField>
        )}
        {needsCash && preset === 'other' && (
          <FormField label={t('intel.paper.new.amount', { ccy })} htmlFor="pp-amount">
            <NumberField
              id="pp-amount"
              min={1}
              value={other}
              onChange={(e) => setOther(e.target.value)}
            />
          </FormField>
        )}
        {error && <div className="paper-next bad">{error}</div>}
      </div>
    </Modal>
  )
}
