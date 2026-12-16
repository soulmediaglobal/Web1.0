const dateTime = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short' })

export function formatDateTime(value: string | null | undefined) {
  return value ? dateTime.format(new Date(value)) : '—'
}

export function formatLocation(city: string | null, country: string | null) {
  const parts = [city, country].filter(Boolean)
  return parts.length ? parts.join(', ') : '—'
}

export function humanizeField(field: string) {
  return field.replace(/_/g, ' ')
}
