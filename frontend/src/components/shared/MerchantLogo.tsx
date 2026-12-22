import { useState } from 'react'
import { useMerchantLogoMap } from '../../api/merchantLogos'
import { useTheme } from '../../theme'

/** A payee's brand logo, or nothing: only a payee the server matched to a brand gets one. */
export function MerchantLogo({ payeeId }: { payeeId?: string | null }) {
  const slug = useMerchantLogoMap()[payeeId ?? '']
  const theme = useTheme().resolved === 'dark' ? 'dark' : 'light'
  const src = slug ? `/api/merchant-logos/${encodeURIComponent(slug)}?theme=${theme}` : null
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  if (!src || failedSrc === src) return null
  return (
    <span className="merchant-logo" aria-hidden="true">
      <img src={src} alt="" decoding="async" onError={() => setFailedSrc(src)} />
    </span>
  )
}
