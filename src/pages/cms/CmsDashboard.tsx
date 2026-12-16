import { useEffect, useMemo, useState } from 'react'
import { useAuth } from '../../auth/authContext'
import { cmsPermissionMeta, type CmsPermission } from '../../cms/permissions'
import { loadDashboard, type DashboardData } from '../../dashboard/api'
import { daysUntil, hasLeft } from '../../employees/dates'
import { documentTypeLabels, type DocumentType } from '../../employees/types'
import { formatDateTime } from '../../users/format'

type Props = { onNavigate: (view: CmsPermission, employeeId?: string) => void }
type Attention = { key: string; title: string; detail: string; urgent: boolean; order: number; action: string; go: () => void }

const WARNING_DAYS = 30
const dayName = new Intl.DateTimeFormat('en-US', { weekday: 'short' })
const longDate = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
const actionWords = { create: 'created', update: 'updated', delete: 'deleted', reveal: 'viewed' } as const

function greeting(hour: number) {
  if (hour < 11) return 'Good morning'
  if (hour < 15) return 'Good afternoon'
  return 'Good evening'
}

function ago(iso: string) {
  const minutes = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000))
  if (minutes < 60) return minutes <= 1 ? 'just now' : `${minutes} min ago`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'} ago`
  const days = Math.round(hours / 24)
  return days === 1 ? 'yesterday' : `${days} days ago`
}

function plural(count: number, word: string) {
  return `${count} ${word}${count === 1 ? '' : 's'}`
}

function endsText(days: number, what: string) {
  if (days < 0) return `${what} ended ${plural(-days, 'day')} ago`
  if (days === 0) return `${what} ends today`
  return `${what} ends in ${plural(days, 'day')}`
}

// CMS dashboard (design D3): greeting, small charts, what needs attention and recent activity.
// Every block is shown only to users with access to the menu it comes from.
export function CmsDashboard({ onNavigate }: Props) {
  const { profile, hasPermission } = useAuth()
  // Plain booleans, so a session refresh does not reload the dashboard.
  const [canInquiries, canEmployees, canPeople, canWork, canAudit] = (['inquiries', 'employees', 'people', 'work', 'audit_log'] as const).map((permission) => hasPermission(permission))
  const access = useMemo(() => ({ inquiries: canInquiries, employees: canEmployees, people: canPeople, work: canWork, audit: canAudit }), [canInquiries, canEmployees, canPeople, canWork, canAudit])
  const [data, setData] = useState<DashboardData | null>(null)
  const [now] = useState(() => new Date())

  useEffect(() => {
    let active = true
    loadDashboard(access).then((next) => { if (active) setData(next) })
    return () => { active = false }
  }, [access])

  const firstName = (profile?.full_name ?? '').split(/\s+/)[0] || 'there'

  const inquiryStats = useMemo(() => {
    if (!data?.inquiries) return null
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime()
    const count = (status: string) => data.inquiries?.filter((item) => item.status === status).length ?? 0
    return {
      total: data.inquiries.length,
      thisMonth: data.inquiries.filter((item) => new Date(item.created_at).getTime() >= monthStart).length,
      new: count('new'), contacted: count('contacted'), closed: count('closed'),
    }
  }, [data, now])

  const week = useMemo(() => {
    if (!data?.signIns) return null
    const days = Array.from({ length: 7 }, (_, index) => {
      const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6 + index)
      return { key: day.toDateString(), label: dayName.format(day), count: 0 }
    })
    for (const value of data.signIns) {
      const slot = days.find((day) => day.key === new Date(value).toDateString())
      if (slot) slot.count += 1
    }
    return days
  }, [data, now])

  const employeesActive = useMemo(() => data?.employees?.filter((employee) => !hasLeft(employee.exit_date)) ?? null, [data])
  const employeeName = useMemo(() => Object.fromEntries((data?.employees ?? []).map((employee) => [employee.id, employee])), [data])

  const attention = useMemo(() => {
    const items: Attention[] = []
    for (const inquiry of [...(data?.inquiries ?? [])].filter((item) => item.status === 'new').reverse()) {
      items.push({ key: `inq-${inquiry.id}`, title: `New inquiry, waiting ${ago(inquiry.created_at).replace(' ago', '')}`, detail: [inquiry.name ?? inquiry.identity_title, inquiry.organization].filter(Boolean).join(' · '), urgent: true, order: -1, action: 'Open inquiries', go: () => onNavigate('inquiries') })
    }
    for (const employee of employeesActive ?? []) {
      if (!employee.contract_end) continue
      const days = daysUntil(employee.contract_end)
      if (days > WARNING_DAYS) continue
      items.push({ key: `contract-${employee.id}`, title: endsText(days, employee.employment_status === 'probation' ? 'Probation' : 'Contract'), detail: [employee.full_name, employee.position].filter(Boolean).join(' · '), urgent: days <= 14, order: days, action: 'Open employee', go: () => onNavigate('employees', employee.id) })
    }
    for (const document of data?.documents ?? []) {
      const owner = employeeName[document.employee_id]
      if (!owner || hasLeft(owner.exit_date)) continue
      const days = daysUntil(document.valid_until)
      const name = document.label ?? documentTypeLabels[document.doc_type as DocumentType] ?? 'Document'
      items.push({ key: `doc-${document.id}`, title: days < 0 ? `Document expired ${plural(-days, 'day')} ago` : days === 0 ? 'Document expires today' : `Document expires in ${plural(days, 'day')}`, detail: `${owner.full_name} · ${name}`, urgent: days <= 14, order: days, action: 'Open employee', go: () => onNavigate('employees', owner.id) })
    }
    return items.sort((a, b) => a.order - b.order)
  }, [data, employeesActive, employeeName, onNavigate])

  const contractsEnding = employeesActive?.filter((employee) => employee.contract_end && daysUntil(employee.contract_end) <= WARNING_DAYS).length ?? 0
  const documentsExpiring = attention.filter((item) => item.key.startsWith('doc-')).length

  const summary = useMemo(() => {
    if (!data) return 'Loading today’s overview…'
    const parts: string[] = []
    if (inquiryStats) parts.push(inquiryStats.new ? `${plural(inquiryStats.new, 'inquiry')} waiting for a reply` : 'no inquiries waiting')
    if (employeesActive) parts.push(contractsEnding ? `${plural(contractsEnding, 'contract')} ending within ${WARNING_DAYS} days` : 'no contracts ending soon')
    if (week) parts.push(`${plural(week[6].count, 'sign-in')} today`)
    if (!parts.length) return 'Choose a menu on the left to get started.'
    const sentence = parts.join(', ')
    return `${sentence.charAt(0).toUpperCase()}${sentence.slice(1)}.`
  }, [data, inquiryStats, employeesActive, contractsEnding, week])

  const maxDay = Math.max(1, ...(week?.map((day) => day.count) ?? [0]))
  const contentCount = (list: { status: string }[] | null, status: string) => list?.filter((row) => row.status === status).length ?? 0
  const showContent = data?.people || data?.work

  return (
    <section className="cms-dash">
      <header className="cms-dash__hero">
        <div>
          <p className="cms-dash__label">{longDate.format(now)}</p>
          <h1>{greeting(now.getHours())},<br /><span>{firstName}.</span></h1>
        </div>
        <p className="cms-dash__summary" aria-live="polite">{summary}</p>
      </header>

      {!data ? <p className="cms-state" role="status">Loading dashboard…</p> : (
        <div className="cms-dash__grid">
          {inquiryStats ? (
            <article className="cms-dash__card">
              <p className="cms-dash__label">Inquiry pipeline</p>
              <p className="cms-dash__big">{inquiryStats.total} <small>total · {inquiryStats.thisMonth} this month</small></p>
              {([['New', inquiryStats.new, 'is-new'], ['Contacted', inquiryStats.contacted, 'is-contacted'], ['Closed', inquiryStats.closed, 'is-closed']] as const).map(([label, value, tone]) => (
                <div key={label} className="cms-dash__bar">
                  <span>{label}</span>
                  <span className="cms-dash__track"><span className={tone} style={{ width: `${inquiryStats.total ? Math.round((value / inquiryStats.total) * 100) : 0}%` }} /></span>
                  <strong>{value}</strong>
                </div>
              ))}
              <button type="button" className="cms-link-button" onClick={() => onNavigate('inquiries')}>Open inquiries ›</button>
            </article>
          ) : null}

          {week ? (
            <article className="cms-dash__card">
              <p className="cms-dash__label">Sign-ins · last 7 days</p>
              <div className="cms-dash__chart" role="img" aria-label={week.map((day) => `${day.label}: ${day.count}`).join(', ')}>
                {week.map((day, index) => (
                  <div key={day.key} className={index === 6 ? 'is-today' : undefined}>
                    <strong>{day.count}</strong>
                    <span className="cms-dash__column"><span style={{ height: `${Math.max(2, Math.round((day.count / maxDay) * 100))}%` }} /></span>
                    <small>{day.label}</small>
                  </div>
                ))}
              </div>
            </article>
          ) : null}

          {employeesActive ? (
            <article className="cms-dash__card">
              <p className="cms-dash__label">Employees</p>
              <dl className="cms-dash__list">
                <div><dt>Active</dt><dd>{employeesActive.length}</dd></div>
                <div><dt>Contracts ending ≤ {WARNING_DAYS} days</dt><dd className={contractsEnding ? 'is-accent' : undefined}>{contractsEnding}</dd></div>
                <div><dt>Documents expiring</dt><dd className={documentsExpiring ? 'is-accent' : undefined}>{documentsExpiring}</dd></div>
              </dl>
              <button type="button" className="cms-link-button" onClick={() => onNavigate('employees')}>Open employees ›</button>
            </article>
          ) : null}

          {showContent ? (
            <article className="cms-dash__card">
              <p className="cms-dash__label">Content</p>
              <dl className="cms-dash__list">
                {data.people ? <div><dt>People · published</dt><dd>{contentCount(data.people, 'published')}</dd></div> : null}
                {data.work ? <div><dt>Work · published</dt><dd>{contentCount(data.work, 'published')}</dd></div> : null}
                {data.work ? <div><dt>Work · draft</dt><dd className={contentCount(data.work, 'draft') ? 'is-accent' : undefined}>{contentCount(data.work, 'draft')}</dd></div> : null}
              </dl>
              <button type="button" className="cms-link-button" onClick={() => onNavigate(data.work ? 'work' : 'people')}>Open content ›</button>
            </article>
          ) : null}

          {access.inquiries || access.employees ? (
            <article className="cms-dash__card cms-dash__card--wide">
              <p className="cms-dash__label">Needs attention</p>
              {attention.length ? (
                <ul className="cms-dash__attention">
                  {attention.slice(0, 6).map((item) => (
                    <li key={item.key} className={item.urgent ? 'is-urgent' : undefined}>
                      <span><strong>{item.title}</strong><small>{item.detail}</small></span>
                      <button type="button" className="cms-link-button" onClick={item.go}>{item.action} ›</button>
                    </li>
                  ))}
                </ul>
              ) : <p className="cms-state cms-state--empty">Nothing needs attention right now.</p>}
              {attention.length > 6 ? <p className="cms-input-hint">{attention.length - 6} more not shown.</p> : null}
            </article>
          ) : null}

          {data.activity ? (
            <article className="cms-dash__card cms-dash__card--wide">
              <p className="cms-dash__label">Recent activity</p>
              {data.activity.length ? (
                <ul className="cms-dash__activity">
                  {data.activity.map((entry) => {
                    const actor = entry.user_id ? data.users[entry.user_id]?.full_name ?? 'A CMS user' : 'System'
                    return (
                      <li key={entry.id}>
                        <span><strong>{actor}</strong> {actionWords[entry.action]} {cmsPermissionMeta[entry.area].label.toLowerCase()}{entry.entity_label ? `: ${entry.entity_label}` : ''}</span>
                        <small title={formatDateTime(entry.created_at)}>{ago(entry.created_at)}</small>
                      </li>
                    )
                  })}
                </ul>
              ) : <p className="cms-state cms-state--empty">No activity yet.</p>}
              <button type="button" className="cms-link-button" onClick={() => onNavigate('audit_log')}>Open User Audit Log ›</button>
            </article>
          ) : null}
        </div>
      )}
    </section>
  )
}
