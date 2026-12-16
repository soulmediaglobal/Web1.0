import { useCallback, useEffect, useMemo, useState } from 'react'
import { useScrollToTop } from '../../cms/useScrollToTop'
import { Download, Plus, Search, UsersRound } from 'lucide-react'
import { Button } from '../../cms/components/Button'
import { listEmployees, signedPhotoUrls } from '../../employees/api'
import { daysUntil, formatDate, hasLeft } from '../../employees/dates'
import { EmployeeDetail } from './EmployeeDetail'
import { employmentStatusLabels, type EmployeeListItem, type EmploymentStatus } from '../../employees/types'

const CONTRACT_WARNING_DAYS = 30
type Presence = 'active' | 'left' | 'all'

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join('')
}

// CSV of the rows currently shown (filters apply). Work data only: no personal or sensitive fields.
function exportCsv(rows: EmployeeListItem[], managerless = '') {
  const header = ['Employee no.', 'Full name', 'Nickname', 'Division', 'Position', 'Status', 'Join date', 'Contract end', 'Last working day', 'Work email']
  const cell = (value: string | null) => {
    const text = value ?? managerless
    return /[",\n;]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
  }
  const lines = rows.map((row) => [row.employee_no, row.full_name, row.nickname, row.division, row.position, employmentStatusLabels[row.employment_status], row.join_date, row.contract_end, row.exit_date, row.work_email].map(cell).join(','))
  const blob = new Blob(['\uFEFF' + [header.join(','), ...lines].join('\r\n')], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  const now = new Date()
  link.href = url
  link.download = `employees-${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}.csv`
  link.click()
  URL.revokeObjectURL(url)
}

function ContractCell({ employee }: { employee: EmployeeListItem }) {
  if (hasLeft(employee.exit_date)) return <span className="cms-employee-muted">Left {formatDate(employee.exit_date)}</span>
  if (!employee.contract_end) return <span className="cms-employee-muted">—</span>
  const days = daysUntil(employee.contract_end)
  if (days < 0) return <span className="cms-chip cms-chip--alert">Ended {formatDate(employee.contract_end)}</span>
  if (days <= CONTRACT_WARNING_DAYS) return <span className="cms-chip cms-chip--alert">{days === 0 ? 'Ends today' : `Ends in ${days} day${days === 1 ? '' : 's'}`}</span>
  return <span>{formatDate(employee.contract_end)}</span>
}

export function EmployeePage({ initialEmployeeId }: { initialEmployeeId?: string } = {}) {
  const [employees, setEmployees] = useState<EmployeeListItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [division, setDivision] = useState('')
  const [status, setStatus] = useState<EmploymentStatus | ''>('')
  const [presence, setPresence] = useState<Presence>('active')
  // null = list, 'new' = add form, otherwise the open employee's id.
  const [selected, setSelected] = useState<string | 'new' | null>(initialEmployeeId ?? null)
  useScrollToTop(selected ?? 'list')
  const [version, setVersion] = useState(0)

  useEffect(() => {
    let active = true
    listEmployees()
      .then((rows) => { if (active) { setEmployees(rows); setError(null) } })
      .catch(() => { if (active) setError('Unable to load employees. Check that your account has Employee access.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [version])

  // Photos are private; load short-lived links for the ones in the list.
  const [photoUrls, setPhotoUrls] = useState<Record<string, string>>({})
  useEffect(() => {
    let active = true
    const paths = employees.map((employee) => employee.photo_path).filter((path): path is string => Boolean(path))
    if (paths.length) signedPhotoUrls(paths).then((urls) => { if (active) setPhotoUrls(urls) })
    return () => { active = false }
  }, [employees])

  const reload = useCallback(() => setVersion((value) => value + 1), [])

  const current = useMemo(() => employees.filter((employee) => !hasLeft(employee.exit_date)), [employees])
  const stats = useMemo(() => ({
    active: current.length,
    permanent: current.filter((employee) => employee.employment_status === 'permanent').length,
    contract: current.filter((employee) => employee.employment_status === 'contract' || employee.employment_status === 'probation').length,
    intern: current.filter((employee) => employee.employment_status === 'intern' || employee.employment_status === 'freelance').length,
    ending: current.filter((employee) => employee.contract_end !== null && daysUntil(employee.contract_end) <= CONTRACT_WARNING_DAYS).length,
  }), [current])
  const divisions = useMemo(() => [...new Set(employees.map((employee) => employee.division).filter((value): value is string => Boolean(value)))].sort(), [employees])

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return employees.filter((employee) => {
      const left = hasLeft(employee.exit_date)
      if (presence === 'active' && left) return false
      if (presence === 'left' && !left) return false
      if (division && employee.division !== division) return false
      if (status && employee.employment_status !== status) return false
      if (!needle) return true
      return [employee.full_name, employee.nickname, employee.employee_no, employee.position, employee.division]
        .some((value) => value?.toLowerCase().includes(needle))
    })
  }, [employees, query, division, status, presence])

  if (selected) {
    return (
      <EmployeeDetail
        key={selected}
        employeeId={selected === 'new' ? null : selected}
        employees={employees}
        onBack={() => { setSelected(null); reload() }}
        onSaved={(id) => { reload(); if (selected === 'new') setSelected(id) }}
      />
    )
  }

  return (
    <section>
      <div className="cms-page-heading cms-page-heading--actions">
        <div><h1>Employee</h1><p>Employee records: identity, contract, payroll and documents. Employees are not CMS users and cannot sign in.</p></div>
        <div className="cms-heading-actions">
          <Button variant="outline" startIcon={<Download size={16} />} onClick={() => exportCsv(visible)} disabled={loading || Boolean(error) || visible.length === 0} title="Exports the employees shown below (filters apply), without personal or sensitive data.">Export CSV</Button>
          <Button startIcon={<Plus size={16} />} onClick={() => setSelected('new')} disabled={Boolean(error)}>Add employee</Button>
        </div>
      </div>

      {error ? <p className="cms-alert cms-alert--error" role="alert">{error}</p> : null}

      {!error ? (
        <dl className="cms-stat-grid cms-employee-stats">
          <div className="cms-stat-card"><dt>Active</dt><dd>{stats.active}</dd></div>
          <div className="cms-stat-card"><dt>Permanent</dt><dd>{stats.permanent}</dd></div>
          <div className="cms-stat-card"><dt>Contract / probation</dt><dd>{stats.contract}</dd></div>
          <div className="cms-stat-card"><dt>Intern / freelance</dt><dd>{stats.intern}</dd></div>
          <div className="cms-stat-card"><dt>Contracts ending ≤ {CONTRACT_WARNING_DAYS} days</dt><dd className={stats.ending ? 'is-accent' : undefined}>{stats.ending}</dd></div>
        </dl>
      ) : null}

      {!error ? (
        <div className="cms-employee-toolbar" role="search">
          <label className="cms-employee-search">
            <Search size={16} aria-hidden="true" />
            <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search name, employee no., position…" aria-label="Search employees" />
          </label>
          <select className="cms-select" value={division} onChange={(event) => setDivision(event.target.value)} aria-label="Division">
            <option value="">All divisions</option>
            {divisions.map((name) => <option key={name} value={name}>{name}</option>)}
          </select>
          <select className="cms-select" value={status} onChange={(event) => setStatus(event.target.value as EmploymentStatus | '')} aria-label="Employment status">
            <option value="">All status</option>
            {Object.entries(employmentStatusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          <select className="cms-select" value={presence} onChange={(event) => setPresence(event.target.value as Presence)} aria-label="Active or left">
            <option value="active">Active</option>
            <option value="left">Left</option>
            <option value="all">Everyone</option>
          </select>
        </div>
      ) : null}

      {loading ? <p className="cms-state" role="status">Loading employees…</p> : null}

      {!loading && !error && employees.length === 0 ? (
        <section className="cms-empty-card">
          <div className="cms-empty-card__icon"><UsersRound size={28} /></div>
          <div><h2>No employees yet</h2><p>Use Add employee to create the first record.</p></div>
        </section>
      ) : null}

      {!loading && !error && employees.length > 0 ? (
        <div className="cms-table-wrap"><table className="cms-table cms-employee-table">
          <thead><tr><th>Employee</th><th>Position</th><th>Status</th><th>Joined</th><th>Contract</th></tr></thead>
          <tbody>
            {visible.length ? visible.map((employee) => (
              <tr key={employee.id} onClick={() => setSelected(employee.id)} tabIndex={0} onKeyDown={(event) => { if (event.key === 'Enter') setSelected(employee.id) }}>
                <td>
                  <span className="cms-employee-cell">
                    <span className="cms-employee-avatar" aria-hidden="true">{employee.photo_path && photoUrls[employee.photo_path] ? <img src={photoUrls[employee.photo_path]} alt="" /> : initials(employee.full_name)}</span>
                    <span><strong>{employee.full_name}</strong><small>{[employee.nickname, employee.employee_no].filter(Boolean).join(' · ') || '—'}</small></span>
                  </span>
                </td>
                <td><span className="cms-employee-stack"><span>{employee.position ?? '—'}</span><small>{employee.division ?? ''}</small></span></td>
                <td><span className={`cms-chip cms-chip--employment-${employee.employment_status}`}>{employmentStatusLabels[employee.employment_status]}</span></td>
                <td>{formatDate(employee.join_date)}</td>
                <td><ContractCell employee={employee} /></td>
              </tr>
            )) : <tr className="is-static"><td colSpan={5}>No employees match these filters.</td></tr>}
          </tbody>
        </table></div>
      ) : null}
    </section>
  )
}
