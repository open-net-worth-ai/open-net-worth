// budgetLens/SwitchMethodModal.tsx — the ONE confirmation every method switch goes through
// (the method menu stages it via useBudgetLens.requestSwitch; nothing POSTs a switch directly).
// Copy ported from the Budget Onboarding (cards) design's switch modal (owner, 2026-09-25):
// switching is non-destructive — the outgoing method's setup is kept, so it says so.
import { Button, Modal } from '../../../ui'
import { methodById } from './methodsData'
import type { BudgetLensState } from './useBudgetLens'
import { useT } from '../../../../i18n'

export function SwitchMethodModal({ lens }: { lens: BudgetLensState }) {
  const t = useT()
  const to = methodById(lens.switchTo)
  const fromMeta = methodById(lens.homeId)
  const fromName = fromMeta
    ? t(fromMeta.nameKey)
    : (lens.engines.find((e) => e.id === lens.homeId)?.name ?? '')
  // "Back" — this method was set up before, so its own setup is waiting as it was left.
  const back = !!to && !!lens.engines.find((e) => e.id === to.id)?.configured
  return (
    <Modal
      open={!!to}
      onClose={lens.cancelSwitch}
      size="sm"
      title={
        to
          ? t(back ? 'plan.lens.switch.titleBack' : 'plan.lens.switch.title', {
              name: t(to.nameKey),
            })
          : ''
      }
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={lens.cancelSwitch}>
            {t('plan.lens.switch.cancel')}
          </Button>
          <Button variant="primary" size="sm" loading={lens.switching} onClick={lens.confirmSwitch}>
            {t('plan.lens.switch.confirm')}
          </Button>
        </>
      }
    >
      {to && (
        <div className="bo-switch">
          <p className="bo-switch-p">
            {back
              ? t(
                  to.id === 'proportional'
                    ? 'plan.lens.switch.backProportional'
                    : 'plan.lens.switch.backZeroBased',
                  { from: fromName },
                )
              : t(
                  to.id === 'zero_based'
                    ? 'plan.lens.switch.newZeroBased'
                    : 'plan.lens.switch.newProportional',
                  { from: fromName },
                )}
          </p>
        </div>
      )}
    </Modal>
  )
}
