import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { ArrowLeft, CalendarPlus, Eye, EyeOff, LogOut, Pencil } from 'lucide-react'
import { Button } from '../../cms/components/Button'
import { EmployeeDocuments } from './EmployeeDocuments'
import { EmployeeHistory } from './EmployeeHistory'
import { EmployeeLifecycle, type LifecycleAction } from './EmployeeLifecycle'
import { EmployeePhoto } from './EmployeePhoto'
import { createEmployee, getEmployee, getMaskedSensitive, listDocuments, revealSensitive, updateEmployee } from '../../employees/api'
import { daysUntil, formatDate, hasLeft } from '../../employees/dates'
import {
  emptyEmployee, employmentStatusLabels, genderLabels, maritalLabels, ptkpStatus, sensitiveFields,
  type EmployeeInput, type EmployeeListItem, type EmployeeRecord, type SensitiveField, type SensitiveValues,
} from '../../employees/types'

type Key = keyof EmployeeInput
type FieldType = 'text' | 'email' | 'tel' | 'date' | 'textarea' | 'gender' | 'status' | 'manager' | 'division' | 'marital' | 'count' | 'sensitive' | 'ptkp'
type Field = { key: Key | SensitiveField | 'ptkp'; label: string; type?: FieldType; required?: boolean; wide?: boolean; hint?: string }
type Section = { title: string; fields: Field[] }
type Tab = 'profile' | 'employment' | 'payroll' | 'documents' | 'history'

const sections: Record<Exclude<Tab, 'documents' | 'history'>, Section[]> = {
  profile: [
    { title: 'Personal', fields: [
      { key: 'full_name', label: 'Full name', required: true },
      { key: 'nickname', label: 'Nickname' },
      { key: 'birth_place', label: 'Place of birth' },
      { key: 'birth_date', label: 'Date of birth', type: 'date' },
      { key: 'gender', label: 'Gender', type: 'gender' },
    ] },
    { title: 'Identity', fields: [
      { key: 'nik', label: 'NIK (KTP)', type: 'sensitive', hint: '16 digits.' },
      { key: 'npwp', label: 'NPWP', type: 'sensitive', hint: '15 or 16 digits.' },
    ] },
    { title: 'Contact & address', fields: [
      { key: 'phone', label: 'Mobile number', type: 'tel' },
      { key: 'personal_email', label: 'Personal email', type: 'email' },
      { key: 'ktp_address', label: 'KTP address', type: 'textarea', wide: true },
      { key: 'domicile_address', label: 'Domicile address', type: 'textarea', wide: true },
    ] },
    { title: 'Family & tax', fields: [
      { key: 'marital_status', label: 'Marital status', type: 'marital' },
      { key: 'dependents', label: 'Dependents', type: 'count', hint: 'Children or family members supported (PTKP counts up to 3).' },
      { key: 'ptkp', label: 'PTKP status', type: 'ptkp' },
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
  payroll: [
    { title: 'Bank account', fields: [
      { key: 'bank_name', label: 'Bank', hint: 'e.g. BCA, Mandiri, BRI' },
      { key: 'bank_account_holder', label: 'Account holder' },
      { key: 'bank_account_no', label: 'Account number', type: 'sensitive' },
    ] },
    { title: 'BPJS', fields: [
      { key: 'bpjs_kesehatan', label: 'BPJS Kesehatan', type: 'sensitive' },
      { key: 'bpjs_ketenagakerjaan', label: 'BPJS Ketenagakerjaan', type: 'sensitive' },
    ] },
  ],
}

const tabLabels: Record<Tab, string> = { profile: 'Profile', employment: 'Employment', payroll: 'Payroll & BPJS', documents: 'Documents', history: 'History' }
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const digitRules: Record<SensitiveField, { test: (digits: string) => boolean; message: string }> = {
  nik: { test: (d) => d.length === 16, message: 'NIK must be 16 digits.' },
  npwp: { test: (d) => d.length === 15 || d.length === 16, message: 'NPWP must be 15 or 16 digits.' },
  bank_account_no: { test: (d) => d.length >= 5 && d.length <= 30, message: 'Account number must be 5-30 digits.' },
  bpjs_kesehatan: { test: (d) => d.length >= 8 && d.length <= 20, message: 'BPJS number must be 8-20 digits.' },
  bpjs_ketenagakerjaan: { test: (d) => d.length >= 8 && d.length <= 20, message: 'BPJS number must be 8-20 digits.' },
}
const isSensitive = (key: Field['key']): key is SensitiveField => (sensitiveFields as readonly string[]).includes(key)
const isPlain = (key: Field['key']): key is Key => key !== 'ptkp' && !isSensitive(key)

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join('') || '?'
}

// Groups digits (or masked dots) for reading; NPWP with 15 digits uses its official layout.
function formatNumber(field: SensitiveField, value: string) {
  if (field === 'npwp' && value.length === 15) return `${value.slice(0, 2)}.${value.slice(2, 5)}.${value.slice(5, 8)}.${value.slice(8, 9)}-${value.slice(9, 12)}.${value.slice(12)}`
  return value.replace(/(.{4})(?=.)/g, '$1 ')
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
  const errors: Partial<Record<Field['key'], string>> = {}
  if ('full_name' in form && !form.full_name) errors.full_name = 'Full name is required.'
  for (const key of ['personal_email', 'work_email'] as const) {
    const value = form[key]
    if (value && !emailPattern.test(value)) errors[key] = 'Enter a valid email address.'
  }
  if (form.join_date && form.contract_end && form.contract_end < form.join_date) errors.contract_end = 'Contract end cannot be before the join date.'
  if (form.join_date && form.exit_date && form.exit_date < form.join_date) errors.exit_date = 'Last working day cannot be before the join date.'
  return errors
}

const noSensitive: SensitiveValues = { nik: null, npwp: null, bank_account_no: null, bpjs_kesehatan: null, bpjs_ketenagakerjaan: null }

type Props = {
  employeeId: string | null
  employees: EmployeeListItem[]
  onBack: () => void
  onSaved: (id: string) => void
}

export function EmployeeDetail({ employeeId, employees, onBack, onSaved }: Props) {
  const isNew = employeeId === null
  const [record, setRecord] = useState<EmployeeRecord | null>(null)
  const [masked, setMasked] = useState<SensitiveValues>(noSensitive)
  const [revealed, setRevealed] = useState<Partial<SensitiveValues>>({})
  const [revealing, setRevealing] = useState<SensitiveField | null>(null)
  const [revealError, setRevealError] = useState<string | null>(null)
  const [loading, setLoading] = useState(!isNew)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [tab, setTab] = useState<Tab>('profile')
  const [editing, setEditing] = useState(isNew)
  const [form, setForm] = useState<EmployeeInput>(emptyEmployee)
  const [secret, setSecret] = useState<Partial<Record<SensitiveField, string>>>({})
  const [clearing, setClearing] = useState<Partial<Record<SensitiveField, boolean>>>({})
  const [errors, setErrors] = useState<Partial<Record<Field['key'], string>>>({})
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [documentCount, setDocumentCount] = useState<number | null>(null)
  const countDocuments = useCallback((count: number) => setDocumentCount(count), [])
  const [lifecycle, setLifecycle] = useState<LifecycleAction | null>(null)
  const [historyVersion, setHistoryVersion] = useState(0)

  useEffect(() => {
    if (!employeeId) return
    let active = true
    Promise.all([getEmployee(employeeId), getMaskedSensitive(employeeId)])
      .then(([next, nextMasked]) => { if (active) { setRecord(next); setForm(toInput(next)); setMasked(nextMasked) } })
      .catch((error: Error) => { if (active) setLoadError(error.message) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [employeeId])

  // Document count for the tab label, before the Documents tab is opened.
  useEffect(() => {
    if (!employeeId) return
    let active = true
    listDocuments(employeeId).then((rows) => { if (active) setDocumentCount(rows.length) }).catch(() => undefined)
    return () => { active = false }
  }, [employeeId])

  const managers = useMemo(() => employees.filter((employee) => employee.id !== employeeId && !hasLeft(employee.exit_date)), [employees, employeeId])
  const divisions = useMemo(() => [...new Set(employees.map((employee) => employee.division).filter(Boolean))] as string[], [employees])
  const managerName = (id: string | null) => employees.find((employee) => employee.id === id)?.full_name ?? '—'
  const visibleSections = isNew ? [...sections.profile, ...sections.employment, ...sections.payroll] : tab === 'documents' || tab === 'history' ? [] : sections[tab]
  const visibleFields = visibleSections.flatMap((section) => section.fields)
  const editKeys = visibleFields.map((field) => field.key).filter(isPlain)
  const editSensitive = visibleFields.map((field) => field.key).filter(isSensitive)

  function setField<K extends Key>(key: K, value: EmployeeInput[K]) {
    setForm((current) => ({ ...current, [key]: value }))
    setErrors((current) => ({ ...current, [key]: undefined }))
  }

  function changeTab(next: Tab) {
    setTab(next); setNotice(null); setRevealed({}); setRevealError(null)
  }

  function startEdit() {
    if (record) setForm(toInput(record))
    setSecret({}); setClearing({}); setRevealed({})
    setErrors({}); setSaveError(null); setNotice(null); setEditing(true)
  }

  function cancelEdit() {
    if (isNew) { onBack(); return }
    if (record) setForm(toInput(record))
    setSecret({}); setClearing({})
    setErrors({}); setSaveError(null); setEditing(false)
  }

  async function toggleReveal(field: SensitiveField) {
    if (!record) return
    if (revealed[field] !== undefined) { setRevealed((current) => ({ ...current, [field]: undefined })); return }
    setRevealing(field); setRevealError(null)
    try {
      const value = await revealSensitive(record.id, field)
      setRevealed((current) => ({ ...current, [field]: value }))
      setHistoryVersion((current) => current + 1)
    } catch (error) {
      setRevealError(error instanceof Error ? error.message : 'Unable to show this number.')
    } finally {
      setRevealing(null)
    }
  }

  async function save(event: FormEvent) {
    event.preventDefault()
    const patch = clean(form, editKeys)
    const nextErrors: Partial<Record<Field['key'], string>> = validate({ ...clean(form, Object.keys(emptyEmployee) as Key[]), ...patch })
    // Sensitive numbers: empty input keeps the saved value; "Clear" removes it.
    const sensitivePatch: Partial<Record<SensitiveField, string | null>> = {}
    for (const field of editSensitive) {
      if (clearing[field]) { sensitivePatch[field] = null; continue }
      const digits = (secret[field] ?? '').replace(/\D/g, '')
      if (!digits) continue
      if (!digitRules[field].test(digits)) nextErrors[field] = digitRules[field].message
      else sensitivePatch[field] = digits
    }
    if (Object.values(nextErrors).some(Boolean)) { setErrors(nextErrors); return }
    setSaving(true); setSaveError(null)
    try {
      if (isNew) {
        const id = await createEmployee({ ...emptyEmployee, ...patch } as EmployeeInput, sensitivePatch)
        onSaved(id)
        return
      }
      const updated = await updateEmployee(employeeId, patch, sensitivePatch)
      setRecord(updated); setForm(toInput(updated))
      if (Object.keys(sensitivePatch).length) setMasked(await getMaskedSensitive(employeeId))
      setSecret({}); setClearing({}); setEditing(false)
      setNotice(`${tabLabels[tab]} saved.`)
      setHistoryVersion((value) => value + 1)
      onSaved(employeeId)
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'Unable to save. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  function readValue(field: Field) {
    if (!record) return '—'
    if (field.type === 'ptkp') return ptkpStatus(record.marital_status, record.dependents) ?? '—'
    if (isSensitive(field.key)) {
      const shown = revealed[field.key] !== undefined ? revealed[field.key] : masked[field.key]
      return shown ? formatNumber(field.key, shown) : '—'
    }
    const value = record[field.key as Key]
    if (value === null || value === '') return '—'
    switch (field.type) {
      case 'date': return formatDate(value as string)
      case 'gender': return genderLabels[value as keyof typeof genderLabels]
      case 'status': return employmentStatusLabels[value as keyof typeof employmentStatusLabels]
      case 'marital': return maritalLabels[value as keyof typeof maritalLabels]
      case 'manager': return managerName(value as string)
      default: return String(value)
    }
  }

  function sensitiveInput(field: SensitiveField, label: string) {
    const saved = masked[field]
    const invalid = Boolean(errors[field])
    if (clearing[field]) {
      return <div className="cms-sensitive-clear"><span>Will be removed when you save.</span><button type="button" className="cms-link-button" onClick={() => setClearing((current) => ({ ...current, [field]: false }))}>Undo</button></div>
    }
    return (
      <>
        <input id={`employee-${field}`} className={`cms-input${invalid ? ' cms-input--error' : ''}`} inputMode="numeric" autoComplete="off" disabled={saving} aria-invalid={invalid || undefined}
          placeholder={saved ? formatNumber(field, saved) : `Enter ${label}`} value={secret[field] ?? ''}
          onChange={(event) => { setSecret((current) => ({ ...current, [field]: event.target.value })); setErrors((current) => ({ ...current, [field]: undefined })) }} />
        {saved ? <button type="button" className="cms-link-button" onClick={() => { setClearing((current) => ({ ...current, [field]: true })); setSecret((current) => ({ ...current, [field]: '' })) }}>Clear saved number</button> : null}
      </>
    )
  }

  function input(field: Field) {
    if (isSensitive(field.key)) return sensitiveInput(field.key, field.label)
    if (!isPlain(field.key)) return null
    const key = field.key
    const id = `employee-${key}`
    const value = (form[key] ?? '') as string
    const invalid = Boolean(errors[key])
    const common = { id, disabled: saving, 'aria-invalid': invalid || undefined }
    switch (field.type) {
      case 'textarea':
        return <textarea {...common} className={`cms-textarea${invalid ? ' cms-input--error' : ''}`} rows={2} value={value} onChange={(event) => setField(key, event.target.value as never)} />
      case 'gender':
        return <select {...common} className="cms-select" value={value} onChange={(event) => setField('gender', (event.target.value || null) as EmployeeInput['gender'])}><option value="">—</option>{Object.entries(genderLabels).map(([k, label]) => <option key={k} value={k}>{label}</option>)}</select>
      case 'marital':
        return <select {...common} className="cms-select" value={value} onChange={(event) => setField('marital_status', (event.target.value || null) as EmployeeInput['marital_status'])}><option value="">—</option>{Object.entries(maritalLabels).map(([k, label]) => <option key={k} value={k}>{label}</option>)}</select>
      case 'count':
        return <input {...common} className="cms-input" type="number" min={0} max={20} value={form.dependents} onChange={(event) => setField('dependents', Math.min(20, Math.max(0, Math.trunc(Number(event.target.value) || 0))))} />
      case 'status':
        return <select {...common} className="cms-select" value={value} onChange={(event) => setField('employment_status', event.target.value as EmployeeInput['employment_status'])}>{Object.entries(employmentStatusLabels).map(([k, label]) => <option key={k} value={k}>{label}</option>)}</select>
      case 'manager':
        return <select {...common} className="cms-select" value={value} onChange={(event) => setField('reports_to', event.target.value || null)}><option value="">— No one —</option>{managers.map((employee) => <option key={employee.id} value={employee.id}>{employee.full_name}{employee.position ? ` · ${employee.position}` : ''}</option>)}</select>
      default:
        return <input {...common} className={`cms-input${invalid ? ' cms-input--error' : ''}`} type={field.type === 'division' ? 'text' : field.type ?? 'text'} list={field.type === 'division' ? 'employee-divisions' : undefined} value={value} onChange={(event) => setField(key, event.target.value as never)} />
    }
  }

  function hintFor(field: Field) {
    if (field.key === 'dependents') return `${field.hint} PTKP: ${ptkpStatus(form.marital_status, form.dependents) ?? '—'}`
    if (isSensitive(field.key) && !isNew && masked[field.key]) return `${field.hint ? `${field.hint} ` : ''}Leave empty to keep the saved number.`
    return field.hint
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
          {record && !left && !editing && !lifecycle ? (
            <div className="cms-employee-quick">
              {record.employment_status !== 'permanent' ? <Button variant="outline" onClick={() => { setLifecycle('renew'); setNotice(null) }} startIcon={<CalendarPlus size={16} />}>Renew contract</Button> : null}
              <Button variant="outline" onClick={() => { setLifecycle('leave'); setNotice(null) }} startIcon={<LogOut size={16} />}>Record leaving</Button>
            </div>
          ) : null}
        </div>
      </div>

      {!isNew ? (
        <div className="cms-employee-tabbar">
          <div className="cms-tabs" role="tablist" aria-label="Employee details">
            {(Object.keys(tabLabels) as Tab[]).map((key) => (
              <button key={key} type="button" role="tab" aria-selected={tab === key} className={tab === key ? 'is-active' : ''} disabled={(editing || lifecycle !== null) && tab !== key} title={editing && tab !== key ? 'Save or cancel your changes first.' : undefined} onClick={() => changeTab(key)}>{tabLabels[key]}{key === 'documents' && documentCount ? ` (${documentCount})` : ''}</button>
            ))}
          </div>
          {!editing && !lifecycle && tab !== 'documents' && tab !== 'history' ? <Button variant="outline" onClick={startEdit} startIcon={<Pencil size={16} />}>Edit {tabLabels[tab].toLowerCase()}</Button> : null}
        </div>
      ) : null}

      {record && lifecycle ? (
        <EmployeeLifecycle action={lifecycle} record={record} onCancel={() => setLifecycle(null)}
          onDone={(updated, message, uploaded) => {
            setRecord(updated); setForm(toInput(updated)); setLifecycle(null); setNotice(message)
            if (uploaded) setDocumentCount((count) => (count ?? 0) + 1)
            setHistoryVersion((value) => value + 1)
            onSaved(updated.id)
          }} />
      ) : null}

      {notice && !editing ? <p className="cms-alert cms-alert--success" role="status">{notice}</p> : null}
      {revealError && !editing ? <p className="cms-alert cms-alert--error" role="alert">{revealError}</p> : null}

      {!isNew && tab === 'history' && record ? <EmployeeHistory employeeId={record.id} version={historyVersion} /> : !isNew && tab === 'documents' && record ? <EmployeeDocuments key={documentCount === null ? 'docs' : `docs-${historyVersion}`} employeeId={record.id} onCount={(count) => { countDocuments(count) }} /> : editing ? (
        <form onSubmit={save} noValidate>
          <datalist id="employee-divisions">{divisions.map((name) => <option key={name} value={name} />)}</datalist>
          {visibleSections.map((section) => (
            <fieldset key={section.title} className="cms-employee-section" disabled={saving}>
              <legend>{section.title}</legend>
              <div className="cms-form-grid">
                {section.fields.filter((field) => field.type !== 'ptkp').map((field) => (
                  <div key={field.key} className={`cms-form-field${field.wide ? ' cms-form-field--wide' : ''}`}>
                    <label className="cms-label" htmlFor={`employee-${field.key}`}>{field.label}{field.required ? ' *' : ''}</label>
                    {input(field)}
                    {field.key === 'domicile_address' ? <button type="button" className="cms-link-button" onClick={() => setField('domicile_address', form.ktp_address)}>Same as KTP address</button> : null}
                    {errors[field.key] ? <p className="cms-input-hint cms-input-hint--error">{errors[field.key]}</p> : hintFor(field) ? <p className="cms-input-hint">{hintFor(field)}</p> : null}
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
                {section.fields.map((field) => {
                  const key = field.key
                  return (
                    <div key={key} className={field.wide ? 'is-wide' : undefined}>
                      <dt>{field.label}</dt>
                      <dd className={isSensitive(key) ? 'cms-sensitive' : undefined}>
                        <span>{readValue(field)}</span>
                        {isSensitive(key) && masked[key] ? (
                          <button type="button" className="cms-link-button" onClick={() => toggleReveal(key)} disabled={revealing === key}
                            title={revealed[key] !== undefined ? undefined : 'Showing the full number is recorded in the User Audit Log.'}>
                            {revealed[key] !== undefined ? <><EyeOff size={14} /> Hide</> : <><Eye size={14} /> {revealing === key ? 'Loading…' : 'Show'}</>}
                          </button>
                        ) : null}
                      </dd>
                    </div>
                  )
                })}
              </dl>
            </section>
          ))}
          {tab === 'profile' || tab === 'payroll' ? <p className="cms-input-hint">Numbers are masked. "Show" reveals one number and is recorded in the User Audit Log.</p> : null}
        </div>
      )}
    </section>
  )
}
