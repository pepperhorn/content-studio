import assert from 'node:assert/strict'
import type { TestContext } from 'node:test'
import { chromium } from 'playwright'
import { fixture, marker } from './fixture.ts'
export async function mobilePreview(t: TestContext, pwa = false) {
  const app = await fixture(t)
  const { workspace, origin } = app
  const alice = workspace('north', 'alice')
  const bob = workspace('south', 'bob')
  const browser = await chromium.launch({
    args: pwa ? ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] : [],
  })
  t.after(() => browser.close())
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    serviceWorkers: pwa ? 'allow' : 'block',
  })
  context.setDefaultTimeout(pwa ? 12000 : 5000)
  const page = await context.newPage()
  const errors: string[] = []
  context.on('weberror', (event) => {
    errors.push(event.error().name)
  })
  context.on('console', (entry) => {
    if (entry.text().includes(marker)) errors.push('marker logged')
  })
  await context.route('**/*', (route) => {
    if (new URL(route.request().url()).origin === origin) return route.continue()
    errors.push('off-origin request')
    return route.abort()
  })
  const label = (name: string) => page.getByLabel(name, { exact: true })
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const status = page.getByRole('status')
  const signIn = async (a: typeof alice, actor = a.actor, tab = page) => {
    await tab.getByLabel('Workspace', { exact: true }).fill(a.w)
    await tab.getByLabel('Login grant file').setInputFiles(a.grant('login', actor).path)
    await tab.getByRole('button', { name: 'Sign in' }).click()
    await tab.getByText(a.w + ' · ' + actor, { exact: false }).waitFor()
  }
  t.after(() => assert.deepEqual(errors, []))
  await page.goto(origin)
  if (pwa) await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  return { app, page, origin, alice, bob, label, button, status, signIn }
}
