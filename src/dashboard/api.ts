import { supabaseCms } from '../lib/supabaseCms'
import { listEmployees } from '../employees/api'
import type { EmployeeListItem } from '../employees/types'
import { listActivity, listCmsUsers } from '../users/api'
import type { ActivityRecord, CmsUser } from '../users/types'

export type DashboardInquiry = { id: string; name: string | null; identity_title: string | null; organization: string; status: 'new' | 'contacted' | 'closed'; created_at: string }
export type DashboardDocument = { id: string; employee_id: string; doc_type: string; label: string | null; valid_until: string }

export type DashboardData = {
  inquiries: DashboardInquiry[] | null
  signIns: string[] | null
  employees: EmployeeListItem[] | null
  documents: DashboardDocument[] | null
  people: { status: string }[] | null
  work: { status: string }[] | null
  activity: ActivityRecord[] | null
  users: Record<string, CmsUser>
}

type Access = { inquiries: boolean; employees: boolean; people: boolean; work: boolean; audit: boolean }

function client() {
  if (!supabaseCms) throw new Error('CMS is not configured.')
  return supabaseCms
}

function isoDate(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

async function rows<T>(query: PromiseLike<{ data: unknown; error: unknown }>): Promise<T[]> {
  const { data, error } = await query
  if (error) throw error
  return (data ?? []) as T[]
}

// Loads only what the signed-in user may see; a failed block shows as unavailable, not as an error page.
export async function loadDashboard(access: Access): Promise<DashboardData> {
  const db = client()
  const weekAgo = new Date()
  weekAgo.setHours(0, 0, 0, 0)
  weekAgo.setDate(weekAgo.getDate() - 6)
  const soon = new Date()
  soon.setDate(soon.getDate() + 30)

  const settle = async <T,>(enabled: boolean, load: () => Promise<T>): Promise<T | null> => {
    if (!enabled) return null
    try { return await load() } catch { return null }
  }

  const [inquiries, signIns, employees, documents, people, work, activity, users] = await Promise.all([
    settle(access.inquiries, () => rows<DashboardInquiry>(db.from('contact_inquiries').select('id,name,identity_title,organization,status,created_at').order('created_at', { ascending: false }).limit(1000))),
    settle(access.audit, async () => (await rows<{ logged_in_at: string }>(db.from('login_history').select('logged_in_at').gte('logged_in_at', weekAgo.toISOString()).limit(2000))).map((row) => row.logged_in_at)),
    settle(access.employees, () => listEmployees()),
    settle(access.employees, () => rows<DashboardDocument>(db.from('employee_documents').select('id,employee_id,doc_type,label,valid_until').not('valid_until', 'is', null).lte('valid_until', isoDate(soon)).order('valid_until'))),
    settle(access.people, () => rows<{ status: string }>(db.from('leadership').select('status'))),
    settle(access.work, () => rows<{ status: string }>(db.from('case_studies').select('status'))),
    settle(access.audit, async () => (await listActivity(1)).rows.slice(0, 5)),
    settle(access.audit, () => listCmsUsers()),
  ])

  return {
    inquiries, signIns, employees, documents, people, work, activity,
    users: Object.fromEntries((users ?? []).map((user) => [user.user_id, user])),
  }
}
