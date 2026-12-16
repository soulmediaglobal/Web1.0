import type { CmsPermission } from '../cms/permissions'

export type CmsUser = {
  user_id: string
  username: string
  full_name: string
  email: string
  permissions: CmsPermission[]
  is_active: boolean
  created_at: string
  updated_at: string
}

export type CmsUserInput = {
  username: string
  full_name: string
  email: string
  password: string
  permissions: CmsPermission[]
}

export type CmsUserUpdate = Partial<Pick<CmsUser, 'username' | 'full_name' | 'permissions' | 'is_active'>>

export type LoginRecord = {
  id: string
  user_id: string
  ip_address: string | null
  user_agent: string | null
  city: string | null
  country: string | null
  location_source: 'device' | 'ip' | null
  logged_in_at: string
}

export type ActivityArea = 'inquiries' | 'employees' | 'people' | 'work'
export type ActivityAction = 'create' | 'update' | 'delete' | 'reveal'

export type ActivityRecord = {
  id: string
  user_id: string | null
  area: ActivityArea
  action: ActivityAction
  entity_id: string | null
  entity_label: string | null
  changed_fields: string[]
  created_at: string
}

export type LastLogin = { user_id: string; last_login_at: string; login_count: number }

export type Paged<T> = { rows: T[]; total: number }
