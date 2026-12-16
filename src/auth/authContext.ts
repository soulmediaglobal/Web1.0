import { createContext, useContext } from 'react'
import type { Session, User } from '@supabase/supabase-js'
import type { CmsPermission } from '../cms/permissions'

export type CmsRole = 'admin'

export type CmsProfile = {
  username: string
  full_name: string
  email: string
  permissions: CmsPermission[]
}

export type AuthContextValue = {
  session: Session | null
  user: User | null
  role: CmsRole | null
  profile: CmsProfile | null
  permissions: CmsPermission[]
  hasPermission: (permission: CmsPermission) => boolean
  isCmsUser: boolean
  loading: boolean
  error: string | null
  refreshProfile: () => Promise<void>
}

export const AuthContext = createContext<AuthContextValue | undefined>(undefined)

export function useAuth() {
  const context = useContext(AuthContext)

  if (!context) {
    throw new Error('useAuth must be used within AuthProvider.')
  }

  return context
}
