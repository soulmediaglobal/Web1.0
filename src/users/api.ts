import { FunctionsHttpError } from '@supabase/supabase-js'
import { supabaseCms } from '../lib/supabaseCms'
import type { ActivityRecord, CmsUser, CmsUserInput, CmsUserUpdate, LastLogin, LoginRecord, Paged } from './types'

export const AUDIT_PAGE_SIZE = 20
const userColumns = 'user_id,username,full_name,email,permissions,is_active,created_at,updated_at'
const loginColumns = 'id,user_id,ip_address,user_agent,city,country,location_source,logged_in_at'
const activityColumns = 'id,user_id,area,action,entity_id,entity_label,changed_fields,created_at'
const mobilePatterns = ['%Mobi%', '%Android%', '%iPhone%', '%iPad%', '%iPod%']

function client() {
  if (!supabaseCms) throw new Error('CMS is not configured.')
  return supabaseCms
}

async function invokeUserAdmin(body: Record<string, unknown>): Promise<CmsUser> {
  const { data, error } = await client().functions.invoke('cms-user-admin', { body })
  if (error) {
    if (error instanceof FunctionsHttpError) {
      const payload = await error.context.json().catch(() => null)
      throw new Error(payload?.error ?? 'Unable to save this user.')
    }
    throw new Error('Unable to reach the user service. Please try again.')
  }
  return data.user as CmsUser
}

export async function listCmsUsers(): Promise<CmsUser[]> {
  const { data, error } = await client().from('cms_users').select(userColumns).order('full_name')
  if (error) throw error
  return (data ?? []) as CmsUser[]
}

export async function listLastLogins(): Promise<Record<string, LastLogin>> {
  const { data, error } = await client().from('cms_user_last_login').select('user_id,last_login_at,login_count')
  if (error) throw error
  return Object.fromEntries(((data ?? []) as LastLogin[]).map((row) => [row.user_id, row]))
}

export function createCmsUser(input: CmsUserInput) {
  return invokeUserAdmin({ action: 'create', ...input })
}

export function updateCmsUser(userId: string, changes: CmsUserUpdate) {
  return invokeUserAdmin({ action: 'update', user_id: userId, ...changes })
}

export async function listLoginHistory(page: number, userId?: string): Promise<Paged<LoginRecord>> {
  const from = (page - 1) * AUDIT_PAGE_SIZE
  let query = client().from('login_history').select(loginColumns, { count: 'exact' }).order('logged_in_at', { ascending: false })
  if (userId) query = query.eq('user_id', userId)
  const { data, error, count } = await query.range(from, from + AUDIT_PAGE_SIZE - 1)
  if (error) throw error
  return { rows: (data ?? []) as LoginRecord[], total: count ?? 0 }
}

export async function listRecentLogins(userId: string, limit = 5): Promise<LoginRecord[]> {
  const { data, error } = await client().from('login_history').select(loginColumns).eq('user_id', userId).order('logged_in_at', { ascending: false }).limit(limit)
  if (error) throw error
  return (data ?? []) as LoginRecord[]
}

export async function listActivity(page: number, userId?: string, area?: string): Promise<Paged<ActivityRecord>> {
  const from = (page - 1) * AUDIT_PAGE_SIZE
  let query = client().from('cms_activity_log').select(activityColumns, { count: 'exact' }).order('created_at', { ascending: false })
  if (userId) query = query.eq('user_id', userId)
  if (area) query = query.eq('area', area)
  const { data, error, count } = await query.range(from, from + AUDIT_PAGE_SIZE - 1)
  if (error) throw error
  return { rows: (data ?? []) as ActivityRecord[], total: count ?? 0 }
}

export async function lastActivityAt(userId: string): Promise<string | null> {
  const { data, error } = await client().from('cms_activity_log').select('created_at').eq('user_id', userId).order('created_at', { ascending: false }).limit(1)
  if (error) throw error
  return data?.[0]?.created_at ?? null
}

function startOfLocalDay(daysAgo = 0) {
  const date = new Date()
  date.setHours(0, 0, 0, 0)
  date.setDate(date.getDate() - daysAgo)
  return date.toISOString()
}

export type LoginStats = { total: number; today: number; lastSevenDays: number; desktop: number; mobile: number; unknown: number }

export async function loginStats(): Promise<LoginStats> {
  const base = () => client().from('login_history').select('id', { count: 'exact', head: true })
  const run = async (query: PromiseLike<{ count: number | null; error: unknown }>) => {
    const { count: result, error } = await query
    if (error) throw error
    return result ?? 0
  }
  const [total, today, lastSevenDays, mobile, unknown] = await Promise.all([
    run(base()),
    run(base().gte('logged_in_at', startOfLocalDay())),
    run(base().gte('logged_in_at', startOfLocalDay(6))),
    run(base().or(mobilePatterns.map((pattern) => `user_agent.ilike.${pattern}`).join(','))),
    run(base().is('user_agent', null)),
  ])
  return { total, today, lastSevenDays, mobile, unknown, desktop: Math.max(0, total - mobile - unknown) }
}

// Ends every session of a CMS user on every device; their CMS data access stops at once.
// Allowed for users with User Administration access, or for your own account.
export async function signOutUserEverywhere(userId: string): Promise<number> {
  const { data, error } = await client().rpc('cms_sign_out_user_everywhere', { p_user_id: userId })
  if (error) throw new Error(error.message)
  return typeof data === 'number' ? data : 0
}

// After ending your own sessions, clear this browser's copy too (the server session is already gone).
export async function clearLocalSession() {
  await client().auth.signOut({ scope: 'local' })
}
