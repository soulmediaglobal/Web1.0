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
}

export const employmentStatusLabels: Record<EmploymentStatus, string> = {
  permanent: 'Permanent',
  contract: 'Contract',
  probation: 'Probation',
  intern: 'Intern',
  freelance: 'Freelance',
}

export type Gender = 'male' | 'female'

export const genderLabels: Record<Gender, string> = { male: 'Male', female: 'Female' }

// Profile and Employment data (detail page, part 1). Personal identity numbers,
// payroll and BPJS are not part of this type; they get their own tab and masking.
export type EmployeeRecord = EmployeeListItem & {
  birth_place: string | null
  birth_date: string | null
  gender: Gender | null
  phone: string | null
  personal_email: string | null
  work_email: string | null
  ktp_address: string | null
  domicile_address: string | null
  emergency_name: string | null
  emergency_relation: string | null
  emergency_phone: string | null
  reports_to: string | null
  exit_reason: string | null
  updated_at: string
}

// The photo is changed through its own upload flow, not the edit form.
export type EmployeeInput = Omit<EmployeeRecord, 'id' | 'updated_at' | 'photo_path'>

export const emptyEmployee: EmployeeInput = {
  employee_no: null, full_name: '', nickname: null, division: null, position: null,
  employment_status: 'contract', join_date: null, contract_end: null, exit_date: null,
  birth_place: null, birth_date: null, gender: null, phone: null, personal_email: null, work_email: null,
  ktp_address: null, domicile_address: null, emergency_name: null, emergency_relation: null, emergency_phone: null,
  reports_to: null, exit_reason: null,
}
