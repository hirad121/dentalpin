import { test, expect, type Page } from '@playwright/test'
import { mkdirSync, appendFileSync } from 'node:fs'

const API = 'http://localhost:8000'
const APP = 'http://localhost:3000'
const OUT = 'fa-shots'
mkdirSync(OUT, { recursive: true })

async function shoot(page: Page, name: string, path: string) {
  await page.goto(path)
  await page.waitForLoadState('networkidle', { timeout: 20_000 }).catch(() => {})
  await page.waitForTimeout(2_000)
  const info = await page.evaluate(() => {
    const clipped: string[] = []
    const latin: string[] = []
    for (const el of Array.from(document.querySelectorAll<HTMLElement>('body *'))) {
      if (!el.offsetParent || el.children.length) continue
      const text = (el.textContent || '').trim()
      if (!text) continue
      if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX === 'hidden') clipped.push(text.slice(0, 40))
      if (/[A-Za-z]{3}/.test(text)) latin.push(text.slice(0, 40))
    }
    return {
      dir: document.documentElement.dir,
      lang: document.documentElement.lang,
      digits: (document.body.innerText.match(/[۰-۹٠-٩]/g) || []).length,
      overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth,
      clipped: [...new Set(clipped)],
      latin: [...new Set(latin)]
    }
  })
  const line = [
    name, new URL(page.url()).pathname, `dir=${info.dir}`, `lang=${info.lang}`,
    `persianDigits=${info.digits}`, `horizontalOverflow=${info.overflowX}`,
    `clipped=${info.clipped.join(' ; ')}`, `latin=${info.latin.join(' ; ')}`
  ].join('\t')
  console.log(line)
  appendFileSync(`${OUT}/checks.tsv`, line + '\n')
  await page.screenshot({ path: `${OUT}/${name}.png` })
}

test('Persian (fa) module screens', async ({ page, context }) => {
  const login = await context.request.post(`${API}/api/v1/auth/login`, {
    data: new URLSearchParams({ username: 'admin@demo.clinic', password: 'demo1234' }).toString(),
    headers: { 'content-type': 'application/x-www-form-urlencoded' }
  })
  expect(login.ok()).toBeTruthy()
  await context.addCookies([{ name: 'dentalpin_locale', value: 'fa', url: APP }])

  const csrf = (await context.cookies()).find(c => c.name === 'dp_csrf')?.value ?? ''
  const headers = { 'X-CSRF-Token': csrf }
  const get = async (path: string) => {
    const res = await context.request.get(`${API}${path}`)
    expect(res.ok(), path).toBeTruthy()
    return (await res.json()).data
  }

  // Demo data the seed does not create: recalls, a periodontal chart and
  // an open booking page.
  const patients = await get('/api/v1/patients?page=1&page_size=100') as Array<{ id: string }>
  const patientId = patients[0]!.id
  const month = `${new Date().toISOString().slice(0, 7)}-01`
  const recalls = [['hygiene', 'normal'], ['checkup', 'high'], ['ortho_review', 'low'], ['implant_review', 'normal'], ['post_op', 'high']]
  for (const [i, [reason, priority]] of recalls.entries()) {
    const res = await context.request.post(`${API}/api/v1/recalls/`, {
      headers, data: { patient_id: patients[i]!.id, due_month: month, reason, priority }
    })
    expect(res.ok(), `recall ${reason}`).toBeTruthy()
  }
  const draft = await context.request.post(`${API}/api/v1/periodontogram/patients/${patientId}/draft`, { headers })
  expect(draft.ok(), 'periodontal draft').toBeTruthy()

  const clinicId = (await draft.json()).data.clinic_id ?? (patients[0] as { clinic_id?: string }).clinic_id
  const professionals = await get('/api/v1/auth/professionals') as Array<{ id: string }>
  const booking = await context.request.put(`${API}/api/v1/online_booking/settings`, {
    headers,
    data: {
      enabled: true, require_email_confirmation: false, allow_comment: true, ask_existing_patient: true,
      professional_id: professionals[0]!.id, public_url: `${APP}/p/booking/${clinicId}`
    }
  })
  expect(booking.ok(), 'booking settings').toBeTruthy()

  await shoot(page, '01-patient-summary', `/patients/${patientId}?tab=summary`)
  await shoot(page, '02-payments', '/payments')
  await shoot(page, '03-recalls', '/recalls')
  await shoot(page, '04-periodontogram', `/patients/${patientId}?tab=clinical&clinicalMode=diagnosis&diagnosisView=periodontogram`)
  await shoot(page, '05-appointments', '/appointments')
  await shoot(page, '06-treatment-plans', '/treatment-plans')
  await shoot(page, '07-orthodontics', '/orthodontics')
  await shoot(page, '08-inventory', '/inventory')
  await shoot(page, '09-purchase-orders', '/procurement/orders')
  await shoot(page, '10-documents', '/documents')
  await shoot(page, '11-reports', '/reports')
  await shoot(page, '12-notifications', '/settings/notifications')
  await shoot(page, '13-tasks', '/tasks')

  await context.clearCookies()
  await context.addCookies([{ name: 'dentalpin_locale', value: 'fa', url: APP }])
  await shoot(page, '14-online-booking', `/p/booking/${clinicId}`)
  await page.setViewportSize({ width: 390, height: 844 })
  await shoot(page, '15-online-booking-mobile', `/p/booking/${clinicId}`)
})
