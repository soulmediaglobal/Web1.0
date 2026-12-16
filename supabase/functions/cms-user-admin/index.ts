// CMS User Administration: create users, change their menu access, deactivate/reactivate.
// Runs server-side because creating sign-in accounts needs the service-role key.
import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2'

const PERMISSIONS = ['inquiries', 'employees', 'people', 'work', 'user_admin', 'audit_log'] as const
type Permission = (typeof PERMISSIONS)[number]

const usernamePattern = /^[a-z0-9._-]{3,32}$/
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const MIN_PASSWORD_LENGTH = 8
const BAN_FOREVER = '876000h'
const PROFILE_COLUMNS = 'user_id, username, full_name, email, permissions, is_active, created_at, updated_at'

const allowedOrigins = new Set([
  'https://soulmedia.id',
  'https://www.soulmedia.id',
  'https://soul-media-global-website.web.app',
  'https://soul-media-global-website.firebaseapp.com',
  'http://127.0.0.1:3000',
  'http://localhost:3000',
])
const configuredSiteOrigin = Deno.env.get('PUBLIC_SITE_ORIGIN')
if (configuredSiteOrigin) allowedOrigins.add(configuredSiteOrigin)

function corsHeaders(request: Request) {
  const headers: Record<string, string> = {
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Content-Type': 'application/json',
  }
  const origin = request.headers.get('origin')
  if (origin && allowedOrigins.has(origin)) headers['Access-Control-Allow-Origin'] = origin
  return headers
}

function reply(request: Request, body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: corsHeaders(request) })
}

class InputError extends Error {}

function text(value: unknown, field: string, { min = 1, max = 200 } = {}) {
  if (typeof value !== 'string') throw new InputError(`${field} is required.`)
  const trimmed = value.trim()
  if (trimmed.length < min || trimmed.length > max) throw new InputError(`${field} must be ${min}-${max} characters.`)
  return trimmed
}

function username(value: unknown) {
  const result = text(value, 'Username', { min: 3, max: 32 }).toLowerCase()
  if (!usernamePattern.test(result)) {
    throw new InputError('Username may only use lowercase letters, numbers, dot, dash and underscore (3-32 characters).')
  }
  return result
}

function permissions(value: unknown): Permission[] {
  if (!Array.isArray(value)) throw new InputError('Access is required.')
  const unique = [...new Set(value)]
  if (!unique.length) throw new InputError('Give the user access to at least one menu.')
  for (const item of unique) {
    if (!PERMISSIONS.includes(item as Permission)) throw new InputError(`Unknown access: ${String(item)}.`)
  }
  return PERMISSIONS.filter((permission) => unique.includes(permission))
}

async function otherActiveUserAdmins(admin: SupabaseClient, excludeUserId: string) {
  const { count, error } = await admin
    .from('cms_users')
    .select('user_id', { count: 'exact', head: true })
    .eq('is_active', true)
    .contains('permissions', ['user_admin'])
    .neq('user_id', excludeUserId)
  if (error) throw error
  return count ?? 0
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders(request) })
  if (request.method !== 'POST') return reply(request, { error: 'Method not allowed.' }, 405)

  const url = Deno.env.get('SUPABASE_URL')
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!url || !serviceKey) return reply(request, { error: 'Server is not configured.' }, 500)
  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })

  // Who is calling, and may they administer users?
  const token = request.headers.get('Authorization')?.replace(/^Bearer\s+/i, '')
  if (!token) return reply(request, { error: 'Sign in required.' }, 401)
  const { data: authData, error: authError } = await admin.auth.getUser(token)
  if (authError || !authData.user) return reply(request, { error: 'Sign in required.' }, 401)
  const callerId = authData.user.id

  const { data: caller, error: callerError } = await admin
    .from('cms_users')
    .select('user_id, is_active, permissions')
    .eq('user_id', callerId)
    .maybeSingle()
  if (callerError) return reply(request, { error: 'Unable to verify access.' }, 500)
  if (!caller?.is_active || !caller.permissions?.includes('user_admin')) {
    return reply(request, { error: 'You do not have access to User Administration.' }, 403)
  }

  let input: Record<string, unknown>
  try {
    input = await request.json()
  } catch {
    return reply(request, { error: 'Invalid request.' }, 400)
  }

  try {
    if (input.action === 'create') {
      const nextUsername = username(input.username)
      const fullName = text(input.full_name, 'Full name', { max: 120 })
      const email = text(input.email, 'Email', { max: 254 }).toLowerCase()
      if (!emailPattern.test(email)) throw new InputError('Email is not valid.')
      if (typeof input.password !== 'string' || input.password.length < MIN_PASSWORD_LENGTH) {
        throw new InputError(`Password must be at least ${MIN_PASSWORD_LENGTH} characters.`)
      }
      const access = permissions(input.permissions)

      const { data: clash, error: clashError } = await admin
        .from('cms_users')
        .select('username, email')
        .or(`username.eq.${nextUsername},email.ilike.${email}`)
      if (clashError) throw clashError
      if (clash?.some((row) => row.username === nextUsername)) throw new InputError('That username is already taken.')
      if (clash?.length) throw new InputError('A CMS user with that email already exists.')

      const { data: created, error: createError } = await admin.auth.admin.createUser({
        email,
        password: input.password,
        email_confirm: true,
        user_metadata: { full_name: fullName, username: nextUsername },
      })
      if (createError || !created.user) {
        const message = createError?.message ?? 'Unable to create the sign-in account.'
        throw new InputError(/already|registered|exists/i.test(message) ? 'That email already has a sign-in account.' : message)
      }

      const { data: profile, error: profileError } = await admin
        .from('cms_users')
        .insert({
          user_id: created.user.id,
          role: 'admin',
          username: nextUsername,
          full_name: fullName,
          email,
          permissions: access,
          is_active: true,
          created_by: callerId,
        })
        .select(PROFILE_COLUMNS)
        .single()
      if (profileError) {
        await admin.auth.admin.deleteUser(created.user.id)
        throw profileError
      }
      return reply(request, { user: profile }, 201)
    }

    if (input.action === 'update') {
      const targetId = text(input.user_id, 'User', { max: 64 })
      const { data: target, error: targetError } = await admin
        .from('cms_users')
        .select('user_id, username, full_name, permissions, is_active')
        .eq('user_id', targetId)
        .maybeSingle()
      if (targetError) throw targetError
      if (!target) return reply(request, { error: 'User not found.' }, 404)

      const changes: Record<string, unknown> = {}
      if (input.username !== undefined) changes.username = username(input.username)
      if (input.full_name !== undefined) changes.full_name = text(input.full_name, 'Full name', { max: 120 })
      if (input.permissions !== undefined) changes.permissions = permissions(input.permissions)
      if (input.is_active !== undefined) {
        if (typeof input.is_active !== 'boolean') throw new InputError('Status is not valid.')
        changes.is_active = input.is_active
      }

      const willHaveUserAdmin = ((changes.permissions as string[] | undefined) ?? target.permissions).includes('user_admin')
      const willBeActive = (changes.is_active as boolean | undefined) ?? target.is_active
      if (targetId === callerId && (!willHaveUserAdmin || !willBeActive)) {
        throw new InputError('You cannot remove your own User Administration access or deactivate yourself.')
      }
      if (target.is_active && target.permissions.includes('user_admin') && (!willHaveUserAdmin || !willBeActive)) {
        if ((await otherActiveUserAdmins(admin, targetId)) === 0) {
          throw new InputError('At least one active user must keep User Administration access.')
        }
      }

      if (changes.username && changes.username !== target.username) {
        const { count, error } = await admin
          .from('cms_users')
          .select('user_id', { count: 'exact', head: true })
          .eq('username', changes.username)
          .neq('user_id', targetId)
        if (error) throw error
        if (count) throw new InputError('That username is already taken.')
      }

      if (!Object.keys(changes).length) throw new InputError('Nothing to update.')

      const { data: profile, error: updateError } = await admin
        .from('cms_users')
        .update(changes)
        .eq('user_id', targetId)
        .select(PROFILE_COLUMNS)
        .single()
      if (updateError) throw updateError

      const authChanges: Record<string, unknown> = {}
      if (changes.username !== undefined || changes.full_name !== undefined) {
        authChanges.user_metadata = { full_name: profile.full_name, username: profile.username }
      }
      // Deactivated users can no longer refresh their session; reactivation lifts the ban.
      if (changes.is_active !== undefined && changes.is_active !== target.is_active) {
        authChanges.ban_duration = changes.is_active ? 'none' : BAN_FOREVER
      }
      if (Object.keys(authChanges).length) {
        const { error } = await admin.auth.admin.updateUserById(targetId, authChanges)
        if (error) throw error
      }

      return reply(request, { user: profile })
    }

    return reply(request, { error: 'Unknown action.' }, 400)
  } catch (error) {
    if (error instanceof InputError) return reply(request, { error: error.message }, 400)
    console.error('cms-user-admin failed', error)
    return reply(request, { error: 'Something went wrong. Please try again.' }, 500)
  }
})
