export type EmploymentStatus = 'permanent' | 'contract' | 'probation' | 'intern' | 'freelance'

// Columns shown in the employee list. Personal data (NIK, NPWP, bank, BPJS, addresses)
// is deliberately not loaded here; it is only read on an employee's detail page.
export type EmployeeListItem = {
  id: string
  employee_no: string | null
  full_name: string
  nickname: string | null
  division: string | null
  position: string | null
  employment_status: EmploymentStatus
  join_date: string | null
  contract_end: string | null
  exit_date: string | null
  photo_path: string | null
  work_email: string | null
}

export const employmentStatusLabels: Record<EmploymentStatus, string> = {
  permanent: 'Permanent',
  contract: 'Contract',
  probation: 'Probation',
  intern: 'Intern',
  freelance: 'Freelance',
}

export type Gender = 'male' | 'female'
export type MaritalStatus = 'single' | 'married' | 'divorced' | 'widowed'

export const maritalLabels: Record<MaritalStatus, string> = { single: 'Single', married: 'Married', divorced: 'Divorced', widowed: 'Widowed' }

// Numbers that are never read directly: the app shows a masked value and reveals the full
// number only on request (each reveal is logged).
export const sensitiveFields = ['nik', 'npwp', 'bank_account_no', 'bpjs_kesehatan', 'bpjs_ketenagakerjaan'] as const
export type SensitiveField = (typeof sensitiveFields)[number]
export type SensitiveValues = Record<SensitiveField, string | null>

// PTKP status for PPh 21: K (married) or TK (not married), with up to 3 dependents.
export function ptkpStatus(marital: MaritalStatus | null, dependents: number) {
  if (!marital) return null
  return `${marital === 'married' ? 'K' : 'TK'}/${Math.min(Math.max(dependents, 0), 3)}`
}

export const genderLabels: Record<Gender, string> = { male: 'Male', female: 'Female' }

// Profile and Employment data (detail page, part 1). Personal identity numbers,
// payroll and BPJS are not part of this type; they get their own tab and masking.
export type EmployeeRecord = EmployeeListItem & {
  birth_place: string | null
  birth_date: string | null
  gender: Gender | null
  phone: string | null
  personal_email: string | null
  ktp_address: string | null
  domicile_address: string | null
  emergency_name: string | null
  emergency_relation: string | null
  emergency_phone: string | null
  reports_to: string | null
  exit_reason: string | null
  marital_status: MaritalStatus | null
  dependents: number
  bank_name: string | null
  bank_account_holder: string | null
  updated_at: string
}

// The photo is changed through its own upload flow, not the edit form.
export type EmployeeInput = Omit<EmployeeRecord, 'id' | 'updated_at' | 'photo_path'>

export const emptyEmployee: EmployeeInput = {
  employee_no: null, full_name: '', nickname: null, division: null, position: null,
  employment_status: 'contract', join_date: null, contract_end: null, exit_date: null,
  birth_place: null, birth_date: null, gender: null, phone: null, personal_email: null, work_email: null,
  ktp_address: null, domicile_address: null, emergency_name: null, emergency_relation: null, emergency_phone: null,
  reports_to: null, exit_reason: null, marital_status: null, dependents: 0, bank_name: null, bank_account_holder: null,
}

export type DocumentType = 'contract' | 'ktp' | 'npwp' | 'diploma' | 'cv' | 'other'

export const documentTypeLabels: Record<DocumentType, string> = {
  contract: 'Employment contract',
  ktp: 'KTP',
  npwp: 'NPWP',
  diploma: 'Diploma (ijazah)',
  cv: 'CV',
  other: 'Other',
}

export type EmployeeDocument = {
  id: string
  employee_id: string
  doc_type: DocumentType
  label: string | null
  file_path: string
  file_name: string
  mime_type: string
  size_bytes: number
  valid_until: string | null
  created_at: string
}

export type EmployeeHistoryEntry = {
  id: string
  action: 'create' | 'update' | 'delete' | 'reveal'
  changed_fields: string[]
  created_at: string
  actor_name: string | null
  actor_username: string | null
}

// Readable names for employee columns (History tab and CSV export).
export const employeeFieldLabels: Record<string, string> = {
  employee_no: 'Employee no.', full_name: 'Full name', nickname: 'Nickname', birth_place: 'Place of birth', birth_date: 'Date of birth',
  gender: 'Gender', phone: 'Mobile number', personal_email: 'Personal email', work_email: 'Work email', ktp_address: 'KTP address',
  domicile_address: 'Domicile address', nik: 'NIK', npwp: 'NPWP', photo_path: 'Photo', division: 'Division', position: 'Position',
  reports_to: 'Reports to', employment_status: 'Employment status', join_date: 'Join date', contract_end: 'Contract end',
  exit_date: 'Last working day', exit_reason: 'Reason for leaving', emergency_name: 'Emergency contact', emergency_relation: 'Emergency relationship',
  emergency_phone: 'Emergency phone', marital_status: 'Marital status', dependents: 'Dependents', bank_name: 'Bank', bank_account_no: 'Account number',
  bank_account_holder: 'Account holder', bpjs_kesehatan: 'BPJS Kesehatan', bpjs_ketenagakerjaan: 'BPJS Ketenagakerjaan', notes: 'Notes',
}
