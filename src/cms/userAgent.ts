// Readable device / OS / browser from a raw user agent (same rules as SMA-app's login history).
export type ParsedUserAgent = {
  deviceType: 'mobile' | 'desktop' | null
  os: string | null
  brand: string | null
  browser: string | null
}

export function parseUserAgent(userAgent: string | null | undefined): ParsedUserAgent {
  if (!userAgent) return { deviceType: null, os: null, brand: null, browser: null }
  const ua = userAgent
  const isMobile = /Mobi|Android|iPhone|iPad|iPod/.test(ua)

  let os: string | null = null
  if (/iPhone|iPad|iPod/.test(ua)) os = 'iOS'
  else if (/Android/.test(ua)) os = 'Android'
  else if (/Windows/.test(ua)) os = 'Windows'
  else if (/Mac OS X|Macintosh/.test(ua)) os = 'macOS'
  else if (/Linux/.test(ua)) os = 'Linux'

  let brand: string | null = null
  if (os === 'iOS') brand = /iPad/.test(ua) ? 'iPad' : /iPhone/.test(ua) ? 'iPhone' : /iPod/.test(ua) ? 'iPod' : null
  else if (os === 'Android') {
    const model = ua.match(/Android [^;]+;\s*([^)]+)\)/)?.[1]?.split('Build/')[0].trim()
    brand = model && !/^(k|wv)$/i.test(model) ? model : null
  } else if (os === 'macOS') brand = 'Mac'

  let browser: string | null = null
  if (/Edg\//.test(ua)) browser = 'Edge'
  else if (/FxiOS\/|Firefox\//.test(ua)) browser = 'Firefox'
  else if (/CriOS\/|Chrome\//.test(ua)) browser = 'Chrome'
  else if (/Safari\//.test(ua)) browser = 'Safari'

  return { deviceType: isMobile ? 'mobile' : 'desktop', os, brand, browser }
}

export function deviceLabel(parsed: ParsedUserAgent) {
  if (!parsed.deviceType) return 'Unknown'
  return parsed.deviceType === 'mobile' ? 'Mobile' : 'Desktop'
}

export function deviceDetail(parsed: ParsedUserAgent) {
  const parts = [parsed.brand ?? parsed.os, parsed.browser].filter(Boolean)
  return parts.length ? parts.join(' · ') : '—'
}
