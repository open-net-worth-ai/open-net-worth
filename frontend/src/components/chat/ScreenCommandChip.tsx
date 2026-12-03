// ScreenCommandChip — "View on Outlook →" action chip for a PARKED screen command
// (run_screen_command status:"parked"; block re-derived from the persisted tool pair on
// reload). Click RE-DISPATCHES the command onto the bus (sticky — it applies when the
// target screen registers) and navigates, so the chip works even after a reload with no
// SSE in sight. Routes resolve from this STATIC map keyed by the catalog's symbolic
// route — never a model-supplied URL.
import { LuciusMark } from '../../ui/LuciusMark'
import { useNavigate } from '@tanstack/react-router'
import { dispatchScreenCommand } from '../../lucius/bus'
import type { ScreenCommandInvocation } from '../../lucius/bus'
import { ArrowRight } from '../../ui/icons'
import { ConnectorSetupCard } from './ConnectorSetupCard'
import { useT } from '../../i18n'

// `to` must be the URL slug (router.tsx), NOT the tab id — the legacy alias routes
// (e.g. /transactions) redirect WITHOUT forwarding search params, which would drop
// the ?sub= deep-link and strand the parked command (review finding, 2026-07-11).
const ROUTES: Record<string, { labelKey: string; to: string; search?: Record<string, string> }> = {
  'plan-outlook': {
    labelKey: 'chat.screenCmd.viewOutlook',
    to: '/plan',
    search: { sub: 'outlook' },
  },
  automations: { labelKey: 'chat.screenCmd.reviewAutomation', to: '/automations' },
  connectors: { labelKey: 'chat.screenCmd.setUpConnector', to: '/connectors' },
}

export function ScreenCommandChip({
  command,
  route,
}: {
  command: ScreenCommandInvocation
  route?: string
}) {
  const t = useT()
  const navigate = useNavigate()
  const target = ROUTES[route ?? '']
  if (!target) return null
  const open = (opts?: { connect: boolean }) => {
    dispatchScreenCommand(
      opts?.connect ? { ...command, args: { ...command.args, connect: true } } : command,
    )
    void navigate({
      to: target.to,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      search: ((prev: any) => ({ ...prev, ...target.search })) as any,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any)
  }
  const chip = (
    <button type="button" className="screen-cmd-chip" onClick={() => open()}>
      <span className="screen-cmd-chip-glyph" aria-hidden="true">
        <LuciusMark size="1em" aria-hidden="true" />
      </span>
      {t(target.labelKey)}
      <span className="screen-cmd-chip-arrow" aria-hidden="true">
        <ArrowRight size={12} />
      </span>
    </button>
  )
  // A suggested connector gets a card naming it; an id we can't resolve keeps the plain chip.
  if (command.name === 'connectors.open_setup' && typeof command.args?.id === 'string') {
    return <ConnectorSetupCard id={command.args.id} onOpen={open} fallback={chip} />
  }
  return chip
}
