import { describe, expect, it } from 'vitest'
import {
  arrangeType,
  DEFAULT_ARRANGEMENT,
  moved,
  unitIds,
  type AccountUnit,
  type Arrangement,
} from './accountArrangement'
import { fromApiAccount } from './data'
import type { ApiAccount } from './types'

const account = (id: string, institution = '', balance = 0, name = id) =>
  fromApiAccount({
    id,
    name,
    institution,
    kind: 'asset',
    type: 'cash',
    currency: 'SGD',
    balance,
    balance_base: balance,
    cleared_balance: balance,
    cleared_balance_base: balance,
  } as ApiAccount)

// Two accounts at Acme Bank, a lone one at Northbridge, and a wallet held nowhere.
const ACCOUNTS = [
  account('a1', 'Acme Bank', 100, 'Savings'),
  account('n1', 'Northbridge', 900, 'everyday'),
  account('a2', 'Acme Bank', 200, 'Bills'),
  account('w', '', 50, 'Wallet'),
]
const using = (patch: Partial<Arrangement>) => ({ ...DEFAULT_ARRANGEMENT, ...patch })
const shape = (units: AccountUnit[]) =>
  units.map((u) => (u.kind === 'account' ? u.account.id : [u.name, ...u.accounts.map((a) => a.id)]))

describe('arrangeType', () => {
  it('looks as it always has until something is moved', () => {
    expect(shape(arrangeType(ACCOUNTS, DEFAULT_ARRANGEMENT))).toEqual([
      'w',
      'n1',
      ['Acme Bank', 'a1', 'a2'],
    ])
  })

  it('puts an institution where its first account sits', () => {
    expect(shape(arrangeType(ACCOUNTS, using({ order: ['a2', 'w', 'a1', 'n1'] })))).toEqual([
      ['Acme Bank', 'a2', 'a1'],
      'w',
      'n1',
    ])
  })

  it('puts an account the order does not know last', () => {
    expect(unitIds(arrangeType(ACCOUNTS, using({ order: ['w', 'a1', 'a2'] })))).toEqual([
      'w',
      'a1',
      'a2',
      'n1',
    ])
  })

  it('gives every account its own row when grouping is off', () => {
    const order = ['a1', 'w', 'a2', 'n1']
    expect(shape(arrangeType(ACCOUNTS, using({ group_by_institution: false, order })))).toEqual(
      order,
    )
  })

  it('sorts by name, an institution by its own, ignoring case', () => {
    expect(shape(arrangeType(ACCOUNTS, using({ sort: 'name' })))).toEqual([
      ['Acme Bank', 'a2', 'a1'],
      'n1',
      'w',
    ])
  })

  it('sorts by balance, an institution by its total and a debt by its size', () => {
    expect(shape(arrangeType(ACCOUNTS, using({ sort: 'balance' })))).toEqual([
      'n1',
      ['Acme Bank', 'a2', 'a1'],
      'w',
    ])
    const debts = [account('small', '', -10), account('large', '', -900)]
    expect(unitIds(arrangeType(debts, using({ sort: 'balance' })))).toEqual(['large', 'small'])
  })

  it('never drops or repeats an account', () => {
    for (const sort of ['order', 'name', 'balance'] as const)
      for (const group_by_institution of [true, false])
        expect(
          unitIds(
            arrangeType(ACCOUNTS, { sort, group_by_institution, order: ['n1', 'gone'] }),
          ).sort(),
        ).toEqual(['a1', 'a2', 'n1', 'w'])
  })
})

describe('moved', () => {
  it('moves one item, and changes nothing past either end', () => {
    expect(moved(['a', 'b', 'c'], 0, 2)).toEqual(['b', 'c', 'a'])
    const same = ['a', 'b']
    expect(moved(same, 0, -1)).toBe(same)
    expect(moved(same, 1, 2)).toBe(same)
  })
})
