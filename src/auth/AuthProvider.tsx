import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabaseCms } from '../lib/supabaseCms'
import { isCmsPermission } from '../cms/permissions'
import { AuthContext, type AuthContextValue, type CmsProfile, type CmsRole } from './authContext'

type CmsAccess = { role: CmsRole; profile: CmsProfile }

async function getCmsAccess(userId: string): Promise<CmsAccess | null> {
  if (!supabaseCms) return null

  const { data, error } = await supabaseCms
    .from('cms_users')
    .select('role, username, full_name, email, permissions')
    .eq('user_id', userId)
    .eq('is_active', true)
    .maybeSingle()

  if (error) {
    throw error
  }

  if (data?.role !== 'admin') return null

  return {
    role: 'admin',
    profile: {
      username: data.username,
      full_name: data.full_name,
      email: data.email,
      permissions: (data.permissions ?? []).filter(isCmsPermission),
    },
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [role, setRole] = useState<CmsRole | null>(null)
  const [profile, setProfile] = useState<CmsProfile | null>(null)
  const [loading, setLoading] = useState(Boolean(supabaseCms))
  const [error, setError] = useState<string | null>(
    supabaseCms ? null : 'CMS authentication is not configured.',
  )
  // The user whose CMS access has been (or is being) verified.
  const verifiedUserId = useRef<string | null>(null)

  useEffect(() => {
    if (!supabaseCms) {
      return
    }

    let active = true

    const resolveAuthorization = async (nextSession: Session | null) => {
      if (!active) return

      // Always keep the latest session (fresh access token) without touching the UI.
      setSession(nextSession)

      const nextUserId = nextSession?.user?.id ?? null

      if (!nextUserId) {
        verifiedUserId.current = null
        setRole(null)
        setProfile(null)
        setError(null)
        setLoading(false)
        return
      }

      // Same user as before: this is a token refresh or a tab/window refocus.
      // Do not re-verify or show the loading screen, so open forms and views keep their state.
      if (nextUserId === verifiedUserId.current) return

      verifiedUserId.current = nextUserId
      setLoading(true)
      setRole(null)
      setProfile(null)
      setError(null)

      try {
        const access = await getCmsAccess(nextUserId)

        if (!active) return

        setRole(access?.role ?? null)
        setProfile(access?.profile ?? null)
      } catch {
        if (!active) return

        verifiedUserId.current = null
        setError('Unable to verify CMS access.')
      } finally {
        if (active) {
          setLoading(false)
        }
      }
    }

    void supabaseCms.auth.getSession().then(({ data, error: sessionError }) => {
      if (!active) return

      if (sessionError) {
        setError('Unable to restore CMS session.')
        setLoading(false)
        return
      }

      void resolveAuthorization(data.session)
    })

    const {
      data: { subscription },
    } = supabaseCms.auth.onAuthStateChange((_event, nextSession) => {
      // Defer Supabase calls out of the auth callback (recommended by Supabase to avoid lock deadlocks).
      setTimeout(() => {
        void resolveAuthorization(nextSession)
      }, 0)
    })

    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [])

  // Re-read the signed-in user's own profile (e.g. after editing it) without a loading screen.
  const refreshProfile = useCallback(async () => {
    const userId = verifiedUserId.current
    if (!userId) return
    try {
      const access = await getCmsAccess(userId)
      setRole(access?.role ?? null)
      setProfile(access?.profile ?? null)
    } catch {
      // Keep the current profile; the next sign-in re-verifies it.
    }
  }, [])

  const value = useMemo<AuthContextValue>(() => {
    const permissions = profile?.permissions ?? []
    return {
      session,
      user: session?.user ?? null,
      role,
      profile,
      permissions,
      hasPermission: (permission) => permissions.includes(permission),
      isCmsUser: role !== null && permissions.length > 0,
      loading,
      error,
      refreshProfile,
    }
  }, [session, role, profile, loading, error, refreshProfile])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
