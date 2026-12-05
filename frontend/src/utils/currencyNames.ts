/** A currency's name in the interface language, from the runtime's ICU data. Falls back to the
 *  given English name (or the bare code) where Intl.DisplayNames is unavailable. */
const cache = new Map<string, Intl.DisplayNames | null>()

function displayNames(locale: string): Intl.DisplayNames | null {
  if (!cache.has(locale)) {
    try {
      cache.set(locale, new Intl.DisplayNames(locale, { type: 'currency' }))
    } catch {
      cache.set(locale, null)
    }
  }
  return cache.get(locale) ?? null
}

export function currencyName(code: string, locale: string, fallback?: string): string {
  try {
    const name = displayNames(locale)?.of(code)
    if (name && name !== code) return name
  } catch {
    // An unknown code: use the fallback.
  }
  return fallback ?? code
}
