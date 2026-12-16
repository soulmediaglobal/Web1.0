import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Download, Eye, FileText, Trash2, Upload } from 'lucide-react'
import { Button } from '../../cms/components/Button'
import { deleteDocument, documentProblem, documentUrl, listDocuments, uploadDocument } from '../../employees/api'
import { daysUntil, formatDate } from '../../employees/dates'
import { documentTypeLabels, type DocumentType, type EmployeeDocument } from '../../employees/types'

function fileSize(bytes: number) {
  return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`
}

function Validity({ date }: { date: string | null }) {
  if (!date) return <span className="cms-employee-muted">—</span>
  const days = daysUntil(date)
  if (days < 0) return <span className="cms-chip cms-chip--alert">Expired {formatDate(date)}</span>
  if (days <= 30) return <span className="cms-chip cms-chip--alert">Expires in {days} day{days === 1 ? '' : 's'}</span>
  return <span>{formatDate(date)}</span>
}

// Documents tab: upload, view, download and delete an employee's files (private bucket).
export function EmployeeDocuments({ employeeId, onCount }: { employeeId: string; onCount: (count: number) => void }) {
  const fileInput = useRef<HTMLInputElement>(null)
  const [documents, setDocuments] = useState<EmployeeDocument[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [file, setFile] = useState<File | null>(null)
  const [docType, setDocType] = useState<DocumentType>('contract')
  const [label, setLabel] = useState('')
  const [validUntil, setValidUntil] = useState('')
  const [formError, setFormError] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    listDocuments(employeeId)
      .then((rows) => { if (active) { setDocuments(rows); onCount(rows.length) } })
      .catch((caught: Error) => { if (active) setError(caught.message) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [employeeId, onCount])

  function chooseFile(next: File | undefined) {
    setFormError(null)
    if (!next) { setFile(null); return }
    const problem = documentProblem(next)
    if (problem) { setFormError(problem); setFile(null); if (fileInput.current) fileInput.current.value = ''; return }
    setFile(next)
  }

  async function upload(event: FormEvent) {
    event.preventDefault()
    if (!file) { setFormError('Choose a file first.'); return }
    if (docType === 'other' && !label.trim()) { setFormError('Give "Other" documents a label, e.g. "Health certificate".'); return }
    setUploading(true); setFormError(null)
    try {
      const saved = await uploadDocument(employeeId, file, { doc_type: docType, label: label.trim() || null, valid_until: validUntil || null })
      const next = [saved, ...documents]
      setDocuments(next); onCount(next.length)
      setFile(null); setLabel(''); setValidUntil('')
      if (fileInput.current) fileInput.current.value = ''
    } catch (caught) {
      setFormError(caught instanceof Error ? caught.message : 'Unable to upload. Please try again.')
    } finally {
      setUploading(false)
    }
  }

  async function open(document: EmployeeDocument, download: boolean) {
    setBusyId(document.id); setError(null)
    // Open the tab during the click (pop-up blockers allow that), then point it at the signed link.
    const tab = window.open('', '_blank')
    if (tab) tab.opener = null
    try {
      const url = await documentUrl(document, download)
      if (tab) tab.location.href = url
      else window.location.assign(url)
    } catch (caught) {
      tab?.close()
      setError(caught instanceof Error ? caught.message : 'Unable to open this document.')
    } finally {
      setBusyId(null)
    }
  }

  async function remove(document: EmployeeDocument) {
    setBusyId(document.id); setError(null)
    try {
      await deleteDocument(document)
      const next = documents.filter((item) => item.id !== document.id)
      setDocuments(next); onCount(next.length)
      setConfirmDelete(null)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to delete this document.')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="cms-employee-sections">
      <form className="cms-employee-section" onSubmit={upload} noValidate>
        <h2>Upload a document</h2>
        <div className="cms-form-grid">
          <div className="cms-form-field">
            <label className="cms-label" htmlFor="document-type">Type</label>
            <select id="document-type" className="cms-select" value={docType} onChange={(event) => setDocType(event.target.value as DocumentType)} disabled={uploading}>
              {Object.entries(documentTypeLabels).map(([value, text]) => <option key={value} value={value}>{text}</option>)}
            </select>
          </div>
          <div className="cms-form-field">
            <label className="cms-label" htmlFor="document-label">Label{docType === 'other' ? ' *' : ''}</label>
            <input id="document-label" className="cms-input" value={label} maxLength={120} onChange={(event) => setLabel(event.target.value)} disabled={uploading} placeholder={docType === 'contract' ? 'e.g. PKWT 2026-2027' : 'Optional'} />
          </div>
          <div className="cms-form-field">
            <label className="cms-label" htmlFor="document-file">File *</label>
            <input id="document-file" ref={fileInput} className="cms-input" type="file" accept="application/pdf,image/jpeg,image/png,image/webp" onChange={(event) => chooseFile(event.target.files?.[0])} disabled={uploading} />
            <p className="cms-input-hint">PDF, JPG, PNG or WebP, up to 10 MB.</p>
          </div>
          <div className="cms-form-field">
            <label className="cms-label" htmlFor="document-valid">Valid until</label>
            <input id="document-valid" className="cms-input" type="date" value={validUntil} onChange={(event) => setValidUntil(event.target.value)} disabled={uploading} />
            <p className="cms-input-hint">Optional. Shown in red 30 days before it expires.</p>
          </div>
        </div>
        {formError ? <p className="cms-alert cms-alert--error" role="alert">{formError}</p> : null}
        <div className="cms-form-actions">
          <Button type="submit" startIcon={<Upload size={16} />} disabled={uploading || !file}>{uploading ? 'Uploading…' : 'Upload'}</Button>
        </div>
      </form>

      {error ? <p className="cms-alert cms-alert--error" role="alert">{error}</p> : null}
      {loading ? <p className="cms-state" role="status">Loading documents…</p> : null}
      {!loading && !documents.length && !error ? <p className="cms-state cms-state--empty">No documents yet. Upload the first one above.</p> : null}
      {documents.length ? (
        <div className="cms-table-wrap"><table className="cms-table cms-document-table">
          <thead><tr><th>Document</th><th>Type</th><th>Valid until</th><th>Uploaded</th><th aria-label="Actions" /></tr></thead>
          <tbody>
            {documents.map((document) => (
              <tr key={document.id} className="is-static">
                <td>
                  <span className="cms-employee-cell">
                    <span className="cms-document-icon" aria-hidden="true"><FileText size={16} /></span>
                    <span><strong>{document.label ?? document.file_name}</strong><small>{document.label ? `${document.file_name} · ` : ''}{fileSize(document.size_bytes)}</small></span>
                  </span>
                </td>
                <td>{documentTypeLabels[document.doc_type]}</td>
                <td><Validity date={document.valid_until} /></td>
                <td>{formatDate(document.created_at.slice(0, 10))}</td>
                <td>
                  {confirmDelete === document.id ? (
                    <span className="cms-document-actions">
                      <span>Delete permanently?</span>
                      <button type="button" className="cms-link-button" onClick={() => setConfirmDelete(null)} disabled={busyId === document.id}>Cancel</button>
                      <button type="button" className="cms-link-button cms-link-button--danger" onClick={() => remove(document)} disabled={busyId === document.id}>Delete</button>
                    </span>
                  ) : (
                    <span className="cms-document-actions">
                      <button type="button" className="cms-link-button" onClick={() => open(document, false)} disabled={busyId === document.id}><Eye size={14} /> View</button>
                      <button type="button" className="cms-link-button" onClick={() => open(document, true)} disabled={busyId === document.id}><Download size={14} /> Download</button>
                      <button type="button" className="cms-link-button" onClick={() => setConfirmDelete(document.id)} disabled={busyId === document.id}><Trash2 size={14} /> Delete</button>
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table></div>
      ) : null}
    </div>
  )
}
