// @vitest-environment jsdom
//
// Sort, group and reorder in the Accounts sidebar, against a fake server that keeps one
// arrangement: what the owner picks shows at once, is saved, and is undone if the save fails.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { Sidebar, type SidebarTotals } from './Sidebar'
import { DEFAULT_ARRANGEMENT, type Arrangement } from './accountArrangement'
import { fromApiAccount } from './data'
import type { AccountGroup, ApiAccount } from './types'
import { useAccountArrangement } from './useAccountArrangement'
import { invalidateQueryCache, setCachedQueryData } from '../../../state/queryCache'

const { authFetch } = vi.hoisted(() => ({ authFetch: vi.fn() }))
vi.mock('../../../api/client', async (load) => ({
  ...(await load<typeof import('../../../api/client')>()),
  authFetch,
}))
const { mobile } = vi.hoisted(() => ({ mobile: { on: false } }))
vi.mock('../../../hooks/useIsMobile', () => ({ useIsMobile: () => mobile.on }))

const KEY = '/api/accounts/arrangement'
const account = (id: string, name: string, type: string, institution = '', balance = 0) =>
  fromApiAccount({
    id,
    name,
    type,
    institution,
    kind: type === 'loan' ? 'liability' : 'asset',
    currency: 'SGD',
    last_four: institution ? '4021' : null,
    balance,
    balance_base: balance,
    cleared_balance: balance,
    cleared_balance_base: balance,
  } as ApiAccount)

const CASH = [
  account('w', 'Wallet', 'cash', '', 10),
  account('n', 'Everyday', 'cash', 'Northbridge Bank', 900),
  account('a1', 'Savings', 'cash', 'Acme Bank', 100),
  account('a2', 'Bills', 'cash', 'Acme Bank', 200),
]
const LOANS = [account('l', 'Car loan', 'loan', '', -50)]
const group = (key: string, label: string, accounts: typeof CASH): AccountGroup => ({
  key,
  label,
  color: '#888888',
  accounts,
  totalBase: 0,
})
const GROUPS = [group('cash', 'Cash', CASH), group('loan', 'Loan', LOANS)]
const totals = {} as SidebarTotals

let server: Arrangement
let failSaves: boolean
const saves = () =>
  authFetch.mock.calls
    .filter(([, init]) => init?.method === 'PUT')
    .map(([, i]) => JSON.parse(i.body))
const onSaved = vi.fn()
const onFailed = vi.fn()

function Host() {
  const state = useAccountArrangement(onSaved, onFailed)
  return (
    <Sidebar
      accounts={[...CASH, ...LOANS]}
      groups={GROUPS}
      totals={{ ...totals, liabilities: 0 }}
      selectedId={null}
      netWorth={0}
      collapsed={false}
      onSelect={vi.fn()}
      onAdd={vi.fn()}
      onManagePayees={vi.fn()}
      arrangementState={state}
    />
  )
}

const names = () =>
  [...document.querySelectorAll('.acct-grp .acct-row-name')].map((n) => n.textContent)
const openMenu = async () =>
  fireEvent.click(await screen.findByRole('button', { name: /Sort and group accounts/ }))
const startReorder = async () => {
  await openMenu()
  fireEvent.click(screen.getByRole('button', { name: 'Reorder accounts' }))
  await screen.findByText('Drag to reorder')
}
const handle = (name: string) =>
  screen.getByRole('button', { name: new RegExp(`^Move ${name}\\.`) })

beforeEach(() => {
  mobile.on = false
  failSaves = false
  server = { ...DEFAULT_ARRANGEMENT }
  setCachedQueryData(KEY, server)
  authFetch.mockReset()
  onSaved.mockReset()
  onFailed.mockReset()
  authFetch.mockImplementation(async (url: string, init?: RequestInit) => {
    if (url !== KEY) return new Response('[]')
    if (init?.method === 'PUT') {
      if (failSaves) return new Response('no', { status: 500 })
      server = { ...server, ...JSON.parse(String(init.body)) }
    }
    return new Response(JSON.stringify(server))
  })
})
afterEach(() => {
  cleanup()
  invalidateQueryCache(KEY)
})

describe('sorting and grouping', () => {
  it('looks as it always has until something is picked', async () => {
    render(<Host />)
    await screen.findByRole('button', { name: /Sorted by: My order/ })
    expect(names()).toEqual(['Wallet', 'Everyday', 'Acme Bank• 2', 'Car loan'])
  })

  it('sorts at once, saves only the sort, and re-reads the accounts', async () => {
    render(<Host />)
    await openMenu()
    fireEvent.click(screen.getByRole('radio', { name: /Balance/ }))
    expect(names()).toEqual(['Everyday', 'Acme Bank• 2', 'Wallet', 'Car loan'])
    await waitFor(() => expect(onSaved).toHaveBeenCalled())
    expect(saves()).toEqual([{ sort: 'balance' }])
  })

  it('names the institution on each row once accounts are not grouped', async () => {
    render(<Host />)
    await openMenu()
    fireEvent.click(screen.getByRole('switch', { name: 'Group by institution' }))
    expect(names()).toEqual(['Wallet', 'Everyday', 'Savings', 'Bills', 'Car loan'])
    expect(screen.getByText('•••4021 · Northbridge Bank')).toBeTruthy()
    await waitFor(() => expect(saves()).toEqual([{ group_by_institution: false }]))
  })

  it('puts things back and says so when the save fails', async () => {
    failSaves = true
    render(<Host />)
    await openMenu()
    fireEvent.click(screen.getByRole('radio', { name: /Name/ }))
    await waitFor(() => expect(onFailed).toHaveBeenCalledTimes(1))
    await screen.findByRole('button', { name: /Sorted by: My order/ })
    expect(names()[0]).toBe('Wallet')
  })

  it('opens on the current sort, and Escape closes it back to the button', async () => {
    render(<Host />)
    await openMenu()
    const current = screen.getByRole('radio', { name: 'My order' })
    expect(document.activeElement).toBe(current)
    fireEvent.keyDown(current, { key: 'Escape' })
    expect(screen.queryByRole('radio')).toBeNull()
    expect(document.activeElement?.className).toContain('acct-sortbar-btn')
  })

  it('shows the plain list, with no menu, when the server does not know arrangements', async () => {
    setCachedQueryData(KEY, {})
    authFetch.mockImplementation(async () => new Response('{}'))
    render(<Host />)
    await act(async () => {})
    expect(names()[0]).toBe('Wallet')
    expect(screen.queryByRole('button', { name: /Sort and group/ })).toBeNull()
  })

  it('opens as a bottom sheet on a phone', async () => {
    mobile.on = true
    render(<Host />)
    await openMenu()
    const sheet = screen.getByRole('dialog', { name: 'Sort and group' })
    expect(sheet.className).toContain('kebab-sheet')
    expect(within(sheet).getAllByRole('radio')).toHaveLength(3)
  })
})

describe('reordering', () => {
  it('moves an account with the arrow keys and saves every account in the new order', async () => {
    render(<Host />)
    await startReorder()
    fireEvent.keyDown(handle('Everyday'), { key: 'ArrowUp' })
    expect(names().slice(0, 2)).toEqual(['Everyday', 'Wallet'])
    expect(screen.getByText('Everyday is now 1 of 3')).toBeTruthy()
    await waitFor(() => expect(saves()).toEqual([{ order: ['n', 'w', 'a1', 'a2', 'l'] }]))
  })

  it('moves an institution as one block, and an account inside it on its own', async () => {
    render(<Host />)
    await startReorder()
    fireEvent.keyDown(handle('Acme Bank'), { key: 'ArrowUp' })
    fireEvent.click(screen.getByRole('button', { name: /^Acme Bank/ }))
    fireEvent.keyDown(handle('Bills'), { key: 'ArrowUp' })
    await waitFor(() =>
      expect(saves()).toEqual([
        { order: ['w', 'a1', 'a2', 'n', 'l'] },
        { order: ['w', 'a2', 'a1', 'n', 'l'] },
      ]),
    )
  })

  it('never moves an account out of its type', async () => {
    render(<Host />)
    await startReorder()
    fireEvent.keyDown(handle('Car loan'), { key: 'ArrowUp' })
    fireEvent.keyDown(handle('Acme Bank'), { key: 'ArrowDown' })
    await act(async () => {})
    expect(saves()).toEqual([])
  })

  it('switches to My order first, and Done leaves with nothing more to save', async () => {
    server = { ...server, sort: 'name' }
    setCachedQueryData(KEY, server)
    render(<Host />)
    await startReorder()
    expect(saves()).toEqual([{ sort: 'order' }])
    fireEvent.click(screen.getByRole('button', { name: 'Done' }))
    expect(screen.getByText('All accounts')).toBeTruthy()
    expect(saves()).toHaveLength(1)
  })

  it('keeps quick moves in the order they were made', async () => {
    render(<Host />)
    await startReorder()
    fireEvent.keyDown(handle('Wallet'), { key: 'ArrowDown' })
    fireEvent.keyDown(handle('Wallet'), { key: 'ArrowDown' })
    await waitFor(() => expect(server.order).toEqual(['n', 'a1', 'a2', 'w', 'l']))
    expect(saves()).toHaveLength(2)
    expect(names().slice(0, 3)).toEqual(['Everyday', 'Acme Bank', 'Wallet'])
  })
})
