// Whether the year wrap's story is open. It lives outside the Dashboard because the command
// palette opens it too, possibly before the Dashboard has mounted.
let open = false
const listeners = new Set<() => void>()

export function setYearWrapOpen(value: boolean): void {
  open = value
  listeners.forEach((l) => l())
}

export const isYearWrapOpen = (): boolean => open

export function subscribeYearWrapOpen(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
