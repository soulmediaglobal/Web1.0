// One permission per CMS menu. Keep in sync with the cms_users_permissions_valid check
// constraint and the cms-user-admin Edge Function.
export const cmsPermissions = ['inquiries', 'employees', 'people', 'work', 'user_admin', 'audit_log'] as const
export type CmsPermission = (typeof cmsPermissions)[number]

export const cmsPermissionGroups = ['Operations', 'Content', 'Configuration'] as const
export type CmsPermissionGroup = (typeof cmsPermissionGroups)[number]

export const cmsPermissionMeta: Record<CmsPermission, { label: string; group: CmsPermissionGroup; description: string }> = {
  inquiries: { label: 'Contact Inquiries', group: 'Operations', description: 'Read contact requests and update their follow-up status.' },
  employees: { label: 'Employee', group: 'Operations', description: 'See and manage employee records, including personal, payroll and BPJS data.' },
  people: { label: 'People', group: 'Content', description: 'Manage Founders and Team profiles, including photos.' },
  work: { label: 'Work', group: 'Content', description: 'Manage case studies, their images, tags and testimonials.' },
  user_admin: { label: 'User Administration', group: 'Configuration', description: 'Add CMS users, change their access and deactivate them.' },
  audit_log: { label: 'User Audit Log', group: 'Configuration', description: 'See every sign-in and every content change.' },
}

export function isCmsPermission(value: unknown): value is CmsPermission {
  return typeof value === 'string' && (cmsPermissions as readonly string[]).includes(value)
}
