import { supabaseCms } from '../lib/supabaseCms'
import type { DocumentType, EmployeeDocument, EmployeeHistoryEntry, EmployeeInput, EmployeeListItem, EmployeeRecord, SensitiveField, SensitiveValues } from './types'

const listColumns = 'id,employee_no,full_name,nickname,division,position,employment_status,join_date,contract_end,exit_date,photo_path,work_email'
// Profile + Employment only; sensitive identity, payroll and BPJS columns are not read here.
const recordColumns = `${listColumns},birth_place,birth_date,gender,phone,personal_email,ktp_address,domicile_address,emergency_name,emergency_relation,emergency_phone,reports_to,exit_reason,marital_status,dependents,bank_name,bank_account_holder,updated_at`

function client() {
  if (!supabaseCms) throw new Error('CMS is not configured.')
  return supabaseCms
}

function friendly(error: { code?: string; message: string }) {
  if (error.code === '23505') return new Error('That employee number is already used by another employee.')
  if (error.code === '42501') return new Error('You do not have Employee access.')
  if (error.code === '23514') return new Error('One of the numbers has the wrong format. Check NIK (16 digits), NPWP (15-16 digits), account and BPJS numbers.')
  return new Error(error.message)
}

export async function listEmployees(): Promise<EmployeeListItem[]> {
  const { data, error } = await client().from('employees').select(listColumns).order('full_name')
  if (error) throw friendly(error)
  return (data ?? []) as EmployeeListItem[]
}

export async function getEmployee(id: string): Promise<EmployeeRecord> {
  const { data, error } = await client().from('employees').select(recordColumns).eq('id', id).single()
  if (error) throw friendly(error)
  return data as EmployeeRecord
}

type SensitivePatch = Partial<Record<SensitiveField, string | null>>

export async function createEmployee(input: EmployeeInput, sensitive: SensitivePatch = {}): Promise<string> {
  const { data, error } = await client().from('employees').insert({ ...input, ...sensitive }).select('id').single()
  if (error) throw friendly(error)
  return data.id as string
}

export async function updateEmployee(id: string, patch: Partial<EmployeeInput>, sensitive: SensitivePatch = {}): Promise<EmployeeRecord> {
  const { data, error } = await client().from('employees').update({ ...patch, ...sensitive }).eq('id', id).select(recordColumns).single()
  if (error) throw friendly(error)
  return data as EmployeeRecord
}

const BUCKET = 'employees'
const PHOTO_TYPES: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024

export function photoProblem(file: Blob): string | null {
  if (!PHOTO_TYPES[file.type]) return 'Use a JPG, PNG or WebP image.'
  if (file.size > MAX_PHOTO_BYTES) return 'The photo must be 5 MB or smaller.'
  return null
}

// Private bucket: photos are shown through signed URLs that expire after an hour.
export async function signedPhotoUrls(paths: string[]): Promise<Record<string, string>> {
  const unique = [...new Set(paths.filter(Boolean))]
  if (!unique.length) return {}
  const { data, error } = await client().storage.from(BUCKET).createSignedUrls(unique, 60 * 60)
  if (error) return {}
  const urls: Record<string, string> = {}
  for (const item of data ?? []) if (item.path && item.signedUrl) urls[item.path] = item.signedUrl
  return urls
}

export async function setEmployeePhoto(employeeId: string, photo: Blob, previousPath: string | null): Promise<string> {
  const problem = photoProblem(photo)
  if (problem) throw new Error(problem)
  const path = `${employeeId}/photo-${Date.now()}.${PHOTO_TYPES[photo.type]}`
  const { error: uploadError } = await client().storage.from(BUCKET).upload(path, photo, { contentType: photo.type, upsert: false })
  if (uploadError) throw new Error(uploadError.message)
  const { error } = await client().from('employees').update({ photo_path: path }).eq('id', employeeId)
  if (error) {
    await client().storage.from(BUCKET).remove([path])
    throw friendly(error)
  }
  if (previousPath) await client().storage.from(BUCKET).remove([previousPath])
  return path
}

export async function removeEmployeePhoto(employeeId: string, path: string) {
  const { error } = await client().from('employees').update({ photo_path: null }).eq('id', employeeId)
  if (error) throw friendly(error)
  await client().storage.from(BUCKET).remove([path])
}

export async function getMaskedSensitive(id: string): Promise<SensitiveValues> {
  const { data, error } = await client().rpc('cms_employee_masked', { p_employee_id: id })
  if (error) throw friendly(error)
  const row = (Array.isArray(data) ? data[0] : data) as Partial<SensitiveValues> | undefined
  return { nik: row?.nik ?? null, npwp: row?.npwp ?? null, bank_account_no: row?.bank_account_no ?? null, bpjs_kesehatan: row?.bpjs_kesehatan ?? null, bpjs_ketenagakerjaan: row?.bpjs_ketenagakerjaan ?? null }
}

// Returns the full number and records the reveal in the User Audit Log.
export async function revealSensitive(id: string, field: SensitiveField): Promise<string | null> {
  const { data, error } = await client().rpc('cms_employee_reveal', { p_employee_id: id, p_field: field })
  if (error) throw friendly(error)
  return (data as string | null) ?? null
}

const documentColumns = 'id,employee_id,doc_type,label,file_path,file_name,mime_type,size_bytes,valid_until,created_at'
const DOCUMENT_TYPES: Record<string, string> = { 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }
export const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024

export function documentProblem(file: File): string | null {
  if (!DOCUMENT_TYPES[file.type]) return 'Use a PDF, JPG, PNG or WebP file.'
  if (file.size > MAX_DOCUMENT_BYTES) return 'The file must be 10 MB or smaller.'
  return null
}

export async function listDocuments(employeeId: string): Promise<EmployeeDocument[]> {
  const { data, error } = await client().from('employee_documents').select(documentColumns).eq('employee_id', employeeId).order('created_at', { ascending: false })
  if (error) throw friendly(error)
  return (data ?? []) as EmployeeDocument[]
}

export async function uploadDocument(employeeId: string, file: File, details: { doc_type: DocumentType; label: string | null; valid_until: string | null }): Promise<EmployeeDocument> {
  const problem = documentProblem(file)
  if (problem) throw new Error(problem)
  const path = `${employeeId}/docs/${crypto.randomUUID()}.${DOCUMENT_TYPES[file.type]}`
  const { error: uploadError } = await client().storage.from(BUCKET).upload(path, file, { contentType: file.type, upsert: false })
  if (uploadError) throw new Error(uploadError.message)
  const { data, error } = await client().from('employee_documents')
    .insert({ employee_id: employeeId, ...details, file_path: path, file_name: file.name.slice(0, 200) || 'document', mime_type: file.type, size_bytes: file.size })
    .select(documentColumns).single()
  if (error) {
    await client().storage.from(BUCKET).remove([path])
    throw friendly(error)
  }
  return data as EmployeeDocument
}

export async function deleteDocument(document: EmployeeDocument) {
  const { error } = await client().from('employee_documents').delete().eq('id', document.id)
  if (error) throw friendly(error)
  await client().storage.from(BUCKET).remove([document.file_path])
}

// Short-lived link for viewing or downloading one document.
export async function documentUrl(document: EmployeeDocument, download = false): Promise<string> {
  const { data, error } = await client().storage.from(BUCKET).createSignedUrl(document.file_path, 5 * 60, download ? { download: document.file_name } : undefined)
  if (error || !data?.signedUrl) throw new Error('Unable to open this document.')
  return data.signedUrl
}

export async function getEmployeeHistory(id: string): Promise<EmployeeHistoryEntry[]> {
  const { data, error } = await client().rpc('cms_employee_history', { p_employee_id: id })
  if (error) throw friendly(error)
  return (data ?? []) as EmployeeHistoryEntry[]
}
