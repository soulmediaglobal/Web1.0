import { useEffect, useState } from 'react'
import { getEmployeeHistory } from '../../employees/api'
import { employeeFieldLabels, type EmployeeHistoryEntry } from '../../employees/types'
import { formatDateTime } from '../../users/format'

const fieldName = (field: string) => employeeFieldLabels[field] ?? field.replace(/_/g, ' ')

function describe(entry: EmployeeHistoryEntry) {
  const document = entry.changed_fields.find((field) => field.startsWith('document: '))
  if (document) {
    const name = document.slice('document: '.length)
    return entry.action === 'create' ? `Uploaded document "${name}"` : `Deleted document "${name}"`
  }
  switch (entry.action) {
    case 'create': return 'Created the employee record'
    case 'delete': return 'Deleted the employee record'
    case 'reveal': return `Viewed ${entry.changed_fields.map(fieldName).join(', ')}`
    default: return `Changed ${entry.changed_fields.map(fieldName).join(', ') || 'details'}`
  }
}

const actionChip: Record<EmployeeHistoryEntry['action'], string> = { create: 'Created', update: 'Updated', delete: 'Deleted', reveal: 'Viewed' }

// History tab: every change to this employee, document upload/delete and reveal of a sensitive number.
export function EmployeeHistory({ employeeId, version }: { employeeId: string; version: number }) {
  const [entries, setEntries] = useState<EmployeeHistoryEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    getEmployeeHistory(employeeId)
      .then((rows) => { if (active) setEntries(rows) })
      .catch((caught: Error) => { if (active) setError(caught.message) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [employeeId, version])

  if (loading) return <p className="cms-state" role="status">Loading history…</p>
  if (error) return <p className="cms-alert cms-alert--error" role="alert">{error}</p>
  if (!entries.length) return <p className="cms-state cms-state--empty">No history yet. Changes to this employee will appear here.</p>
  return (
    <div className="cms-employee-sections">
      <div className="cms-table-wrap"><table className="cms-table">
        <thead><tr><th>When</th><th>Who</th><th>Action</th><th>Details</th></tr></thead>
        <tbody>
          {entries.map((entry) => (
            <tr key={entry.id} className="is-static">
              <td>{formatDateTime(entry.created_at)}</td>
              <td><span className="cms-employee-stack"><span>{entry.actor_name ?? 'Unknown user'}</span><small>{entry.actor_username ? `@${entry.actor_username}` : ''}</small></span></td>
              <td><span className={`cms-chip cms-chip--${entry.action}`}>{actionChip[entry.action]}</span></td>
              <td>{describe(entry)}</td>
            </tr>
          ))}
        </tbody>
      </table></div>
      <p className="cms-input-hint">Only field names are recorded, never the values. Showing 200 most recent entries.</p>
    </div>
  )
}
