import { useMemo, useState, type ReactNode } from 'react'
import { BriefcaseBusiness, History, Inbox, LogOut, Menu, PanelLeftClose, UserCog, Users, X } from 'lucide-react'
import { supabaseCms } from '../../lib/supabaseCms'
import { useAuth } from '../../auth/authContext'
import { Button } from '../../cms/components/Button'
import { cmsPermissionGroups, type CmsPermission, type CmsPermissionGroup } from '../../cms/permissions'
import '../../cms/tailadmin.css'
import '../../cms/smg-shell-theme.css'
import logo from '../../assets/Logo.png'
import { ContactInquiriesPage } from './ContactInquiriesPage'
import { PeoplePage } from './PeoplePage'
import { WorkPage } from './WorkPage'
import { UserAdministrationPage } from './UserAdministrationPage'
import { UserAuditLogPage } from './UserAuditLogPage'

type NavItem = { view: CmsPermission; label: string; group: CmsPermissionGroup; icon: ReactNode; render: () => ReactNode }

// Each menu is shown only to users holding the matching permission.
const navItems: NavItem[] = [
  { view: 'inquiries', label: 'Contact Inquiries', group: 'Operations', icon: <Inbox size={20} />, render: () => <ContactInquiriesPage /> },
  { view: 'people', label: 'People', group: 'Content', icon: <Users size={20} />, render: () => <PeoplePage /> },
  { view: 'work', label: 'Work', group: 'Content', icon: <BriefcaseBusiness size={20} />, render: () => <WorkPage /> },
  { view: 'user_admin', label: 'User Administration', group: 'Configuration', icon: <UserCog size={20} />, render: () => <UserAdministrationPage /> },
  { view: 'audit_log', label: 'User Audit Log', group: 'Configuration', icon: <History size={20} />, render: () => <UserAuditLogPage /> },
]

export function CmsShell() {
  const { user, profile, hasPermission } = useAuth()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [signingOut, setSigningOut] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const allowedItems = useMemo(() => navItems.filter((item) => hasPermission(item.view)), [hasPermission])
  const [selectedView, setSelectedView] = useState<CmsPermission | null>(null)
  const current = allowedItems.find((item) => item.view === selectedView) ?? allowedItems[0]
  const selectView = (nextView: CmsPermission) => { setSelectedView(nextView); setSidebarOpen(false) }

  async function handleSignOut() {
    if (!supabaseCms) return
    setSigningOut(true)
    setError(null)
    const { error: signOutError } = await supabaseCms.auth.signOut()
    if (signOutError) {
      setError('Unable to sign out. Please try again.')
      setSigningOut(false)
    }
  }

  return (
    <div className="cms-tailadmin cms-shell">
      <button type="button" className={`cms-sidebar-backdrop${sidebarOpen ? ' is-visible' : ''}`} onClick={() => setSidebarOpen(false)} aria-label="Close navigation" />
      <aside className={`cms-sidebar${sidebarOpen ? ' is-open' : ''}`}>
        <div className="cms-sidebar__brand">
          <img src={logo} alt="Soul Media Global" className="cms-sidebar__logo-img" />
          <button type="button" className="cms-icon-button cms-sidebar__close" onClick={() => setSidebarOpen(false)} aria-label="Close navigation"><X size={20} /></button>
        </div>
        <nav className="cms-sidebar__nav" aria-label="CMS navigation">
          {cmsPermissionGroups.map((group, index) => {
            const items = allowedItems.filter((item) => item.group === group)
            if (!items.length) return null
            return (
              <div key={group}>
                <p className={`cms-sidebar__label${index > 0 ? ' cms-sidebar__label--section' : ''}`}>{group}</p>
                {items.map((item) => (
                  <button key={item.view} type="button" className={`cms-sidebar__item${current?.view === item.view ? ' is-active' : ''}`} aria-current={current?.view === item.view ? 'page' : undefined} onClick={() => selectView(item.view)}>
                    {item.icon}<span>{item.label}</span>
                  </button>
                ))}
              </div>
            )
          })}
        </nav>
        <div className="cms-sidebar__footer">
          <p>Authenticated as</p>
          <strong>{profile?.full_name ?? user?.email ?? 'CMS user'}</strong>
          <span>{profile ? `@${profile.username}` : user?.email}</span>
        </div>
      </aside>

      <div className="cms-shell__body">
        <header className="cms-header">
          <button type="button" className="cms-icon-button cms-header__menu" onClick={() => setSidebarOpen(true)} aria-label="Open navigation"><Menu size={22} /></button>
          <div className="cms-header__context"><PanelLeftClose size={18} /><span>{current?.label ?? 'CMS'}</span></div>
          <Button variant="outline" onClick={handleSignOut} disabled={signingOut} startIcon={<LogOut size={17} />}>
            {signingOut ? 'Signing out...' : 'Sign Out'}
          </Button>
        </header>
        <main className="cms-main">
          {current ? current.render() : <p className="cms-state">No menus are assigned to this account.</p>}
          {error ? <p className="cms-alert cms-alert--error" role="alert">{error}</p> : null}
        </main>
      </div>
    </div>
  )
}
