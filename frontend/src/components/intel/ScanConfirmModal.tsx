import { Button, Cluster, Modal, Text } from '../ui'
import { useT } from '../../i18n'

export function ScanConfirmModal({
  open,
  onCancel,
  onConfirm,
}: {
  open: boolean
  onCancel: () => void
  onConfirm: () => void
}) {
  const t = useT()
  return (
    <Modal
      open={open}
      onClose={onCancel}
      title={t('intel.scan.confirmTitle')}
      size="sm"
      footer={
        <Cluster justify="end" gap="--space-2">
          <Button variant="ghost" onClick={onCancel}>
            {t('intel.scan.cancel')}
          </Button>
          <Button variant="primary" onClick={onConfirm}>
            {t('intel.scan.scanNow')}
          </Button>
        </Cluster>
      }
    >
      <Text size="sm">{t('intel.scan.confirmBody')}</Text>
    </Modal>
  )
}
