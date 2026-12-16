import { deviceDetail, deviceLabel, parseUserAgent } from '../userAgent'
import { formatDateTime } from '../../users/format'
import { LocationCell } from './LocationCell'
import type { LoginRecord } from '../../users/types'

// A sign-in record is an audit entry, not a live session: no "online" or "active now" labels.
export function SessionHistory({ rows, emptyText = 'No sign-ins recorded yet.' }: { rows: LoginRecord[]; emptyText?: string }) {
  return (
    <div className="cms-table-wrap">
      <table className="cms-table cms-session-table">
        <thead><tr><th>Device</th><th>Device · Browser</th><th>IP address</th><th>Location</th><th>Signed in</th></tr></thead>
        <tbody>
          {rows.length ? rows.map((row) => {
            const parsed = parseUserAgent(row.user_agent)
            return (
              <tr key={row.id} className="is-static">
                <td><span className={`cms-chip cms-chip--${parsed.deviceType ?? 'unknown'}`}>{deviceLabel(parsed)}</span><span>{parsed.os ?? 'Unknown OS'}</span></td>
                <td>{deviceDetail(parsed)}</td>
                <td>{row.ip_address ?? '—'}</td>
                <LocationCell row={row} />
                <td>{formatDateTime(row.logged_in_at)}</td>
              </tr>
            )
          }) : <tr className="is-static"><td colSpan={5}>{emptyText}</td></tr>}
        </tbody>
      </table>
    </div>
  )
}
