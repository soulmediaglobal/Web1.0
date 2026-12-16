import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { Activity, ChevronDown, ChevronRight, Layers, LogOut, Menu, Settings, X } from 'lucide-react'
import { supabaseCms } from '../../lib/supabaseCms'
import { useAuth } from '../../auth/authContext'
import { cmsPermissionGroups, type CmsPermission, type CmsPermissionGroup } from '../../cms/permissions'
import '../../cms/tailadmin.css'
import '../../cms/smg-shell-theme.css'
import logo from '../../assets/Logo-mark.png'
import { CmsDashboard } from './CmsDashboard'
import { ContactInquiriesPage } from './ContactInquiriesPage'
import { EmployeePage } from './EmployeePage'
import { PeoplePage } from './PeoplePage'
import { WorkPage } from './WorkPage'
import { UserAdministrationPage } from './UserAdministrationPage'
import { UserAuditLogPage } from './UserAuditLogPage'

type NavItem = { view: CmsPermission; label: string; group: CmsPermissionGroup; render: (target?: string) => ReactNode }

// Each menu item is shown only to users holding the matching permission.
const navItems: NavItem[] = [
  { view: 'inquiries', label: 'Contact Inquiries', group: 'Operations', render: () => <ContactInquiriesPage /> },
  { view: 'employees', label: 'Employee', group: 'Operations', render: (target) => <EmployeePage key={target ?? 'list'} initialEmployeeId={target} /> },
  { view: 'people', label: 'People', group: 'Content', render: () => <PeoplePage /> },
  { view: 'work', label: 'Work', group: 'Content', render: () => <WorkPage /> },
  { view: 'user_admin', label: 'User Administration', group: 'Configuration', render: () => <UserAdministrationPage /> },
  { view: 'audit_log', label: 'User Audit Log', group: 'Configuration', render: () => <UserAuditLogPage /> },
]

const groupIcons: Record<CmsPermissionGroup, ReactNode> = {
  Operations: <Activity size={18} />,
  Content: <Layers size={18} />,
  Configuration: <Settings size={18} />,
}

// Which menus are expanded is remembered per browser.
const NAV_STORAGE_KEY = 'smg-cms-nav-open'
type OpenGroups = Partial<Record<CmsPermissionGroup, boolean>>

function readOpenGroups(): OpenGroups {
  try {
    const parsed = JSON.parse(localStorage.getItem(NAV_STORAGE_KEY) ?? '{}')
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

function writeOpenGroups(value: OpenGroups) {
  try { localStorage.setItem(NAV_STORAGE_KEY, JSON.stringify(value)) } catch { /* storage unavailable: keep in memory only */ }
}

export function CmsShell() {
  const { user, profile, hasPermission } = useAuth()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [signingOut, setSigningOut] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const allowedItems = useMemo(() => navItems.filter((item) => hasPermission(item.view)), [hasPermission])
  // The dashboard is the landing page; the logo always leads back to it.
  const [selectedView, setSelectedView] = useState<CmsPermission | 'dashboard'>('dashboard')
  const [target, setTarget] = useState<string | undefined>(undefined)
  const onDashboard = selectedView === 'dashboard' || !allowedItems.some((item) => item.view === selectedView)
  const current = onDashboard ? undefined : allowedItems.find((item) => item.view === selectedView)
  const [openGroups, setOpenGroups] = useState<OpenGroups>(() => readOpenGroups())
  const [newInquiries, setNewInquiries] = useState<number | null>(null)
  const canSeeInquiries = hasPermission('inquiries')

  // Badge with the number of new contact inquiries, refreshed whenever the page changes.
  useEffect(() => {
    if (!canSeeInquiries || !supabaseCms) return
    let active = true
    void supabaseCms.from('contact_inquiries').select('id', { count: 'exact', head: true }).eq('status', 'new')
      .then(({ count, error: countError }) => { if (active && !countError) setNewInquiries(count ?? 0) })
    return () => { active = false }
  }, [canSeeInquiries, current?.view])

  const isGroupOpen = (group: CmsPermissionGroup) => openGroups[group] ?? true
  const setGroupOpen = (group: CmsPermissionGroup, open: boolean) => {
    setOpenGroups((existing) => {
      const next = { ...existing, [group]: open }
      writeOpenGroups(next)
      return next
    })
  }

  const selectView = (item: NavItem, nextTarget?: string) => {
    setSelectedView(item.view)
    setTarget(nextTarget)
    setGroupOpen(item.group, true)
    setSidebarOpen(false)
  }

  const goToDashboard = () => {
    setSelectedView('dashboard')
    setTarget(undefined)
    setSidebarOpen(false)
  }

  // Links from the dashboard: open a menu, optionally straight to one record.
  const navigate = useCallback((view: CmsPermission, nextTarget?: string) => {
    const item = navItems.find((entry) => entry.view === view)
    if (!item || !hasPermission(view)) return
    setSelectedView(view)
    setTarget(nextTarget)
    setOpenGroups((existing) => {
      const next = { ...existing, [item.group]: true }
      writeOpenGroups(next)
      return next
    })
  }, [hasPermission])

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

  const displayName = profile?.full_name ?? user?.email ?? 'CMS user'

  return (
    <div className="cms-tailadmin cms-shell">
      <button type="button" className={`cms-sidebar-backdrop${sidebarOpen ? ' is-visible' : ''}`} onClick={() => setSidebarOpen(false)} aria-label="Close navigation" />
      <aside className={`cms-sidebar${sidebarOpen ? ' is-open' : ''}`}>
        <div className={`cms-sidebar__brand${onDashboard ? ' is-active' : ''}`}>
          <button type="button" className="cms-sidebar__home" onClick={goToDashboard} aria-current={onDashboard ? 'page' : undefined} title="Dashboard">
            <img src={logo} alt="Soul Media Global — Dashboard" className="cms-sidebar__logo-img" />
          </button>
          <button type="button" className="cms-icon-button cms-sidebar__close" onClick={() => setSidebarOpen(false)} aria-label="Close navigation"><X size={20} /></button>
        </div>
        <nav className="cms-sidebar__nav" aria-label="CMS navigation">
          {cmsPermissionGroups.map((group) => {
            const items = allowedItems.filter((item) => item.group === group)
            if (!items.length) return null
            const open = isGroupOpen(group)
            const holdsCurrent = items.some((item) => item.view === current?.view)
            const panelId = `cms-nav-${group.toLowerCase()}`
            return (
              <div key={group} className={`cms-nav-group${open ? '' : ' is-collapsed'}`}>
                <button type="button" className="cms-nav-group__toggle" aria-expanded={open} aria-controls={panelId} onClick={() => setGroupOpen(group, !open)}>
                  <span className="cms-nav-group__icon">{groupIcons[group]}</span>
                  <span className="cms-nav-group__label">{group}</span>
                  {!open && holdsCurrent ? <span className="cms-nav-group__dot" title="The page you are on is in this menu" /> : null}
                  <span className="cms-nav-group__count" aria-label={`${items.length} items`}>{items.length}</span>
                  <span className="cms-nav-group__chevron" aria-hidden="true"><ChevronDown size={16} /></span>
                </button>
                <div id={panelId} className="cms-nav-group__items" hidden={!open}>
                  {items.map((item) => {
                    const active = current?.view === item.view
                    return (
                      <button key={item.view} type="button" className={`cms-sidebar__item${active ? ' is-active' : ''}`} aria-current={active ? 'page' : undefined} onClick={() => selectView(item)}>
                        <span>{item.label}</span>
                        {item.view === 'inquiries' && newInquiries ? <span className="cms-nav-badge" aria-label={`${newInquiries} new`}>{newInquiries}</span> : null}
                      </button>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </nav>
        <div className="cms-sidebar__footer">
          <span className="cms-user-avatar" aria-hidden="true">{displayName.trim().charAt(0).toUpperCase()}</span>
          <span className="cms-user-meta"><strong>{displayName}</strong><span>{profile ? `@${profile.username}` : user?.email}</span></span>
          <button type="button" className="cms-icon-button" onClick={handleSignOut} disabled={signingOut} aria-label={signingOut ? 'Signing out' : 'Sign out'} title="Sign out"><LogOut size={16} /></button>
        </div>
      </aside>

      <div className="cms-shell__body">
        <div className="cms-mobile-bar">
          <button type="button" className="cms-icon-button" onClick={() => setSidebarOpen(true)} aria-label="Open navigation"><Menu size={20} /></button>
          <button type="button" className="cms-sidebar__home" onClick={goToDashboard} title="Dashboard"><img src={logo} alt="Soul Media Global — Dashboard" /></button>
        </div>
        <main className="cms-main">
          {current ? (
            <nav className="cms-breadcrumb" aria-label="Breadcrumb">
              <button type="button" className="cms-breadcrumb__home" onClick={goToDashboard}>Dashboard</button>
              <ChevronRight size={14} aria-hidden="true" />
              <span>{current.group}</span>
              <ChevronRight size={14} aria-hidden="true" />
              <span aria-current="page">{current.label}</span>
            </nav>
          ) : null}
          {current ? current.render(target) : allowedItems.length ? <CmsDashboard onNavigate={navigate} /> : <p className="cms-state">No menus are assigned to this account.</p>}
          {error ? <p className="cms-alert cms-alert--error" role="alert">{error}</p> : null}
        </main>
      </div>
    </div>
  )
}
