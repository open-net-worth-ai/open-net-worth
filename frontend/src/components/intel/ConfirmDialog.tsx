import { Modal, Button, Text } from '../ui'
import { useT } from '../../i18n'

export interface ConfirmSpec {
  title: string
  body: string
  confirmLabel?: string
  onConfirm: () => void
}

export function ConfirmDialog({ spec, onCancel }: { spec: ConfirmSpec; onCancel: () => void }) {
  const t = useT()
  return (
    <Modal
      open
      onClose={onCancel}
      size="sm"
      title={spec.title}
      footer={
        <div className="intel-pa-footer-right">
          <Button variant="ghost" onClick={onCancel}>
            {t('intel.confirm.cancel')}
          </Button>
          <Button variant="danger" onClick={spec.onConfirm}>
            {spec.confirmLabel ?? t('intel.confirm.delete')}
          </Button>
        </div>
      }
    >
      <Text size="sm" tone="muted">
        {spec.body}
      </Text>
    </Modal>
  )
}
