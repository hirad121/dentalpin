import { test, expect, type Page, type BrowserContext } from '@playwright/test'
import { mkdirSync, appendFileSync } from 'node:fs'

const API = 'http://localhost:8000'
const APP = 'http://localhost:3000'
const OUT = 'fa-shots'
mkdirSync(OUT, { recursive: true })

async function setFa(ctx: BrowserContext) {
  await ctx.addCookies([{ name: 'dentalpin_locale', value: 'fa', url: APP }])
}

async function shoot(page: Page, name: string, path: string) {
  await page.goto(path)
  await page.waitForLoadState('networkidle', { timeout: 20_000 }).catch(() => {})
  await page.waitForTimeout(2_000)
  const info = await page.evaluate(() => ({
    dir: document.documentElement.dir,
    lang: document.documentElement.lang,
    persianDigits: (document.body.innerText.match(/[۰-۹٠-٩]/g) || []).length,
    overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth
  }))
  const line = `${name}\t${new URL(page.url()).pathname}\tdir=${info.dir}\tlang=${info.lang}\tpersianDigits=${info.persianDigits}\thorizontalOverflow=${info.overflowX}`
  console.log(line)
  appendFileSync(`${OUT}/checks.tsv`, line + '\n')
  await page.screenshot({ path: `${OUT}/${name}.png` })
}

test('Persian (fa) screens', async ({ page, context }) => {
  const login = await context.request.post(`${API}/api/v1/auth/login`, {
    data: new URLSearchParams({ username: 'admin@demo.clinic', password: 'demo1234' }).toString(),
    headers: { 'content-type': 'application/x-www-form-urlencoded' }
  })
  expect(login.ok()).toBeTruthy()
  await setFa(context)

  const token = (await context.cookies()).find(c => c.name === 'access_token')?.value
  const headers = token ? { Authorization: `Bearer ${token}` } : {}
  const firstId = async (path: string) => {
    const res = await context.request.get(`${API}${path}`, { headers })
    expect(res.ok()).toBeTruthy()
    return ((await res.json()) as { data: Array<{ id: string }> }).data[0]?.id
  }
  const patientId = await firstId('/api/v1/patients?page=1&page_size=1')
  const budgetId = await firstId('/api/v1/budget/budgets?page=1&page_size=1')

  await shoot(page, '01-dashboard', '/')
  await shoot(page, '02-patients', '/patients')
  await shoot(page, '03-patient-record', `/patients/${patientId}`)
  await shoot(page, '03b-teeth-chart', `/patients/${patientId}?tab=clinical`)
  await shoot(page, '04-appointments', '/appointments')
  await shoot(page, '05-budget', `/budgets/${budgetId}`)
  await shoot(page, '06-invoices', '/invoices')
  await shoot(page, '07-language', '/settings/account/language')

  await context.clearCookies()
  await setFa(context)
  await shoot(page, '08-login', '/login')
})
