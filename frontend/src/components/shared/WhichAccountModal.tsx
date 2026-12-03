import { useState } from 'react'
import { Button, Cluster, Modal, Select } from '../ui'
import { ArrowRight } from '../../ui/icons'
import { useT } from '../../i18n'

export interface WriteTarget {
  positionId: string
  accountId: string
  accountName: string
}

interface Props {
  targets: WriteTarget[]
  onPick: (target: WriteTarget) => void
  onClose: () => void
}

export function WhichAccountModal({ targets, onPick, onClose }: Props) {
  const tr = useT()
  const only = targets[0]
  const [chosen, setChosen] = useState(targets.length === 1 && only ? only.positionId : '')
  const selected = targets.find((t) => t.positionId === chosen)
  return (
    <Modal
      open
      onClose={onClose}
      title={tr('shared.whichAccount.title')}
      size="sm"
      footer={
        <Cluster justify="end">
          <Button variant="ghost" size="sm" onClick={onClose}>
            {tr('shared.whichAccount.cancel')}
          </Button>
          <Button
            variant="primary"
            size="sm"
            disabled={!selected}
            onClick={() => selected && onPick(selected)}
          >
            {tr('shared.whichAccount.continue')}
            <ArrowRight size={14} aria-hidden="true" />
          </Button>
        </Cluster>
      }
    >
      <p className="ui-confirm-body">{tr('shared.whichAccount.body')}</p>
      <label className="disposal-deposit">
        {tr('shared.whichAccount.account')}
        <Select
          placeholder={tr('shared.whichAccount.choose')}
          options={targets.map((t) => ({ value: t.positionId, label: t.accountName }))}
          value={chosen}
          onChange={(e) => setChosen(e.target.value)}
        />
      </label>
    </Modal>
  )
}
