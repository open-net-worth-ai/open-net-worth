// Settings → Currency & format. Ported from the CurrencySection in
// design_handoffs/settings_handoff/prototype/redesign/settings.jsx.
//
// Base currency is the ONE select in Settings that does not commit on change: balances and
// transactions carry a native currency and convert correctly, but amounts typed in by hand do
// not — the same numbers are simply re-read as the new currency. The confirm modal names
// exactly which ones and where each lives.
import { useState } from 'react'
import { authFetch } from '../../../../api/client'
import { PROFILE_KEY, fetchJson } from '../../../../hooks/serverState'
import {
  invalidateQueryCache,
  setCachedQueryData,
  useCachedFetchState,
} from '../../../../state/queryCache'
import { browserTimeZone } from '../../../../hooks/useTimezoneCapture'
import { fBase, setBaseCurrency, setDisplayFormats } from '../../../../utils/format'
import { Btn, Field, Modal, Panel, Select, useSectionBusy } from '../ds'
import type { SectionProps } from '../ds'
// One currency list for the whole app — this section and first run read the same module, so
// they cannot drift. The 14-code array that used to live here could not serve CHF/KRW/BRL/AED.
import { currencyOptionsFor } from '../../../firstrun/currencies'
import { useLocale, useT } from '../../../../i18n'
import { Trans } from '../../../../i18n/Trans'

interface ProfileShape {
  base_currency?: string
  date_format?: string | null
  number_format?: string | null
  timezone?: string | null
  timezone_source?: 'auto' | 'user' | null
  [k: string]: unknown
}

interface PreviewField {
  label: string
  value: number
}

// Where each hand-typed amount is edited, so the modal can say where to go and fix it.
// The labels are the backend's (services/profile.currency_sensitive_fields).
function whereItLives(label: string): 'profile' | 'plan' {
  return label.startsWith('FIRE annual') ? 'plan' : 'profile'
}

// Every zone the browser knows; older engines lack `supportedValuesOf`, so fall back to the two
// we can always name.
function timeZoneOptions(extra: Array<string | null | undefined>): string[] {
  let zones: string[]
  try {
    zones = Intl.supportedValuesOf('timeZone')
  } catch {
    zones = ['UTC']
  }
  const all = new Set(zones)
  for (const z of extra) if (z) all.add(z)
  return [...all].sort()
}

export function CurrencySection({ toast }: SectionProps) {
  const t = useT()
  const currencyOptions = currencyOptionsFor(useLocale())
  const {
    data: profile,
    initialLoading,
    refresh,
  } = useCachedFetchState<ProfileShape>(PROFILE_KEY, () => fetchJson<ProfileShape>(PROFILE_KEY), {
    staleTime: 0,
  })
  useSectionBusy(initialLoading && !profile)
  const [pending, setPending] = useState<string | null>(null)
  const [preview, setPreview] = useState<PreviewField[] | null>(null)

  const ccy = (profile?.base_currency || 'SGD').toUpperCase()
  const browserZone = browserTimeZone()
  const zone = profile?.timezone || browserZone || 'UTC'

  async function saveTimezone(zone: string) {
    try {
      const res = await authFetch(`${PROFILE_KEY}/timezone`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ timezone: zone }),
      })
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { detail?: string } | null
        toast(body?.detail || `Could not save (HTTP ${res.status})`)
        return
      }
      const state = (await res.json()) as Pick<ProfileShape, 'timezone' | 'timezone_source'>
      setCachedQueryData<ProfileShape>(PROFILE_KEY, (prev) => ({ ...(prev ?? {}), ...state }))
      toast(t('settings.currency.timezone.updated'))
    } catch {
      toast(t('settings.currency.unreachable'))
      void refresh()
    }
  }

  async function save(patch: Partial<ProfileShape>, message: string) {
    try {
      const res = await authFetch(PROFILE_KEY, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      })
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { detail?: string } | null
        toast(body?.detail || `Could not save (HTTP ${res.status})`)
        return
      }
      // PUT /api/profile answers with an envelope, not the bare profile.
      const { profile: saved } = (await res.json()) as { profile: ProfileShape }
      setCachedQueryData(PROFILE_KEY, saved)
      if (patch.base_currency) setBaseCurrency(saved.base_currency || 'SGD')
      setDisplayFormats(saved)
      invalidateQueryCache('/api/fire')
      toast(message)
    } catch {
      toast(t('settings.currency.unreachable'))
      void refresh()
    }
  }

  // Ask the server which manual amounts would NOT convert — the same computation it stamps
  // after the change, so the warning can never drift from the consequence.
  async function openConfirm(next: string) {
    setPending(next)
    setPreview(null)
    try {
      const r = await authFetch('/api/profile/base-currency-preview')
      if (!r.ok) return
      const body = (await r.json()) as { fields: PreviewField[] }
      setPreview(body.fields || [])
    } catch {
      /* the modal still explains the consequence, just without the itemised list */
    }
  }

  return (
    <>
      <Panel title={t('settings.currency.base.title')} sub={t('settings.currency.base.sub')}>
        <div className="rd-formgrid">
          <Field label={t('settings.currency.base.label')} help={t('settings.currency.base.help')}>
            <Select
              value={ccy}
              onChange={(e) => {
                if (e.target.value !== ccy) void openConfirm(e.target.value)
              }}
            >
              {(currencyOptions.some((o) => o.value === ccy)
                ? currencyOptions
                : [{ value: ccy, label: ccy }, ...currencyOptions]
              ).map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      </Panel>

      <Panel title={t('settings.currency.format.title')} sub={t('settings.currency.format.sub')}>
        <div className="rd-formgrid">
          <Field label={t('settings.currency.format.date')}>
            <Select
              value={(profile?.date_format as string) || ''}
              onChange={(e) =>
                void save(
                  { date_format: e.target.value },
                  t('settings.currency.format.dateUpdated'),
                )
              }
            >
              <option value="">{t('settings.currency.format.browserDefault')}</option>
              <option value="dmy">31/12/2026</option>
              <option value="mdy">12/31/2026</option>
              <option value="iso">2026-12-31</option>
            </Select>
          </Field>
          <Field label={t('settings.currency.format.number')}>
            <Select
              value={(profile?.number_format as string) || ''}
              onChange={(e) =>
                void save(
                  { number_format: e.target.value },
                  t('settings.currency.format.numberUpdated'),
                )
              }
            >
              <option value="">{t('settings.currency.format.browserDefault')}</option>
              <option value="comma">1,234,567.89</option>
              <option value="space">1 234 567,89</option>
              <option value="dot">1.234.567,89</option>
            </Select>
          </Field>
        </div>
      </Panel>

      <Panel
        title={t('settings.currency.timezone.title')}
        sub={t('settings.currency.timezone.sub')}
      >
        <div className="rd-formgrid">
          <Field
            label={t('settings.currency.timezone.label')}
            help={
              <>
                <span>
                  {profile?.timezone_source === 'user'
                    ? t('settings.currency.timezone.setByYou')
                    : profile?.timezone
                      ? t('settings.currency.timezone.detected')
                      : t('settings.currency.timezone.notSet')}
                </span>
                {browserZone && profile?.timezone && profile.timezone !== browserZone && (
                  <span className="rd-help-action">
                    <Btn size="xs" onClick={() => void saveTimezone(browserZone)}>
                      {t('settings.currency.timezone.useBrowser', { zone: browserZone })}
                    </Btn>
                  </span>
                )}
              </>
            }
          >
            <Select value={zone} onChange={(e) => void saveTimezone(e.target.value)}>
              {timeZoneOptions([zone]).map((z) => (
                <option key={z} value={z}>
                  {z}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      </Panel>

      {pending && (
        <Modal
          title={t('settings.currency.switch.title', { currency: pending })}
          onClose={() => setPending(null)}
          footer={
            <>
              <Btn onClick={() => setPending(null)}>{t('settings.currency.cancel')}</Btn>
              <Btn
                variant="primary"
                onClick={() => {
                  const next = pending
                  setPending(null)
                  void save(
                    { base_currency: next },
                    t('settings.currency.switch.done', { currency: next }),
                  )
                }}
              >
                {t('settings.currency.switch.confirm', { currency: pending })}
              </Btn>
            </>
          }
        >
          <p style={{ margin: 0 }}>
            <Trans
              k="settings.currency.switch.body"
              values={{ b: (c) => <b>{c}</b>, currency: pending }}
            />
          </p>
          {preview === null ? (
            <span className="rd-help">{t('settings.currency.switch.checking')}</span>
          ) : preview.length ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
              {preview.map((f) => (
                <div
                  key={f.label}
                  style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5 }}
                >
                  <span>{f.label}</span>
                  <b className="rd-mono" style={{ color: 'var(--ink)' }}>
                    {fBase(f.value)}
                  </b>
                </div>
              ))}
            </div>
          ) : (
            <span className="rd-help">{t('settings.currency.switch.none')}</span>
          )}
          {preview?.some((f) => whereItLives(f.label) === 'profile') ||
          preview?.some((f) => whereItLives(f.label) === 'plan') ? (
            <span className="rd-help">
              <Trans k="settings.currency.switch.where" values={{ b: (c) => <b>{c}</b> }} />
            </span>
          ) : null}
        </Modal>
      )}
    </>
  )
}
