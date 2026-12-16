import { supabaseCms } from '../lib/supabaseCms'

const LOOKUP_TIMEOUT_MS = 3000

// IP address and device are recorded by the database when the session is created.
// The browser only adds the approximate city/country to its own sign-in record.
// IP-based location in Indonesia is often only accurate to the ISP's region.
export async function attachLoginLocation() {
  if (!supabaseCms) return
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), LOOKUP_TIMEOUT_MS)
  try {
    const response = await fetch('https://api.bigdatacloud.net/data/client-info', { signal: controller.signal })
    if (!response.ok) return
    const info = await response.json()
    const city = info?.location?.city || info?.location?.localityName || null
    const country = info?.location?.country?.name || null
    if (!city && !country) return
    await supabaseCms.rpc('cms_set_login_location', { p_city: city, p_country: country })
  } catch {
    // Location is optional; the sign-in itself is already recorded.
  } finally {
    clearTimeout(timeout)
  }
}
