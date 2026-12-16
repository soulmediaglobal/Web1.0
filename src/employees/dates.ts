const DAY_MS = 24 * 60 * 60 * 1000
const dateFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

// Dates are stored as plain dates (YYYY-MM-DD); compare them as local calendar days.
function toDay(value: string) {
  const [year, month, day] = value.split('-').map(Number)
  return new Date(year, month - 1, day)
}

function today() {
  const now = new Date()
  return new Date(now.getFullYear(), now.getMonth(), now.getDate())
}

export function formatDate(value: string | null) {
  return value ? dateFormat.format(toDay(value)) : '—'
}

export function daysUntil(value: string) {
  return Math.round((toDay(value).getTime() - today().getTime()) / DAY_MS)
}

export function hasLeft(exitDate: string | null) {
  return exitDate !== null && daysUntil(exitDate) <= 0
}
