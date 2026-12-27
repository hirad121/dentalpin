import { test, expect } from '@playwright/test'
import { appendFileSync, mkdirSync, readFileSync } from 'node:fs'
import { API, APP, CONTEXT_FILE } from './setup'

// Week row of the public booking page at phone width. Runs twice: PHASE=after
// on the branch, PHASE=before with the page as it was before the fix.
const PHASE = process.env.PHASE || 'after'
const OUT = 'fa-shots'
mkdirSync(OUT, { recursive: true })

for (const lang of ['fa', 'ar', 'en']) {
  test(`phone week row, ${lang}, ${PHASE}`, async ({ page, context }) => {
    const { clinicId } = JSON.parse(readFileSync(CONTEXT_FILE, 'utf8')) as { clinicId: string }
    await context.addCookies([{ name: 'dentalpin_locale', value: lang, url: APP }])
    await page.route(url => url.origin === APP && url.pathname.startsWith('/api/v1/online_booking/public/'), async (route) => {
      const url = new URL(route.request().url())
      const response = await route.fetch({ url: `${API}${url.pathname}${url.search}` })
      await route.fulfill({ response })
    })
    await page.setViewportSize({ width: 390, height: 740 })
    await page.goto(`/p/booking/${clinicId}`)
    await expect(page.getByTestId('booking-slot').first()).toBeVisible({ timeout: 20_000 })
    await page.waitForTimeout(1_000)
    const days = await page.getByTestId('booking-day').evaluateAll(buttons => buttons.map((b) => {
      const range = document.createRange()
      range.selectNodeContents(b)
      return {
        text: (b as HTMLElement).innerText.replace(/\s+/g, ' ').trim(),
        overflow: Math.round(range.getBoundingClientRect().width - b.clientWidth)
      }
    }))
    appendFileSync(`${OUT}/phone-week.tsv`, `${PHASE}\t${lang}\t${days.map(d => `${d.text} (${d.overflow > 0 ? `+${d.overflow}px` : 'fits'})`).join(' ; ')}\n`)
    await page.screenshot({ path: `${OUT}/phone-week-${lang}-${PHASE}.png` })
  })
}
