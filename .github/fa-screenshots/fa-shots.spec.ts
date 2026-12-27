import { test, expect, type Page } from '@playwright/test'
import { mkdirSync, appendFileSync } from 'node:fs'
import { API, APP, prepare } from './setup'

const OUT = 'fa-shots'
mkdirSync(OUT, { recursive: true })

/** Keep console lines comparable between languages: no ids, hashes or counts. */
const tidy = (text: string) => text
  .replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, '<id>')
  .replace(/_nuxt\/[\w./-]+/g, '_nuxt/<file>')
  .replace(/#t=[^\s&]+/g, '#t=<token>')
  .replace(/\s+/g, ' ')
  .slice(0, 300)

test('module screens: console in en, then pictures and console in fa', async ({ page, context }) => {
  const { patientId, clinicId, token } = await prepare(context.request)

  const lines: string[] = []
  page.on('console', (m) => {
    if (['warning', 'error'].includes(m.type())) lines.push(`console.${m.type()}: ${tidy(m.text())}`)
  })
  page.on('pageerror', e => lines.push(`pageerror: ${tidy(e.message)}`))
  page.on('response', (r) => {
    if (r.status() >= 400) lines.push(`http ${r.status()}: ${r.request().method()} ${tidy(new URL(r.url()).pathname)}`)
  })

  // The public booking pages call the API on their own origin (a reverse
  // proxy does this in production).
  await page.route(url => url.origin === APP && url.pathname.startsWith('/api/v1/online_booking/public/'), async (route) => {
    const url = new URL(route.request().url())
    const response = await route.fetch({ url: `${API}${url.pathname}${url.search}` })
    await route.fulfill({ response })
  })

  const pickSlot = async () => {
    const slot = page.getByTestId('booking-slot').first()
    await expect.soft(slot, 'booking slot').toBeVisible({ timeout: 15_000 })
    await slot.click({ timeout: 5_000 }).catch(() => {})
  }

  const visit = async (lang: 'en' | 'fa', name: string, path: string, opts: { full?: boolean, act?: () => Promise<void> } = {}) => {
    lines.length = 0
    await page.goto(path)
    await page.waitForLoadState('networkidle', { timeout: 20_000 }).catch(() => {})
    await opts.act?.()
    await page.waitForTimeout(1_500)
    appendFileSync(`${OUT}/console.tsv`, [...new Set(lines)].map(l => `${name}\t${lang}\t${l}\n`).join('') || `${name}\t${lang}\tclean\n`)
    if (lang === 'en') return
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
    appendFileSync(`${OUT}/checks.tsv`, [
      name, new URL(page.url()).pathname, `dir=${info.dir}`, `lang=${info.lang}`,
      `persianDigits=${info.digits}`, `horizontalOverflow=${info.overflowX}`,
      `clipped=${info.clipped.join(' ; ')}`, `latin=${info.latin.join(' ; ')}`
    ].join('\t') + '\n')
    await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: !!opts.full })
  }

  for (const lang of ['en', 'fa'] as const) {
    const locale = { name: 'dentalpin_locale', value: lang, url: APP }
    await page.setViewportSize({ width: 1440, height: 900 })
    await context.addCookies([locale])

    await visit(lang, '01-patient-summary', `/patients/${patientId}?tab=summary`)
    await visit(lang, '02-payments', '/payments')
    await visit(lang, '03-recalls', '/recalls')
    await visit(lang, '04-periodontogram', `/patients/${patientId}?tab=clinical&clinicalMode=diagnosis&diagnosisView=periodontogram`)
    await visit(lang, '05-appointments', '/appointments')
    await visit(lang, '06-treatment-plans', '/treatment-plans')
    await visit(lang, '07-orthodontics', '/orthodontics')
    await visit(lang, '08-inventory', '/inventory')
    await visit(lang, '09-purchase-orders', '/procurement/orders')
    await visit(lang, '10-documents', '/documents')
    await visit(lang, '11-reports', '/reports')
    await visit(lang, '12-notifications', '/settings/notifications')
    await visit(lang, '13-tasks', '/tasks')
    await visit(lang, '14-online-booking', `/p/booking/${clinicId}`, { full: true, act: pickSlot })
    await visit(lang, '15-booking-manage', `/p/booking/manage/${clinicId}#t=${encodeURIComponent(token)}&i=change`, { full: true })
    await page.setViewportSize({ width: 390, height: 844 })
    await visit(lang, '16-online-booking-mobile', `/p/booking/${clinicId}`, { full: true, act: pickSlot })
  }
})
