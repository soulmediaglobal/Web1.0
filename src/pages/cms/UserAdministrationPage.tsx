import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { ListToolbar, NoMatchRow } from '../../cms/components/ListToolbar'
import { matches } from '../../cms/listFilter'
import { useScrollToTop } from '../../cms/useScrollToTop'
import { ArrowLeft, LogOut, Plus, UserCog } from 'lucide-react'
import { useAuth } from '../../auth/authContext'
import { Button } from '../../cms/components/Button'
import { InputField } from '../../cms/components/InputField'
import { PermissionPicker } from '../../cms/components/PermissionPicker'
import { SessionHistory } from '../../cms/components/SessionHistory'
import { cmsPermissionMeta, cmsPermissions, type CmsPermission } from '../../cms/permissions'
import { clearLocalSession, createCmsUser, lastActivityAt, listCmsUsers, listLastLogins, listRecentLogins, signOutUserEverywhere, updateCmsUser } from '../../users/api'
import { formatDateTime } from '../../users/format'
import type { CmsUser, CmsUserInput, LastLogin, LoginRecord } from '../../users/types'

const usernamePattern = /^[a-z0-9._-]{3,32}$/
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const MIN_PASSWORD_LENGTH = 8

type Errors = Partial<Record<'username' | 'full_name' | 'email' | 'password' | 'permissions', string>>

function validateProfile(values: { username: string; full_name: string; permissions: CmsPermission[] }): Errors {
  const errors: Errors = {}
  if (!usernamePattern.test(values.username)) errors.username = 'Use 3–32 lowercase letters, numbers, dot, dash or underscore.'
  if (!values.full_name.trim()) errors.full_name = 'Full name is required.'
  if (!values.permissions.length) errors.permissions = 'Give access to at least one menu.'
  return errors
}

function AccessChips({ permissions }: { permissions: CmsPermission[] }) {
  if (permissions.length === cmsPermissions.length) return <div className="cms-chip-row"><span className="cms-chip cms-chip--full">Full access</span></div>
  return <div className="cms-chip-row">{cmsPermissions.filter((permission) => permissions.includes(permission)).map((permission) => <span key={permission} className="cms-chip">{cmsPermissionMeta[permission].label}</span>)}</div>
}

function CreateUserForm({ onCancel, onCreated }: { onCancel: () => void; onCreated: (user: CmsUser) => void }) {
  const [form, setForm] = useState<CmsUserInput>({ username: '', full_name: '', email: '', password: '', permissions: [] })
  const [errors, setErrors] = useState<Errors>({})
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const setField = <K extends keyof CmsUserInput>(field: K, value: CmsUserInput[K]) => { setForm((current) => ({ ...current, [field]: value })); setErrors((current) => ({ ...current, [field]: undefined })) }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const input = { ...form, username: form.username.trim().toLowerCase(), full_name: form.full_name.trim(), email: form.email.trim().toLowerCase() }
    const nextErrors = validateProfile(input)
    if (!emailPattern.test(input.email)) nextErrors.email = 'Enter a valid email address.'
    if (input.password.length < MIN_PASSWORD_LENGTH) nextErrors.password = `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`
    if (Object.keys(nextErrors).length) { setErrors(nextErrors); return }
    setSaving(true); setSaveError(null)
    try { onCreated(await createCmsUser(input)) }
    catch (error) { setSaveError(error instanceof Error ? error.message : 'Unable to create this user.') }
    finally { setSaving(false) }
  }

  return <section>
    <Button variant="outline" onClick={onCancel} startIcon={<ArrowLeft size={17} />}>Back to users</Button>
    <form className="cms-editor-card" onSubmit={handleSubmit} noValidate>
      <div className="cms-page-heading"><p className="cms-eyebrow">Configuration · User Administration</p><h1>Add user</h1><p>The user can sign in with this email or username and the password you set here.</p></div>
      <div className="cms-form-grid">
        <label className="cms-form-field"><span className="cms-label">Username *</span><InputField value={form.username} onChange={(e) => setField('username', e.target.value.toLowerCase())} error={Boolean(errors.username)} hint={errors.username ?? 'Lowercase, used to sign in.'} disabled={saving} autoComplete="off" /></label>
        <label className="cms-form-field"><span className="cms-label">Full name *</span><InputField value={form.full_name} onChange={(e) => setField('full_name', e.target.value)} error={Boolean(errors.full_name)} hint={errors.full_name} disabled={saving} autoComplete="off" /></label>
        <label className="cms-form-field"><span className="cms-label">Email *</span><InputField type="email" value={form.email} onChange={(e) => setField('email', e.target.value)} error={Boolean(errors.email)} hint={errors.email} disabled={saving} autoComplete="off" /></label>
        <label className="cms-form-field"><span className="cms-label">Password *</span><InputField type="password" value={form.password} onChange={(e) => setField('password', e.target.value)} error={Boolean(errors.password)} hint={errors.password ?? `At least ${MIN_PASSWORD_LENGTH} characters.`} disabled={saving} autoComplete="new-password" /></label>
        <div className="cms-form-field cms-form-field--wide"><PermissionPicker value={form.permissions} onChange={(next) => setField('permissions', next)} disabled={saving} error={errors.permissions} /></div>
      </div>
      {saveError ? <p className="cms-alert cms-alert--error" role="alert">{saveError}</p> : null}
      <div className="cms-form-actions"><Button variant="outline" onClick={onCancel} disabled={saving}>Cancel</Button><Button type="submit" disabled={saving}>{saving ? 'Creating…' : 'Create user'}</Button></div>
    </form>
  </section>
}

function UserDetail({ user, isSelf, lastLogin, onBack, onSaved }: { user: CmsUser; isSelf: boolean; lastLogin?: LastLogin; onBack: () => void; onSaved: (user: CmsUser) => void }) {
  const { refreshProfile } = useAuth()
  const [form, setForm] = useState({ username: user.username, full_name: user.full_name, permissions: user.permissions, is_active: user.is_active })
  const [errors, setErrors] = useState<Errors>({})
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [sessions, setSessions] = useState<LoginRecord[] | null>(null)
  const [lastActivity, setLastActivity] = useState<string | null | undefined>(undefined)
  const [sessionsError, setSessionsError] = useState<string | null>(null)
  const [confirmSignOut, setConfirmSignOut] = useState(false)
  const [signingOut, setSigningOut] = useState(false)
  const [signOutResult, setSignOutResult] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    Promise.all([listRecentLogins(user.user_id), lastActivityAt(user.user_id)])
      .then(([rows, activity]) => { if (active) { setSessions(rows); setLastActivity(activity) } })
      .catch(() => { if (active) setSessionsError('Unable to load sign-in history.') })
    return () => { active = false }
  }, [user.user_id])

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const next = { ...form, username: form.username.trim().toLowerCase(), full_name: form.full_name.trim() }
    const nextErrors = validateProfile(next)
    if (Object.keys(nextErrors).length) { setErrors(nextErrors); return }
    const changes: Record<string, unknown> = {}
    if (next.username !== user.username) changes.username = next.username
    if (next.full_name !== user.full_name) changes.full_name = next.full_name
    if (next.permissions.join() !== user.permissions.join()) changes.permissions = next.permissions
    if (next.is_active !== user.is_active) changes.is_active = next.is_active
    if (!Object.keys(changes).length) { setSaveError('No changes to save.'); return }
    setSaving(true); setSaveError(null)
    try {
      const saved = await updateCmsUser(user.user_id, changes)
      if (isSelf) await refreshProfile()
      onSaved(saved)
    } catch (error) { setSaveError(error instanceof Error ? error.message : 'Unable to save this user.') }
    finally { setSaving(false) }
  }

  async function handleSignOutEverywhere() {
    setSigningOut(true); setSessionsError(null); setSignOutResult(null)
    try {
      const ended = await signOutUserEverywhere(user.user_id)
      if (isSelf) { await clearLocalSession(); return }
      setSignOutResult(ended ? `${user.full_name} was signed out of ${ended} session${ended === 1 ? '' : 's'} on every device and must sign in again.` : `${user.full_name} had no open sessions.`)
    } catch (error) {
      setSessionsError(error instanceof Error ? error.message : 'Unable to sign this user out. Please try again.')
    } finally {
      setSigningOut(false); setConfirmSignOut(false)
    }
  }

  return <section>
    <Button variant="outline" onClick={onBack} startIcon={<ArrowLeft size={17} />}>Back to users</Button>
    <form className="cms-editor-card" onSubmit={handleSubmit} noValidate>
      <div className="cms-detail-card__heading">
        <div><p className="cms-eyebrow">Configuration · User Administration</p><h1>{user.full_name}</h1><p>@{user.username} · {user.email}{isSelf ? ' · You' : ''}</p></div>
        <span className={`cms-status cms-status--${user.is_active ? 'published' : 'archived'}`}>{user.is_active ? 'Active' : 'Inactive'}</span>
      </div>
      <div className="cms-form-grid">
        <label className="cms-form-field"><span className="cms-label">Username *</span><InputField value={form.username} onChange={(e) => { setForm((c) => ({ ...c, username: e.target.value.toLowerCase() })); setErrors((c) => ({ ...c, username: undefined })) }} error={Boolean(errors.username)} hint={errors.username} disabled={saving} autoComplete="off" /></label>
        <label className="cms-form-field"><span className="cms-label">Full name *</span><InputField value={form.full_name} onChange={(e) => { setForm((c) => ({ ...c, full_name: e.target.value })); setErrors((c) => ({ ...c, full_name: undefined })) }} error={Boolean(errors.full_name)} hint={errors.full_name} disabled={saving} autoComplete="off" /></label>
        <label className="cms-form-field"><span className="cms-label">Email</span><InputField value={user.email} disabled hint="Email is the sign-in identity and cannot be changed here." /></label>
        <label className="cms-form-field"><span className="cms-label">Status *</span><select className="cms-select" value={form.is_active ? 'active' : 'inactive'} onChange={(e) => setForm((c) => ({ ...c, is_active: e.target.value === 'active' }))} disabled={saving || isSelf}><option value="active">Active</option><option value="inactive">Inactive</option></select><p className="cms-input-hint">{isSelf ? 'You cannot deactivate your own account.' : 'Inactive users are signed out and cannot sign in.'}</p></label>
        <div className="cms-form-field cms-form-field--wide"><PermissionPicker value={form.permissions} onChange={(next) => { setForm((c) => ({ ...c, permissions: next })); setErrors((c) => ({ ...c, permissions: undefined })) }} disabled={saving} locked={isSelf ? ['user_admin'] : []} lockedHint="You cannot remove your own User Administration access." error={errors.permissions} /></div>
      </div>
      {saveError ? <p className="cms-alert cms-alert--error" role="alert">{saveError}</p> : null}
      <div className="cms-form-actions"><Button variant="outline" onClick={onBack} disabled={saving}>Cancel</Button><Button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save changes'}</Button></div>
    </form>

    <section className="cms-editor-card">
      <div className="cms-repeat-section__heading">
        <div><h2>Sessions</h2><p>Sign-in records for this account. A record shows a past sign-in, not whether the user is online now.</p></div>
      </div>
      <dl className="cms-stat-grid cms-stat-grid--compact">
        <div className="cms-stat-card"><dt>Total sign-ins</dt><dd>{lastLogin?.login_count ?? 0}</dd></div>
        <div className="cms-stat-card"><dt>Last sign-in</dt><dd className="is-text">{formatDateTime(lastLogin?.last_login_at)}</dd></div>
        <div className="cms-stat-card"><dt>Last content activity</dt><dd className="is-text">{lastActivity === undefined ? '…' : lastActivity ? formatDateTime(lastActivity) : 'No activity recorded'}</dd></div>
      </dl>
      {sessionsError ? <p className="cms-alert cms-alert--error" role="alert">{sessionsError}</p> : null}
      {sessions ? <SessionHistory rows={sessions} /> : !sessionsError ? <p className="cms-state" role="status">Loading sign-ins…</p> : null}
      {signOutResult ? <p className="cms-alert cms-alert--success" role="status">{signOutResult}</p> : null}
      <div className="cms-form-actions cms-form-actions--split">
        <p className="cms-input-hint">{isSelf ? 'Signs your account out of every browser and device, including this one.' : `Signs ${user.full_name} out of every browser and device right away. Their account stays active, so they can sign in again; set them to Inactive to block access.`}</p>
        {confirmSignOut
          ? <div className="cms-inline-confirm"><Button variant="outline" onClick={() => setConfirmSignOut(false)} disabled={signingOut}>Cancel</Button><Button onClick={handleSignOutEverywhere} disabled={signingOut} startIcon={<LogOut size={16} />}>{signingOut ? 'Signing out…' : isSelf ? 'Yes, sign me out everywhere' : 'Yes, sign out everywhere'}</Button></div>
          : <Button variant="outline" onClick={() => { setSignOutResult(null); setConfirmSignOut(true) }} startIcon={<LogOut size={16} />}>Sign out from all devices</Button>}
      </div>
    </section>
  </section>
}

export function UserAdministrationPage() {
  const { user: currentUser } = useAuth()
  const [users, setUsers] = useState<CmsUser[]>([])
  const [lastLogins, setLastLogins] = useState<Record<string, LastLogin>>({})
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [accessFilter, setAccessFilter] = useState('')
  const visibleUsers = users.filter((user) => (!statusFilter || String(user.is_active) === statusFilter)
    && (!accessFilter || user.permissions.includes(accessFilter as CmsPermission))
    && matches(query, user.full_name, user.username, user.email))
  const [mode, setMode] = useState<{ kind: 'list' } | { kind: 'create' } | { kind: 'detail'; user: CmsUser }>({ kind: 'list' })
  useScrollToTop(mode.kind === 'detail' ? mode.user.user_id : mode.kind)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true); setError(null)
    try { const [nextUsers, nextLogins] = await Promise.all([listCmsUsers(), listLastLogins()]); setUsers(nextUsers); setLastLogins(nextLogins) }
    catch { setError('Unable to load CMS users.') }
    finally { setLoading(false) }
  }, [])
  useEffect(() => {
    let active = true
    Promise.all([listCmsUsers(), listLastLogins()])
      .then(([nextUsers, nextLogins]) => { if (active) { setUsers(nextUsers); setLastLogins(nextLogins) } })
      .catch(() => { if (active) setError('Unable to load CMS users.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  const upsert = (saved: CmsUser) => setUsers((current) => [...current.filter(({ user_id }) => user_id !== saved.user_id), saved].sort((a, b) => a.full_name.localeCompare(b.full_name)))

  if (mode.kind === 'create') return <CreateUserForm onCancel={() => setMode({ kind: 'list' })} onCreated={(saved) => { upsert(saved); setMode({ kind: 'list' }); setSuccess(`${saved.full_name} (@${saved.username}) can now sign in.`) }} />
  if (mode.kind === 'detail') return <UserDetail key={mode.user.user_id} user={mode.user} isSelf={mode.user.user_id === currentUser?.id} lastLogin={lastLogins[mode.user.user_id]} onBack={() => setMode({ kind: 'list' })} onSaved={(saved) => { upsert(saved); setMode({ kind: 'list' }); setSuccess(`${saved.full_name} was saved successfully.`) }} />

  return <section>
    <div className="cms-page-heading cms-page-heading--actions"><div><h1>User Administration</h1><p>Add CMS users and decide which menus each of them can open. Access is enforced by the database, not only by hiding menus.</p></div><Button onClick={() => { setSuccess(null); setMode({ kind: 'create' }) }} startIcon={<Plus size={17} />}>Add user</Button></div>
    {success ? <p className="cms-alert cms-alert--success cms-page-alert" role="status">{success}</p> : null}
    {error ? <div className="cms-state-group"><p className="cms-alert cms-alert--error" role="alert">{error}</p><Button variant="outline" onClick={() => void load()}>Try again</Button></div> : null}
    {loading ? <p className="cms-state" role="status">Loading users…</p> : null}
    {!loading && !error && users.length === 0 ? <section className="cms-empty-card"><div className="cms-empty-card__icon"><UserCog size={28} /></div><div><h2>No users yet</h2><p>Add the first CMS user.</p></div></section> : null}
    {!loading && users.length > 0 ? <ListToolbar query={query} onQuery={setQuery} placeholder="Search name, username, email…" shown={visibleUsers.length} total={users.length}
      filters={[{ label: 'Status', value: statusFilter, onChange: setStatusFilter, options: [{ value: '', label: 'All status' }, { value: 'true', label: 'Active' }, { value: 'false', label: 'Inactive' }] },
        { label: 'Access', value: accessFilter, onChange: setAccessFilter, options: [{ value: '', label: 'Any access' }, ...cmsPermissions.map((permission) => ({ value: permission, label: cmsPermissionMeta[permission].label }))] }]} /> : null}
    {!loading && users.length > 0 ? <div className="cms-table-wrap"><table className="cms-table cms-users-table"><thead><tr><th>User</th><th>Email</th><th>Access</th><th>Last sign-in</th><th>Status</th></tr></thead><tbody>{visibleUsers.length ? null : <NoMatchRow colSpan={5} />}{visibleUsers.map((user) => <tr key={user.user_id} onClick={() => { setSuccess(null); setMode({ kind: 'detail', user }) }} tabIndex={0} onKeyDown={(event) => { if (event.key === 'Enter') setMode({ kind: 'detail', user }) }}><td><strong>{user.full_name}{user.user_id === currentUser?.id ? ' (you)' : ''}</strong><span>@{user.username}</span></td><td>{user.email}</td><td><AccessChips permissions={user.permissions} /></td><td>{formatDateTime(lastLogins[user.user_id]?.last_login_at)}</td><td><span className={`cms-status cms-status--${user.is_active ? 'published' : 'archived'}`}>{user.is_active ? 'Active' : 'Inactive'}</span></td></tr>)}</tbody></table></div> : null}
  </section>
}
