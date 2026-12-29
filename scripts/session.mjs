import { _electron as electron } from 'playwright-core'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
import { mkdir, mkdtemp } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const root = resolve(fileURLToPath(new URL('..', import.meta.url)))
export const artifacts = resolve(root, '.artifacts')
export async function launch(options = {}) {
  await mkdir(artifacts, { recursive: true })
  const profile = options.profile || (await mkdtemp(join(artifacts, 'test-')))
  const packaged = process.env.OPENLILT_EXE
  const args = [
    '--user-data-dir=' + profile,
    '--force-device-scale-factor=1',
    ...(packaged ? [] : ['.']),
    ...(options.args || []),
  ]
  const env = { ...process.env }
  delete env.ELECTRON_RUN_AS_NODE
  const app = await electron.launch({
    executablePath: packaged || require('electron'),
    args,
    env,
    cwd: root,
    timeout: 20000,
    chromiumSandbox: true,
  })
  const errors = []
  try {
    const page = await app.firstWindow({ timeout: 13000 })
    page.setDefaultTimeout(6000)
    page.on('pageerror', (e) => {
      console.error('pageerror', e)
      errors.push(e.message)
    })
    page.on('console', (m) => {
      if (['error', 'warning'].includes(m.type())) console.warn(m.type(), m.text().slice(0, 400))
    })
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(1250, 850))
    await page.waitForSelector('.cm-content', { timeout: 9000 })
    await page.evaluate(async () => {
      await document.fonts.ready
      await Promise.all([...document.images].map((img) => img.decode().catch(() => {})))
    })
    return { app, page, profile, errors }
  } catch (e) {
    console.error(
      (
        await app
          .windows()[0]
          ?.locator('body')
          .innerText()
          .catch(() => '')
      )?.slice(0, 390),
    )
    await terminate(app)
    throw e
  }
}
// Always shut down the private smoke-test window, even after a failed assertion.
export async function terminate(app) {
  if (app.process().exitCode === null) {
    await app.evaluate(({ app }) => app.exit(0)).catch(() => {})
    await app.close().catch(() => {})
  }
}
