import { chromium } from 'playwright'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
const browser = await chromium.launch()
try {
    const size = { width: 1440, height: 900 }
    const page = await browser.newPage({
        viewport: size,
        recordVideo: { dir: 'recordings', size },
    })
    const errors = []
    page.on('pageerror', (e) => errors.push(e))
    await page.goto(pathToFileURL(resolve('Objects.html')).href)
    await page.getByRole('button', { name: /Walkthrough/ }).click()
    await page.locator('.diff').filter({ hasText: 'Seattle' }).waitFor({ timeout: 12000 })
    await page.getByRole('heading', { name: 'Change to #4821' }).waitFor({ timeout: 10000 })
    await page.locator('.tour').filter({ hasText: 'You dismiss it' }).waitFor({ timeout: 10000 })
    await page.locator('.tour').waitFor({ state: 'hidden' })
    const video = page.video()
    await page.close()
    if (errors.length) throw errors[0]
    await video.saveAs('Objects.webm')
    await video.delete()
} finally {
    await browser.close()
}
