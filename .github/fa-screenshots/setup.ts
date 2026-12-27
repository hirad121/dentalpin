import { execSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { expect, type APIRequestContext } from '@playwright/test'

export const API = 'http://localhost:8000'
export const APP = 'http://localhost:3000'
export const CONTEXT_FILE = '/tmp/fa-shots-context.json'

const BACKEND = process.env.BACKEND_PYTHON || 'docker compose exec -T backend python'

/** Sign in and create the demo data the seed leaves out. */
export async function prepare(request: APIRequestContext) {
  const login = await request.post(`${API}/api/v1/auth/login`, {
    data: new URLSearchParams({ username: 'admin@demo.clinic', password: 'demo1234' }).toString(),
    headers: { 'content-type': 'application/x-www-form-urlencoded' }
  })
  expect(login.ok(), 'login').toBeTruthy()
  const csrf = (await request.storageState()).cookies.find(c => c.name === 'dp_csrf')?.value ?? ''
  const get = async (path: string) => {
    const res = await request.get(`${API}${path}`)
    expect(res.ok(), path).toBeTruthy()
    return (await res.json()).data
  }
  const send = async (method: 'POST' | 'PUT', path: string, data?: unknown) => {
    const res = await request.fetch(`${API}${path}`, { method, headers: { 'X-CSRF-Token': csrf }, data })
    expect(res.ok(), `${method} ${path}: ${res.status()}`).toBeTruthy()
    return (await res.json()).data
  }

  const patients = await get('/api/v1/patients?page=1&page_size=100') as Array<{ id: string, clinic_id: string }>
  const patientId = patients[0]!.id
  const clinicId = patients[0]!.clinic_id

  const month = `${new Date().toISOString().slice(0, 7)}-01`
  const recalls = [['hygiene', 'normal'], ['checkup', 'high'], ['ortho_review', 'low'], ['implant_review', 'normal'], ['post_op', 'high']]
  for (const [i, [reason, priority]] of recalls.entries()) {
    await send('POST', '/api/v1/recalls/', { patient_id: patients[i]!.id, due_month: month, reason, priority })
  }
  await send('POST', `/api/v1/periodontogram/patients/${patientId}/draft`)

  const professionalId = (await get('/api/v1/auth/professionals') as Array<{ id: string }>)[0]!.id
  await send('PUT', '/api/v1/online_booking/settings', {
    enabled: true, require_email_confirmation: false, allow_comment: true, ask_existing_patient: true,
    manage_links_enabled: true, manage_min_notice_hours: 1, privacy_url: 'https://www.example.com/privacy',
    professional_id: professionalId, public_url: `${APP}/p/booking/${clinicId}`
  })

  // One future visit with a signed "change or cancel" link.
  const today = new Date().toISOString().slice(0, 10)
  const week = await get(`/api/v1/online_booking/public/${clinicId}/availability?from_day=${today}&days=7&reason=first_visit`) as { days: Array<{ starts: string[] }> }
  const start = new Date(week.days.flatMap(d => d.starts).at(-1)!)
  const cabinetId = (await get('/api/v1/agenda/cabinets') as Array<{ id: string }>)[0]!.id
  const visit = await send('POST', '/api/v1/agenda/appointments', {
    patient_id: patientId, professional_id: professionalId, cabinet_id: cabinetId,
    start_time: start.toISOString(), end_time: new Date(start.getTime() + 30 * 60_000).toISOString()
  }) as { id: string }
  const code = `from uuid import UUID; from datetime import datetime; from app.modules.online_booking.manage import mint; print(mint(UUID('${clinicId}'), UUID('${visit.id}'), datetime.fromisoformat('${start.toISOString().replace('Z', '+00:00')}')))`
  const token = execSync(`${BACKEND} -c "${code}"`, { encoding: 'utf8' }).trim().split('\n').at(-1)!
  const meta = await request.post(`${API}/api/v1/online_booking/public/${clinicId}/appointment/meta`, { data: { token } })
  expect(meta.ok(), `manage link: ${meta.status()}`).toBeTruthy()

  writeFileSync(CONTEXT_FILE, JSON.stringify({ clinicId }))
  return { patientId, clinicId, token }
}
