// Wording and rules that only apply when the app runs on a Private Cloud server (gateway mode).
// The wording lives in the `shared` catalog: render `t(TERMINAL_NOTICE_KEY)` /
// `t(NO_LOCAL_MODELS_NOTE_KEY)`.

export const TERMINAL_NOTICE_KEY = 'shared.privateCloud.terminalNotice'
export const NO_LOCAL_MODELS_NOTE_KEY = 'shared.privateCloud.noLocalModels'

/** A provider whose default address only exists on the machine running the app. */
export function isLocalOnlyProvider(entry: { key: string; base_url?: string }): boolean {
  return (
    entry.key === 'ollama' ||
    /^https?:\/\/(localhost|127\.\d+\.\d+\.\d+|\[::1\])/i.test(entry.base_url ?? '')
  )
}
