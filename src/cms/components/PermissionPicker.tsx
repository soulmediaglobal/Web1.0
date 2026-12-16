import { cmsPermissionGroups, cmsPermissionMeta, cmsPermissions, type CmsPermission } from '../permissions'

type PermissionPickerProps = {
  value: CmsPermission[]
  onChange: (next: CmsPermission[]) => void
  disabled?: boolean
  locked?: CmsPermission[]
  lockedHint?: string
  error?: string
}

export function PermissionPicker({ value, onChange, disabled = false, locked = [], lockedHint, error }: PermissionPickerProps) {
  const toggle = (permission: CmsPermission) => {
    const next = value.includes(permission) ? value.filter((item) => item !== permission) : [...value, permission]
    onChange(cmsPermissions.filter((item) => next.includes(item)))
  }

  return (
    <fieldset className="cms-permission-picker" disabled={disabled}>
      <legend className="cms-label">Menu access *</legend>
      {cmsPermissionGroups.map((group) => (
        <div key={group} className="cms-permission-group">
          <p className="cms-permission-group__title">{group}</p>
          {cmsPermissions.filter((permission) => cmsPermissionMeta[permission].group === group).map((permission) => {
            const isLocked = locked.includes(permission)
            return (
              <label key={permission} className={`cms-check-field${isLocked ? ' is-locked' : ''}`}>
                <input type="checkbox" checked={value.includes(permission)} onChange={() => toggle(permission)} disabled={disabled || isLocked} />
                <span>
                  <strong>{cmsPermissionMeta[permission].label}</strong>
                  <small>{isLocked && lockedHint ? lockedHint : cmsPermissionMeta[permission].description}</small>
                </span>
              </label>
            )
          })}
        </div>
      ))}
      {error ? <p className="cms-input-hint cms-input-hint--error">{error}</p> : null}
    </fieldset>
  )
}
