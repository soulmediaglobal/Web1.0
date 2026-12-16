import { supabaseCms } from '../lib/supabaseCms'

const POSITION_TIMEOUT_MS = 8000

// The browser's own location (GPS/Wi-Fi), only if the user allows it. Accurate to the city.
function devicePosition(): Promise<{ latitude: number; longitude: number } | null> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) return Promise.resolve(null)
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({ latitude: Number(coords.latitude.toFixed(3)), longitude: Number(coords.longitude.toFixed(3)) }),
      () => resolve(null),
      { enableHighAccuracy: false, timeout: POSITION_TIMEOUT_MS, maximumAge: 10 * 60 * 1000 },
    )
  })
}

// IP address and device are recorded by the database when the session is created.
// The server then names the city: from the device's location when the user allowed it
// (askDevice, used right after sign-in), otherwise estimated from the IP address.
// Coordinates are rounded (~100 m) and only turned into a city name; they are not stored.
export async function fillLoginLocations({ askDevice = false } = {}): Promise<number> {
  if (!supabaseCms) return 0
  try {
    const position = askDevice ? await devicePosition() : null
    const { data, error } = await supabaseCms.functions.invoke('cms-login-location', { body: position ?? {} })
    if (error) return 0
    return typeof data?.filled === 'number' ? data.filled : 0
  } catch {
    // Location is optional; the sign-in itself is already recorded.
    return 0
  }
}
