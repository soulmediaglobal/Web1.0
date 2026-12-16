import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { ArrowLeft, Pencil } from 'lucide-react'
import { Button } from '../../cms/components/Button'
import { EmployeePhoto } from './EmployeePhoto'
import { createEmployee, getEmployee, updateEmployee } from '../../employees/api'
import { daysUntil, formatDate, hasLeft } from '../../employees/dates'
import { emptyEmployee, employmentStatusLabels, genderLabels, type EmployeeInput, type EmployeeListItem, type EmployeeRecord } from '../../employees/types'

type Key = keyof EmployeeInput
type FieldType = 'text' | 'email' | 'tel' | 'date' | 'textarea' | 'gender' | 'status' | 'manager' | 'division'
type Field = { key: Key; label: string; type?: FieldType; required?: boolean; wide?: boolean; hint?: string }
type Section = { title: string; fields: Field[] }
type Tab = 'profile' | 'employment'

const sections: Record<Tab, Section[]> = {
  profile: [
    { title: 'Personal', fields: [
      { key: 'full_name', label: 'Full name', required: true },
      { key: 'nickname', label: 'Nickname' },
      { key: 'birth_place', label: 'Place of birth' },
      { key: 'birth_date', label: 'Date of birth', type: 'date' },
      { key: 'gender', label: 'Gender', type: 'gender' },
    ] },
    { title: 'Contact & address', fields: [
      { key: 'phone', label: 'Mobile number', type: 'tel' },
      { key: 'personal_email', label: 'Personal email', type: 'email' },
      { key: 'ktp_address', label: 'KTP address', type: 'textarea', wide: true },
      { key: 'domicile_address', label: 'Domicile address', type: 'textarea', wide: true },
    ] },
    { title: 'Emergency contact', fields: [
      { key: 'emergency_name', label: 'Name' },
      { key: 'emergency_relation', label: 'Relationship', hint: 'e.g. Father, Spouse, Sibling' },
      { key: 'emergency_phone', label: 'Mobile number', type: 'tel' },
    ] },
  ],
  employment: [
    { title: 'Position', fields: [
      { key: 'employee_no', label: 'Employee no.', hint: 'Must be unique, e.g. SMG-001' },
      { key: 'division', label: 'Division', type: 'division' },
      { key: 'position', label: 'Position' },
      { key: 'reports_to', label: 'Reports to', type: 'manager' },
      { key: 'work_email', label: 'Work email', type: 'email' },
    ] },
    { title: 'Contract', fields: [
      { key: 'employment_status', label: 'Employment status', type: 'status', required: true },
      { key: 'join_date', label: 'Join date', type: 'date' },
      { key: 'contract_end', label: 'Contract ends', type: 'date', hint: 'Leave empty for permanent employees.' },
    ] },
    { title: 'Leaving', fields: [
      { key: 'exit_date', label: 'Last working day', type: 'date', hint: 'Fill in only when the employee leaves.' },
      { key: 'exit_reason', label: 'Reason for leaving', type: 'textarea', wide: true },
    ] },
  ],
}

const tabLabels: Record<Tab, string> = { profile: 'Profile', employment: 'Employment' }
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join('') || '?'
}

function toInput(record: EmployeeRecord): EmployeeInput {
  const { id: _id, updated_at: _updated, photo_path: _photo, ...rest } = record
  void _id; void _updated; void _photo
  return rest
}

// Trim text; empty becomes null so the database stores "not filled in".
function clean(form: EmployeeInput, keys: Key[]): Partial<EmployeeInput> {
  const out: Record<string, unknown> = {}
  for (const key of keys) {
    const value = form[key]
    out[key] = typeof value === 'string' ? (value.trim() || null) : value
  }
  if (out.full_name === null) out.full_name = ''
  return out as Partial<EmployeeInput>
}

function validate(form: Partial<EmployeeInput>) {
  const errors: Partial<Record<Key, string>> = {}
  if ('full_name' in form && !form.full_name) errors.full_name = 'Full name is required.'
  for (const key of ['personal_email', 'work_email'] as const) {
    const value = form[key]
    if (value && !emailPattern.test(value)) errors[key] = 'Enter a valid email address.'
  }
  if (form.join_date && form.contract_end && form.contract_end < form.join_date) errors.contract_end = 'Contract end cannot be before the join date.'
  if (form.join_date && form.exit_date && form.exit_date < form.join_date) errors.exit_date = 'Last working day cannot be before the join date.'
  return errors
}

type Props = {
  employeeId: string | null
  employees: EmployeeListItem[]
  onBack: () => void
  onSaved: (id: string) => void
}

export function EmployeeDetail({ employeeId, employees, onBack, onSaved }: Props) {
  const isNew = employeeId === null
  const [record, setRecord] = useState<EmployeeRecord | null>(null)
  const [loading, setLoading] = useState(!isNew)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [tab, setTab] = useState<Tab>('profile')
  const [editing, setEditing] = useState(isNew)
  const [form, setForm] = useState<EmployeeInput>(emptyEmployee)
  const [errors, setErrors] = useState<Partial<Record<Key, string>>>({})
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  useEffect(() => {
    if (!employeeId) return
    let active = true
    getEmployee(employeeId)
      .then((next) => { if (active) { setRecord(next); setForm(toInput(next)) } })
      .catch((error: Error) => { if (active) setLoadError(error.message) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [employeeId])

  const managers = useMemo(() => employees.filter((employee) => employee.id !== employeeId && !hasLeft(employee.exit_date)), [employees, employeeId])
  const divisions = useMemo(() => [...new Set(employees.map((employee) => employee.division).filter(Boolean))] as string[], [employees])
  const managerName = (id: string | null) => employees.find((employee) => employee.id === id)?.full_name ?? '—'
  const visibleSections = isNew ? [...sections.profile, ...sections.employment] : sections[tab]
  const editKeys = visibleSections.flatMap((section) => section.fields.map((field) => field.key))

  function setField<K extends Key>(key: K, value: EmployeeInput[K]) {
    setForm((current) => ({ ...current, [key]: value }))
    setErrors((current) => ({ ...current, [key]: undefined }))
  }

  function startEdit() {
    if (record) setForm(toInput(record))
    setErrors({}); setSaveError(null); setNotice(null); setEditing(true)
  }

  function cancelEdit() {
    if (isNew) { onBack(); return }
    if (record) setForm(toInput(record))
    setErrors({}); setSaveError(null); setEditing(false)
  }

  async function save(event: FormEvent) {
    event.preventDefault()
    const patch = clean(form, editKeys)
    const nextErrors = validate({ ...clean(form, Object.keys(emptyEmployee) as Key[]), ...patch })
    if (Object.values(nextErrors).some(Boolean)) { setErrors(nextErrors); return }
    setSaving(true); setSaveError(null)
    try {
      if (isNew) {
        const id = await createEmployee({ ...emptyEmployee, ...patch } as EmployeeInput)
        onSaved(id)
        return
      }
      const updated = await updateEmployee(employeeId, patch)
      setRecord(updated); setForm(toInput(updated)); setEditing(false)
      setNotice(`${tabLabels[tab]} saved.`)
      onSaved(employeeId)
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'Unable to save. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  function readValue(field: Field) {
    if (!record) return '—'
    const value = record[field.key]
    if (value === null || value === '') return '—'
    switch (field.type) {
      case 'date': return formatDate(value as string)
      case 'gender': return genderLabels[value as keyof typeof genderLabels]
      case 'status': return employmentStatusLabels[value as keyof typeof employmentStatusLabels]
      case 'manager': return managerName(value as string)
      default: return String(value)
    }
  }

  function input(field: Field) {
    const id = `employee-${field.key}`
    const value = (form[field.key] ?? '') as string
    const invalid = Boolean(errors[field.key])
    const common = { id, disabled: saving, 'aria-invalid': invalid || undefined }
    switch (field.type) {
      case 'textarea':
        return <textarea {...common} className={`cms-textarea${invalid ? ' cms-input--error' : ''}`} rows={2} value={value} onChange={(event) => setField(field.key, event.target.value as never)} />
      case 'gender':
        return <select {...common} className="cms-select" value={value} onChange={(event) => setField('gender', (event.target.value || null) as EmployeeInput['gender'])}><option value="">—</option>{Object.entries(genderLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select>
      case 'status':
        return <select {...common} className="cms-select" value={value} onChange={(event) => setField('employment_status', event.target.value as EmployeeInput['employment_status'])}>{Object.entries(employmentStatusLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select>
      case 'manager':
        return <select {...common} className="cms-select" value={value} onChange={(event) => setField('reports_to', event.target.value || null)}><option value="">— No one —</option>{managers.map((employee) => <option key={employee.id} value={employee.id}>{employee.full_name}{employee.position ? ` · ${employee.position}` : ''}</option>)}</select>
      default:
        return <input {...common} className={`cms-input${invalid ? ' cms-input--error' : ''}`} type={field.type === 'division' ? 'text' : field.type ?? 'text'} list={field.type === 'division' ? 'employee-divisions' : undefined} value={value} onChange={(event) => setField(field.key, event.target.value as never)} />
    }
  }

  if (loading) return <section><p className="cms-state" role="status">Loading employee…</p></section>
  if (loadError) return <section><Button variant="outline" onClick={onBack} startIcon={<ArrowLeft size={17} />}>Back to employees</Button><p className="cms-alert cms-alert--error" role="alert">{loadError}</p></section>

  const left = record ? hasLeft(record.exit_date) : false
  const contractDays = record?.contract_end && !left ? daysUntil(record.contract_end) : null

  return (
    <section className="cms-employee-detail">
      <Button variant="outline" onClick={onBack} startIcon={<ArrowLeft size={17} />} disabled={saving}>Back to employees</Button>

      <div className="cms-employee-profile">
        {record ? (
          <EmployeePhoto employeeId={record.id} name={record.full_name} photoPath={record.photo_path} onChange={(path) => { setRecord({ ...record, photo_path: path }); onSaved(record.id) }} />
        ) : <span className="cms-employee-avatar cms-employee-avatar--large" aria-hidden="true">{initials(form.full_name)}</span>}
        <div>
          <h1>{isNew ? 'New employee' : record?.full_name}</h1>
          <p>{isNew ? 'Fill in what you have now; everything except the full name can be completed later. Add the photo after creating the employee.' : [record?.position, record?.division, record?.employee_no].filter(Boolean).join(' · ') || 'No position yet'}</p>
          {record ? (
            <div className="cms-chip-row">
              <span className={`cms-chip cms-chip--employment-${record.employment_status}`}>{employmentStatusLabels[record.employment_status]}</span>
              {left ? <span className="cms-chip">Left {formatDate(record.exit_date)}</span> : null}
              {contractDays !== null && contractDays <= 30 ? <span className="cms-chip cms-chip--alert">{contractDays < 0 ? 'Contract ended' : contractDays === 0 ? 'Contract ends today' : `Contract ends in ${contractDays} day${contractDays === 1 ? '' : 's'}`}</span> : null}
            </div>
          ) : null}
        </div>
      </div>

      {!isNew ? (
        <div className="cms-employee-tabbar">
          <div className="cms-tabs" role="tablist" aria-label="Employee details">
            {(Object.keys(tabLabels) as Tab[]).map((key) => (
              <button key={key} type="button" role="tab" aria-selected={tab === key} className={tab === key ? 'is-active' : ''} disabled={editing && tab !== key} title={editing && tab !== key ? 'Save or cancel your changes first.' : undefined} onClick={() => { setTab(key); setNotice(null) }}>{tabLabels[key]}</button>
            ))}
          </div>
          {!editing ? <Button variant="outline" onClick={startEdit} startIcon={<Pencil size={16} />}>Edit {tabLabels[tab].toLowerCase()}</Button> : null}
        </div>
      ) : null}

      {notice && !editing ? <p className="cms-alert cms-alert--success" role="status">{notice}</p> : null}

      {editing ? (
        <form onSubmit={save} noValidate>
          <datalist id="employee-divisions">{divisions.map((name) => <option key={name} value={name} />)}</datalist>
          {visibleSections.map((section) => (
            <fieldset key={section.title} className="cms-employee-section" disabled={saving}>
              <legend>{section.title}</legend>
              <div className="cms-form-grid">
                {section.fields.map((field) => (
                  <div key={field.key} className={`cms-form-field${field.wide ? ' cms-form-field--wide' : ''}`}>
                    <label className="cms-label" htmlFor={`employee-${field.key}`}>{field.label}{field.required ? ' *' : ''}</label>
                    {input(field)}
                    {field.key === 'domicile_address' ? <button type="button" className="cms-link-button" onClick={() => setField('domicile_address', form.ktp_address)}>Same as KTP address</button> : null}
                    {errors[field.key] ? <p className="cms-input-hint cms-input-hint--error">{errors[field.key]}</p> : field.hint ? <p className="cms-input-hint">{field.hint}</p> : null}
                  </div>
                ))}
              </div>
            </fieldset>
          ))}
          {saveError ? <p className="cms-alert cms-alert--error" role="alert">{saveError}</p> : null}
          <div className="cms-form-actions">
            <Button variant="outline" onClick={cancelEdit} disabled={saving}>Cancel</Button>
            <Button type="submit" disabled={saving}>{saving ? 'Saving…' : isNew ? 'Create employee' : `Save ${tabLabels[tab].toLowerCase()}`}</Button>
          </div>
        </form>
      ) : (
        <div className="cms-employee-sections">
          {visibleSections.map((section) => (
            <section key={section.title} className="cms-employee-section">
              <h2>{section.title}</h2>
              <dl className="cms-employee-kv">
                {section.fields.map((field) => <div key={field.key} className={field.wide ? 'is-wide' : undefined}><dt>{field.label}</dt><dd>{readValue(field)}</dd></div>)}
              </dl>
            </section>
          ))}
        </div>
      )}
    </section>
  )
}
