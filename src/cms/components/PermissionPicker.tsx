import { cmsPermissionGroups, cmsPermissionMeta, cmsPermissions, type CmsPermission, type CmsPermissionGroup } from '../permissions'

type PermissionPickerProps = {
  value: CmsPermission[]
  onChange: (next: CmsPermission[]) => void
  disabled?: boolean
  locked?: CmsPermission[]
  lockedHint?: string
  error?: string
}

type TriState = { checked: boolean; mixed: boolean }

function triState(selected: number, total: number): TriState {
  return { checked: total > 0 && selected === total, mixed: selected > 0 && selected < total }
}

// A checkbox that can show the "some selected" (indeterminate) state.
function TriCheckbox({ state, onChange, disabled, label }: { state: TriState; onChange: () => void; disabled: boolean; label: string }) {
  return (
    <input
      type="checkbox"
      ref={(element) => { if (element) element.indeterminate = state.mixed }}
      checked={state.checked}
      aria-checked={state.mixed ? 'mixed' : state.checked}
      aria-label={label}
      onChange={onChange}
      disabled={disabled}
    />
  )
}

export function PermissionPicker({ value, onChange, disabled = false, locked = [], lockedHint, error }: PermissionPickerProps) {
  const emit = (next: CmsPermission[]) => onChange(cmsPermissions.filter((item) => next.includes(item) || locked.includes(item)))
  const toggle = (permission: CmsPermission) => emit(value.includes(permission) ? value.filter((item) => item !== permission) : [...value, permission])
  const setMany = (permissions: readonly CmsPermission[], on: boolean) => emit(on ? [...new Set([...value, ...permissions])] : value.filter((item) => !permissions.includes(item)))
  const inGroup = (group: CmsPermissionGroup) => cmsPermissions.filter((permission) => cmsPermissionMeta[permission].group === group)
  const all = triState(value.length, cmsPermissions.length)

  return (
    <fieldset className="cms-permission-picker" disabled={disabled} aria-labelledby="cms-permission-picker-label">
      <div className="cms-permission-picker__head">
        <span id="cms-permission-picker-label" className="cms-label">Menu access *</span>
        <label className="cms-permission-all">
          <TriCheckbox state={all} onChange={() => setMany(cmsPermissions, !all.checked)} disabled={disabled} label="Select all menus" />
          <span>Select all</span>
          <small>{value.length} of {cmsPermissions.length}</small>
        </label>
      </div>
      <div className="cms-permission-list">
        {cmsPermissionGroups.map((group) => {
          const permissions = inGroup(group)
          const state = triState(permissions.filter((permission) => value.includes(permission)).length, permissions.length)
          return (
            <div key={group} className="cms-permission-group" role="group" aria-label={group}>
              <label className="cms-permission-row cms-permission-row--group">
                <TriCheckbox state={state} onChange={() => setMany(permissions, !state.checked)} disabled={disabled} label={`Select all ${group}`} />
                <strong>{group}</strong>
                <small>{permissions.filter((permission) => value.includes(permission)).length}/{permissions.length}</small>
              </label>
              {permissions.map((permission) => {
                const isLocked = locked.includes(permission)
                return (
                  <label key={permission} className={`cms-permission-row${isLocked ? ' is-locked' : ''}`}>
                    <input type="checkbox" checked={value.includes(permission)} onChange={() => toggle(permission)} disabled={disabled || isLocked} />
                    <strong>{cmsPermissionMeta[permission].label}</strong>
                    <small>{isLocked && lockedHint ? lockedHint : cmsPermissionMeta[permission].description}</small>
                  </label>
                )
              })}
            </div>
          )
        })}
      </div>
      {error ? <p className="cms-input-hint cms-input-hint--error">{error}</p> : null}
    </fieldset>
  )
}
