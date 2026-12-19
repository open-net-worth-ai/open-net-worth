import { useCallback, useEffect, useRef, useState } from 'react'
import { authFetch } from '../../../api/client'
import { fetchJson } from '../../../hooks/serverState'
import { setCachedQueryData, useQueryCache } from '../../../state/queryCache'
import { DEFAULT_ARRANGEMENT, isArrangement, type Arrangement } from './accountArrangement'

const ARRANGEMENT_KEY = '/api/accounts/arrangement'
const fetchArrangement = () => fetchJson<unknown>(ARRANGEMENT_KEY)

export interface ArrangementState {
  arrangement: Arrangement
  /** False until the saved choice has loaded: nothing may be moved over an order not yet seen. */
  ready: boolean
  /** Shows the change at once and saves it. False when the save failed and the change was undone. */
  save: (patch: Partial<Arrangement>) => Promise<boolean>
}

/** The saved arrangement of accounts. `onSaved` re-reads the account list, which the server
 *  returns in the new order; `onFailed` tells the owner the change did not stick. */
export function useAccountArrangement(
  onSaved: () => Promise<void> | void,
  onFailed: () => void,
): ArrangementState {
  const query = useQueryCache<unknown>(ARRANGEMENT_KEY, fetchArrangement)
  const data = isArrangement(query.data) ? query.data : undefined
  const [draft, setDraft] = useState<Arrangement | null>(null)
  const arrangement = draft ?? data ?? DEFAULT_ARRANGEMENT

  const shown = useRef(arrangement)
  const callbacks = useRef({ onSaved, onFailed })
  useEffect(() => {
    shown.current = arrangement
    callbacks.current = { onSaved, onFailed }
  })
  // One save at a time, in the order they were made: two quick moves that landed out of order
  // would leave the older one standing.
  const queue = useRef<Promise<unknown>>(Promise.resolve())
  const waiting = useRef(0)

  const save = useCallback((patch: Partial<Arrangement>) => {
    const next = { ...shown.current, ...patch }
    shown.current = next
    setDraft(next)
    waiting.current += 1
    const run = async () => {
      let saved = false
      try {
        const res = await authFetch(ARRANGEMENT_KEY, {
          method: 'PUT',
          body: JSON.stringify(patch),
        })
        if (!res.ok) throw new Error(`${ARRANGEMENT_KEY} → HTTP ${res.status}`)
        setCachedQueryData<unknown>(ARRANGEMENT_KEY, await res.json())
        saved = true
      } catch {
        callbacks.current.onFailed()
      }
      waiting.current -= 1
      if (waiting.current === 0) {
        // The saved choice shows either way. Not being able to re-read the list is not a failed save.
        if (saved) await Promise.resolve(callbacks.current.onSaved()).catch(() => undefined)
        if (waiting.current === 0) setDraft(null)
      }
      return saved
    }
    const result = queue.current.then(run)
    queue.current = result
    return result
  }, [])

  return { arrangement, ready: data !== undefined, save }
}
