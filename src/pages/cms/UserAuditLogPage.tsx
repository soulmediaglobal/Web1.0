import { useCallback, useEffect, useState } from 'react'
import { ListToolbar } from '../../cms/components/ListToolbar'
import { Button } from '../../cms/components/Button'
import { LocationCell } from '../../cms/components/LocationCell'
import { Pagination } from '../../cms/components/Pagination'
import { cmsPermissionMeta } from '../../cms/permissions'
import { deviceDetail, deviceLabel, parseUserAgent } from '../../cms/userAgent'
import { AUDIT_PAGE_SIZE, listActivity, listCmsUsers, listLoginHistory, loginStats, type LoginStats } from '../../users/api'
import { fillLoginLocations } from '../../auth/loginLocation'
import { formatDateTime, humanizeField } from '../../users/format'
import type { ActivityRecord, CmsUser, LoginRecord, Paged } from '../../users/types'

type Tab = 'logins' | 'activity'
const actionLabels = { create: 'Created', update: 'Updated', delete: 'Deleted', reveal: 'Viewed' } as const

function UserCell({ userId, users }: { userId: string | null; users: Record<string, CmsUser> }) {
  const user = userId ? users[userId] : undefined
  if (!user) return <td><strong>{userId ? 'Removed user' : 'Unknown'}</strong><span>—</span></td>
  return <td><strong>{user.full_name}</strong><span>@{user.username} · {user.email}</span></td>
}

export function UserAuditLogPage() {
  const [tab, setTab] = useState<Tab>('logins')
  const [page, setPage] = useState(1)
  const [users, setUsers] = useState<Record<string, CmsUser>>({})
  const [stats, setStats] = useState<LoginStats | null>(null)
  const [userFilter, setUserFilter] = useState('')
  const [areaFilter, setAreaFilter] = useState('')
  const [logins, setLogins] = useState<Paged<LoginRecord> | null>(null)
  const [activity, setActivity] = useState<Paged<ActivityRecord> | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const loadPage = useCallback(async (nextTab: Tab, nextPage: number) => {
    setLoading(true); setError(null)
    try {
      if (nextTab === 'logins') setLogins(await listLoginHistory(nextPage))
      else setActivity(await listActivity(nextPage))
    } catch { setError(nextTab === 'logins' ? 'Unable to load sign-in history.' : 'Unable to load content activity.') }
    finally { setLoading(false) }
  }, [])

  useEffect(() => {
    let active = true
    Promise.all([listCmsUsers(), loginStats()])
      .then(([nextUsers, nextStats]) => { if (!active) return; setUsers(Object.fromEntries(nextUsers.map((user) => [user.user_id, user]))); setStats(nextStats) })
      .catch(() => { if (active) setError('Unable to load audit summary.') })
    return () => { active = false }
  }, [])

  // Fill in any missing sign-in locations, then reload the list if something changed.
  const [locationsVersion, setLocationsVersion] = useState(0)
  useEffect(() => {
    let active = true
    fillLoginLocations().then((filled) => { if (active && filled > 0) setLocationsVersion((value) => value + 1) })
    return () => { active = false }
  }, [])

  useEffect(() => {
    let active = true
    const request = tab === 'logins' ? listLoginHistory(page, userFilter || undefined) : listActivity(page, userFilter || undefined, areaFilter || undefined)
    request
      .then((result) => { if (!active) return; if (tab === 'logins') setLogins(result as Paged<LoginRecord>); else setActivity(result as Paged<ActivityRecord>) })
      .catch(() => { if (active) setError(tab === 'logins' ? 'Unable to load sign-in history.' : 'Unable to load content activity.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [tab, page, locationsVersion, userFilter, areaFilter])

  const changeTab = (nextTab: Tab) => { if (nextTab === tab) return; setLoading(true); setError(null); setTab(nextTab); setPage(1) }
  const changeFilter = (setter: (value: string) => void) => (value: string) => { setLoading(true); setError(null); setter(value); setPage(1) }
  const changePage = (nextPage: number) => { setLoading(true); setError(null); setPage(nextPage) }
  const current = tab === 'logins' ? logins : activity

  return <section>
    <div className="cms-page-heading"><h1>User Audit Log</h1><p>Every CMS sign-in, recorded by the database with IP address and device, and every change made to People, Work and Contact Inquiries.</p></div>

    <dl className="cms-stat-grid">
      <div className="cms-stat-card"><dt>Total sign-ins</dt><dd>{stats?.total ?? '…'}</dd></div>
      <div className="cms-stat-card"><dt>Today</dt><dd>{stats?.today ?? '…'}</dd></div>
      <div className="cms-stat-card"><dt>Last 7 days</dt><dd>{stats?.lastSevenDays ?? '…'}</dd></div>
      <div className="cms-stat-card"><dt>Desktop</dt><dd>{stats?.desktop ?? '…'}</dd></div>
      <div className="cms-stat-card"><dt>Mobile</dt><dd>{stats?.mobile ?? '…'}</dd></div>
    </dl>
    {stats?.unknown ? <p className="cms-input-hint">{stats.unknown} sign-in{stats.unknown === 1 ? '' : 's'} had no device information and {stats.unknown === 1 ? 'is' : 'are'} not counted as desktop or mobile.</p> : null}

    <div className="cms-tabs" role="tablist" aria-label="Audit log">
      <button type="button" role="tab" aria-selected={tab === 'logins'} className={tab === 'logins' ? 'is-active' : ''} onClick={() => changeTab('logins')}>Sign-in history</button>
      <button type="button" role="tab" aria-selected={tab === 'activity'} className={tab === 'activity' ? 'is-active' : ''} onClick={() => changeTab('activity')}>Content activity</button>
    </div>

    {error ? <div className="cms-state-group"><p className="cms-alert cms-alert--error" role="alert">{error}</p><Button variant="outline" onClick={() => void loadPage(tab, page)}>Try again</Button></div> : null}
    <ListToolbar
      filters={[
        { label: 'User', value: userFilter, onChange: changeFilter(setUserFilter), options: [{ value: '', label: 'All users' }, ...Object.values(users).sort((a, b) => a.full_name.localeCompare(b.full_name)).map((user) => ({ value: user.user_id, label: `${user.full_name} (@${user.username})` }))] },
        ...(tab === 'activity' ? [{ label: 'Area', value: areaFilter, onChange: changeFilter(setAreaFilter), options: [{ value: '', label: 'All areas' }, ...(['inquiries', 'employees', 'people', 'work'] as const).map((area) => ({ value: area, label: cmsPermissionMeta[area].label }))] }] : []),
      ]} />
    {loading && !current ? <p className="cms-state" role="status">{tab === 'logins' ? 'Loading sign-ins…' : 'Loading content activity…'}</p> : null}

    {tab === 'logins' && logins ? <>
      <div className="cms-table-wrap"><table className="cms-table cms-audit-table"><thead><tr><th>User</th><th>Device</th><th>Device · Browser</th><th>IP address</th><th>Location</th><th>Signed in</th></tr></thead><tbody>
        {logins.rows.length ? logins.rows.map((row) => { const parsed = parseUserAgent(row.user_agent); return <tr key={row.id} className="is-static"><UserCell userId={row.user_id} users={users} /><td><span className={`cms-chip cms-chip--${parsed.deviceType ?? 'unknown'}`}>{deviceLabel(parsed)}</span><span>{parsed.os ?? 'Unknown OS'}</span></td><td>{deviceDetail(parsed)}</td><td>{row.ip_address ?? '—'}</td><LocationCell row={row} /><td>{formatDateTime(row.logged_in_at)}</td></tr> }) : <tr className="is-static"><td colSpan={6}>No sign-ins recorded yet.</td></tr>}
      </tbody></table></div>
      <Pagination page={page} total={logins.total} pageSize={AUDIT_PAGE_SIZE} onPage={changePage} disabled={loading} />
    </> : null}

    {tab === 'activity' && activity ? <>
      <div className="cms-table-wrap"><table className="cms-table cms-audit-table"><thead><tr><th>User</th><th>Menu</th><th>Action</th><th>Item</th><th>Changed</th><th>When</th></tr></thead><tbody>
        {activity.rows.length ? activity.rows.map((row) => <tr key={row.id} className="is-static"><UserCell userId={row.user_id} users={users} /><td>{cmsPermissionMeta[row.area].label}</td><td><span className={`cms-chip cms-chip--${row.action}`}>{actionLabels[row.action]}</span></td><td>{row.entity_label ?? '—'}</td><td>{row.changed_fields.length ? row.changed_fields.map(humanizeField).join(', ') : '—'}</td><td>{formatDateTime(row.created_at)}</td></tr>) : <tr className="is-static"><td colSpan={6}>No content changes recorded yet.</td></tr>}
      </tbody></table></div>
      <Pagination page={page} total={activity.total} pageSize={AUDIT_PAGE_SIZE} onPage={changePage} disabled={loading} />
    </> : null}
  </section>
}
