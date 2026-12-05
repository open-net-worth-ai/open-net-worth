// Settings → Chat → Lucius's language. The SERVER keeps it (profile.assistant_language), unlike
// the interface language, which is per device: an Automation or a scheduled report has no screen
// to take a language from. First run saves the screen's language here; this changes it.
// backend/ai/reply_language.py reads it.
import { PROFILE_KEY, fetchJson } from '../../../../hooks/serverState'
import { authFetch } from '../../../../api/client'
import { setCachedQueryData, useCachedFetchState } from '../../../../state/queryCache'
import { LOCALES, useT, type Locale } from '../../../../i18n'
import { Select, Toggle } from '../ds'

type LanguagePrefs = {
  assistant_language?: Locale | null
  assistant_language_follow_writing?: boolean
}

const isLocale = (v: string): v is Locale => v in LOCALES

export function LuciusLanguageRows({ toast }: { toast: (message: string) => void }) {
  const t = useT()
  const prefs = useCachedFetchState<LanguagePrefs>(
    PROFILE_KEY,
    () => fetchJson<LanguagePrefs>(PROFILE_KEY),
    { staleTime: 0 },
  )
  const saved = prefs.data?.assistant_language ?? null
  const follow = prefs.data?.assistant_language_follow_writing !== false

  async function put(patch: LanguagePrefs, done: string) {
    try {
      const r = await authFetch(PROFILE_KEY, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        // A blank language is "not set": the server clears it rather than ignoring it.
        body: JSON.stringify(
          'assistant_language' in patch
            ? { ...patch, assistant_language: patch.assistant_language ?? '' }
            : patch,
        ),
      })
      if (!r.ok) {
        toast(t('settings.chat.saveFailed', { status: r.status }))
        return
      }
      const body = (await r.json()) as { profile?: unknown }
      setCachedQueryData(PROFILE_KEY, body.profile ?? body)
      toast(done)
    } catch {
      toast(t('settings.chat.unreachable'))
    }
  }

  function chooseLanguage(value: string) {
    const code = isLocale(value) ? value : null
    void put(
      { assistant_language: code },
      code
        ? t('settings.chat.language.saved', { language: LOCALES[code].name })
        : t('settings.chat.language.cleared'),
    )
  }

  return (
    <>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 12.5, fontWeight: 600 }}>{t('settings.chat.language')}</div>
          <div className="rd-help" style={{ marginTop: 3, display: 'block', lineHeight: 1.5 }}>
            {t('settings.chat.language.help')}
          </div>
        </div>
        <Select
          value={saved ?? ''}
          disabled={!prefs.data}
          onChange={(e) => chooseLanguage(e.target.value)}
          aria-label={t('settings.chat.language')}
        >
          <option value="">{t('settings.chat.language.unset')}</option>
          {(Object.keys(LOCALES) as Locale[]).map((code) => (
            <option key={code} value={code}>
              {LOCALES[code].name}
            </option>
          ))}
        </Select>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 12.5, fontWeight: 600 }}>{t('settings.chat.languageFollow')}</div>
          <div className="rd-help" style={{ marginTop: 3, display: 'block', lineHeight: 1.5 }}>
            {t('settings.chat.languageFollow.help')}
          </div>
        </div>
        <Toggle
          on={follow}
          // Only a saved language can be held to; with none, his writing already follows yours.
          disabled={!prefs.data || saved === null}
          onChange={(v) =>
            void put(
              { assistant_language_follow_writing: v },
              v ? t('settings.chat.languageFollow.on') : t('settings.chat.languageFollow.off'),
            )
          }
          label={t('settings.chat.languageFollow')}
        />
      </div>
    </>
  )
}
