// Fills in the city/country of CMS sign-ins.
// 1. If the browser sent the device's coordinates (user allowed location), the caller's current
//    sign-in gets the accurate city from them (source 'device').
// 2. Sign-ins still without a location get an estimate from the recorded IP address (source 'ip');
//    IP location in Indonesia is often the ISP's or VPN relay's city, so the CMS marks it "approx."
// Runs server-side so browser privacy blockers (e.g. Brave Shields) cannot stop the lookups.
// Any active CMS user may call it; it only writes location data.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const BATCH_SIZE = 20
const LOOKUP_TIMEOUT_MS = 4000

const allowedOrigins = new Set([
  'https://soulmedia.id',
  'https://www.soulmedia.id',
  'https://soul-media-global-website.web.app',
  'https://soul-media-global-website.firebaseapp.com',
  'http://127.0.0.1:3000',
  'http://localhost:3000',
])
const configuredSiteOrigin = Deno.env.get('PUBLIC_SITE_ORIGIN')
if (configuredSiteOrigin) allowedOrigins.add(configuredSiteOrigin)

function corsHeaders(request: Request) {
  const headers: Record<string, string> = {
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Content-Type': 'application/json',
  }
  const origin = request.headers.get('origin')
  if (origin && allowedOrigins.has(origin)) headers['Access-Control-Allow-Origin'] = origin
  return headers
}

function reply(request: Request, body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: corsHeaders(request) })
}

type Place = { city: string | null; country: string | null }

function isPrivateIp(ip: string) {
  return /^(10\.|127\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|::1$|f[cd][0-9a-f]{2}:|fe80:)/i.test(ip)
}

function clean(value: unknown) {
  return typeof value === 'string' && value.trim() ? value.trim().slice(0, 120) : null
}

async function getJson(url: string, headers: Record<string, string> = {}) {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), LOOKUP_TIMEOUT_MS)
  try {
    const response = await fetch(url, { signal: controller.signal, headers: { Accept: 'application/json', ...headers } })
    return response.ok ? await response.json() : null
  } catch {
    return null
  } finally {
    clearTimeout(timeout)
  }
}

// Two free providers that need no key; the second is used when the first is down or rate-limited.
async function lookup(ip: string): Promise<Place | null> {
  const first = await getJson(`https://ipapi.co/${encodeURIComponent(ip)}/json/`)
  if (first && !first.error && (first.city || first.country_name)) {
    return { city: clean(first.city), country: clean(first.country_name) }
  }
  const second = await getJson(`https://ipwho.is/${encodeURIComponent(ip)}`)
  if (second?.success && (second.city || second.country)) {
    return { city: clean(second.city), country: clean(second.country) }
  }
  return null
}

function regionName(value: unknown) {
  const name = clean(value)
  return name ? name.replace(/^(Kabupaten|Kota)\s+/i, '').replace(/\s+(Regency|City)$/i, '').trim() || name : null
}

// Coordinates to city via OpenStreetMap Nominatim (free; identify ourselves as its policy asks).
async function reverseGeocode(latitude: number, longitude: number): Promise<Place | null> {
  const query = new URLSearchParams({ format: 'jsonv2', lat: String(latitude), lon: String(longitude), zoom: '10', 'accept-language': 'en' })
  const result = await getJson(`https://nominatim.openstreetmap.org/reverse?${query}`, {
    'User-Agent': 'SoulMediaGlobal-CMS/1.0 (soulmediaglobal.ind@gmail.com)',
  })
  const address = result?.address
  if (!address) return null
  const city = regionName(address.city ?? address.town ?? address.municipality ?? address.county ?? address.state_district ?? address.state)
  const country = clean(address.country)
  return city || country ? { city, country } : null
}

function sessionIdFromToken(token: string) {
  try {
    const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')))
    return typeof payload.session_id === 'string' ? payload.session_id : null
  } catch {
    return null
  }
}

function coordinate(value: unknown, limit: number) {
  return typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= limit ? value : null
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders(request) })
  if (request.method !== 'POST') return reply(request, { error: 'Method not allowed.' }, 405)

  const url = Deno.env.get('SUPABASE_URL')
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!url || !serviceKey) return reply(request, { error: 'Server is not configured.' }, 500)
  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })

  const token = request.headers.get('Authorization')?.replace(/^Bearer\s+/i, '')
  if (!token) return reply(request, { error: 'Sign in required.' }, 401)
  const { data: authData, error: authError } = await admin.auth.getUser(token)
  if (authError || !authData.user) return reply(request, { error: 'Sign in required.' }, 401)

  const { data: caller } = await admin.from('cms_users').select('is_active').eq('user_id', authData.user.id).maybeSingle()
  if (!caller?.is_active) return reply(request, { error: 'CMS access required.' }, 403)

  let input: Record<string, unknown> = {}
  try {
    input = await request.json()
  } catch {
    // An empty body is fine: only the IP backfill runs.
  }

  let deviceFilled = false
  const latitude = coordinate(input.latitude, 90)
  const longitude = coordinate(input.longitude, 180)
  const sessionId = sessionIdFromToken(token)
  if (latitude !== null && longitude !== null && sessionId) {
    const place = await reverseGeocode(latitude, longitude)
    if (place) {
      const { count } = await admin
        .from('login_history')
        .update({ ...place, location_source: 'device' }, { count: 'exact' })
        .eq('session_id', sessionId)
        .eq('user_id', authData.user.id)
      deviceFilled = (count ?? 0) > 0
    }
  }

  // Newest sign-ins without a location first; this also backfills older ones a batch at a time.
  const { data: rows, error } = await admin
    .from('login_history')
    .select('ip_address')
    .is('city', null)
    .is('country', null)
    .not('ip_address', 'is', null)
    .order('logged_in_at', { ascending: false })
    .limit(BATCH_SIZE)
  if (error) return reply(request, { error: 'Unable to read sign-in history.' }, 500)

  const ips = [...new Set((rows ?? []).map((row) => row.ip_address as string))].filter((ip) => !isPrivateIp(ip))
  let filled = 0
  for (const ip of ips) {
    const place = await lookup(ip)
    if (!place) continue
    const { count } = await admin
      .from('login_history')
      .update({ ...place, location_source: 'ip' }, { count: 'exact' })
      .eq('ip_address', ip)
      .is('city', null)
      .is('country', null)
    filled += count ?? 0
  }

  return reply(request, { filled: filled + (deviceFilled ? 1 : 0), device: deviceFilled })
})
