import { useState, type FormEvent } from 'react'
import { Button } from '../../cms/components/Button'
import { documentProblem, updateEmployee, uploadDocument } from '../../employees/api'
import { formatDate } from '../../employees/dates'
import { employmentStatusLabels, type EmployeeRecord, type EmploymentStatus } from '../../employees/types'

export type LifecycleAction = 'renew' | 'leave'

type Props = {
  action: LifecycleAction
  record: EmployeeRecord
  onCancel: () => void
  onDone: (updated: EmployeeRecord, message: string, uploadedDocument: boolean) => void
}

function todayIso() {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

// Renew a contract (new end date, optional status change and contract file) or record that an employee leaves.
export function EmployeeLifecycle({ action, record, onCancel, onDone }: Props) {
  const [status, setStatus] = useState<EmploymentStatus>(record.employment_status === 'probation' ? 'contract' : record.employment_status)
  const [endDate, setEndDate] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [exitDate, setExitDate] = useState(todayIso())
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const permanent = status === 'permanent'

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    if (action === 'renew') {
      if (!permanent && !endDate) { setError('Choose the new contract end date.'); return }
      if (!permanent && endDate <= todayIso()) { setError('The new contract end date must be after today.'); return }
      if (!permanent && record.contract_end && endDate <= record.contract_end) { setError(`The new end date must be after the current one (${formatDate(record.contract_end)}).`); return }
      if (file) { const problem = documentProblem(file); if (problem) { setError(problem); return } }
    } else {
      if (!exitDate) { setError('Choose the last working day.'); return }
      if (record.join_date && exitDate < record.join_date) { setError('The last working day cannot be before the join date.'); return }
    }
    setSaving(true)
    try {
      if (action === 'renew') {
        const updated = await updateEmployee(record.id, { employment_status: status, contract_end: permanent ? null : endDate })
        if (file) await uploadDocument(record.id, file, { doc_type: 'contract', label: permanent ? 'Permanent employment' : `Contract until ${formatDate(endDate)}`, valid_until: permanent ? null : endDate })
        onDone(updated, permanent ? `${record.full_name} is now a permanent employee.` : `Contract renewed until ${formatDate(endDate)}.`, Boolean(file))
      } else {
        const updated = await updateEmployee(record.id, { exit_date: exitDate, exit_reason: reason.trim() || null })
        onDone(updated, `Leaving recorded: last working day ${formatDate(exitDate)}.`, false)
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to save. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form className="cms-employee-section cms-lifecycle" onSubmit={submit} noValidate>
      <h2>{action === 'renew' ? 'Renew contract' : 'Record leaving'}</h2>
      <p className="cms-input-hint">
        {action === 'renew'
          ? `Current: ${employmentStatusLabels[record.employment_status]}${record.contract_end ? `, ends ${formatDate(record.contract_end)}` : ''}.`
          : 'The employee stays in the records and moves to the "Left" filter after this date. You can change it later in Employment.'}
      </p>
      <fieldset className="cms-form-grid" disabled={saving}>
        {action === 'renew' ? (
          <>
            <div className="cms-form-field">
              <label className="cms-label" htmlFor="renew-status">New status</label>
              <select id="renew-status" className="cms-select" value={status} onChange={(event) => setStatus(event.target.value as EmploymentStatus)}>
                {Object.entries(employmentStatusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </div>
            <div className="cms-form-field">
              <label className="cms-label" htmlFor="renew-end">New contract end{permanent ? '' : ' *'}</label>
              <input id="renew-end" className="cms-input" type="date" value={permanent ? '' : endDate} disabled={permanent} onChange={(event) => setEndDate(event.target.value)} />
              <p className="cms-input-hint">{permanent ? 'Permanent employees have no end date.' : 'Must be after the current end date.'}</p>
            </div>
            <div className="cms-form-field cms-form-field--wide">
              <label className="cms-label" htmlFor="renew-file">Signed contract</label>
              <input id="renew-file" className="cms-input" type="file" accept="application/pdf,image/jpeg,image/png,image/webp" onChange={(event) => setFile(event.target.files?.[0] ?? null)} />
              <p className="cms-input-hint">Optional. Saved under Documents as an employment contract.</p>
            </div>
          </>
        ) : (
          <>
            <div className="cms-form-field">
              <label className="cms-label" htmlFor="leave-date">Last working day *</label>
              <input id="leave-date" className="cms-input" type="date" value={exitDate} onChange={(event) => setExitDate(event.target.value)} />
            </div>
            <div className="cms-form-field cms-form-field--wide">
              <label className="cms-label" htmlFor="leave-reason">Reason</label>
              <textarea id="leave-reason" className="cms-textarea" rows={2} value={reason} onChange={(event) => setReason(event.target.value)} placeholder="e.g. Resigned, contract not renewed" />
            </div>
          </>
        )}
      </fieldset>
      {error ? <p className="cms-alert cms-alert--error" role="alert">{error}</p> : null}
      <div className="cms-form-actions">
        <Button variant="outline" onClick={onCancel} disabled={saving}>Cancel</Button>
        <Button type="submit" disabled={saving}>{saving ? 'Saving…' : action === 'renew' ? 'Renew contract' : 'Record leaving'}</Button>
      </div>
    </form>
  )
}
