import { supabaseCms } from '../lib/supabaseCms'
import type { EmployeeInput, EmployeeListItem, EmployeeRecord } from './types'

const listColumns = 'id,employee_no,full_name,nickname,division,position,employment_status,join_date,contract_end,exit_date,photo_path'
// Profile + Employment only; sensitive identity, payroll and BPJS columns are not read here.
const recordColumns = `${listColumns},birth_place,birth_date,gender,phone,personal_email,work_email,ktp_address,domicile_address,emergency_name,emergency_relation,emergency_phone,reports_to,exit_reason,updated_at`

function client() {
  if (!supabaseCms) throw new Error('CMS is not configured.')
  return supabaseCms
}

function friendly(error: { code?: string; message: string }) {
  if (error.code === '23505') return new Error('That employee number is already used by another employee.')
  if (error.code === '42501') return new Error('You do not have Employee access.')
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

export async function createEmployee(input: EmployeeInput): Promise<string> {
  const { data, error } = await client().from('employees').insert(input).select('id').single()
  if (error) throw friendly(error)
  return data.id as string
}

export async function updateEmployee(id: string, patch: Partial<EmployeeInput>): Promise<EmployeeRecord> {
  const { data, error } = await client().from('employees').update(patch).eq('id', id).select(recordColumns).single()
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
