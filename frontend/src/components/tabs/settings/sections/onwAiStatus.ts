// Open Net Worth AI's status read (Settings → AI): the shapes, and how the credit line reads.

import { fShortDate } from '../../../../utils/format'

export const ONW_AI_KEY = 'onw_ai'
export const ONW_AI_STATUS_PATH = '/api/model-config/onw-ai'

export interface OnwAiCreditFigures {
  remaining_usd: number
  limit_usd: number
  resets_at: string | null
}

export interface OnwAiStatus {
  managed: boolean
  /** Lucius runs on it: the instance default names it. */
  in_use?: boolean
  credit: OnwAiCreditFigures | null
}

const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })

export function creditText(credit: OnwAiCreditFigures): string {
  const left = `${usd.format(credit.remaining_usd)} of ${usd.format(credit.limit_usd)} left`
  const resets = credit.resets_at ? new Date(credit.resets_at) : null
  if (!resets || Number.isNaN(resets.getTime())) return left
  // The portal resets at 00:00 UTC on the 1st; its UTC calendar day is shown so it never
  // reads as the 30th west of UTC.
  return `${left} · resets ${fShortDate(resets.toISOString().slice(0, 10))}`
}

// Where Open Net Worth AI credit is bought. The same line under $2 as the portal's email
// (onw-cloud ai_notices.py, AI_CREDIT_LOW_USD).
export const ONW_AI_CREDIT_PAGE = 'https://cloud.opennetworth.ai/ai-credit'
export const LOW_CREDIT_USD = 2
export const EMPTY_CREDIT_USD = 0.01

export type CreditLevel = '' | 'low' | 'empty'

export function creditLevel(status: OnwAiStatus | null | undefined): CreditLevel {
  const credit = status?.credit
  if (!status?.in_use || !credit) return ''
  if (credit.remaining_usd < EMPTY_CREDIT_USD) return 'empty'
  return credit.remaining_usd < LOW_CREDIT_USD ? 'low' : ''
}

export function creditNotice(status: OnwAiStatus, level: Exclude<CreditLevel, ''>): string {
  const credit = status.credit!
  const resets = credit.resets_at ? new Date(credit.resets_at) : null
  const when =
    resets && !Number.isNaN(resets.getTime()) ? fShortDate(resets.toISOString().slice(0, 10)) : null
  const back = when ? ` It comes back on ${when}, or add credit now.` : ' Add credit to keep going.'
  if (level === 'empty') return `Your AI credit has run out, so Lucius can't answer.${back}`
  return `Your AI credit is low: ${usd.format(credit.remaining_usd)} left.${back}`
}
