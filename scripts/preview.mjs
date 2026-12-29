import assert from 'node:assert/strict'
import { launch, terminate, artifacts } from './session.mjs'
import { join } from 'node:path'
const { app, page } = await launch()
try {
  const shot = async (name) => {
    await page.waitForTimeout(420)
    await page.screenshot({ path: join(artifacts, name + '.png') })
  }
  await shot('main')
  console.log(
    await page.title(),
    await page.locator('.heading-row').count(),
    await page.locator('.lilt-grid').count(),
  )
  assert.match(await page.title(), / — OpenLilt$/)
  await page.getByRole('button', { name: '关于 OpenLilt', exact: true }).click()
  const about = page.locator('dialog.about')
  assert.equal(await about.locator('h2').textContent(), 'OpenLilt')
  assert.match(await about.innerText(), /GPL-3.0-only/)
  await shot('about')
  for (const [heading, content] of [
    ['GNU 通用公共许可证第 3 版', 'GNU GENERAL PUBLIC LICENSE'],
    ['第三方许可声明', 'dompurify '],
  ]) {
    const summary = about.getByText(heading, { exact: true })
    await summary.click()
    const text = about.locator('pre').filter({ hasText: content })
    await text.waitFor({ state: 'visible' })
    assert((await text.textContent()).length > 30000)
    await summary.click()
  }
  await page.keyboard.press('Escape')
  await about.waitFor({ state: 'detached' })
  console.log('OpenLilt title, GPLv3 and third-party notices OK')
  await page.keyboard.press('Control+/')
  await shot('source')
  const overflow = await page.locator('.cm-scroller').evaluate((el) => el.scrollWidth - el.clientWidth)
  assert.equal(overflow, 0)
  console.log('Source scrollbar overflow (px)', overflow)
  await page.keyboard.press('Control+/')
  await page.locator('[title="切换明暗主题"]').click()
  await page.locator('.heading-link').filter({ hasText: '一段计算' }).click()
  await shot('dark')
  await page.keyboard.press('Control+,')
  await shot('settings')
  await page.keyboard.press('Escape')
  await page.waitForSelector('.dialog', { state: 'detached' })
  await page.locator('[title="切换明暗主题"]').click()
  await page.locator('.heading-link').first().click()
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(730, 570))
  await shot('compact')
  await page.getByRole('button', { name: '段落', exact: true }).first().click()
  await shot('compact-menu')
  const menu = await page.getByRole('menu').boundingBox()
  assert(menu && menu.width < 320 && menu.y >= 38 && menu.y + menu.height <= 570)
  console.log('Compact menu', menu)
  await page.keyboard.press('Escape')
  await page.keyboard.press('Control+,')
  await shot('compact-settings')
  const done = page.getByRole('button', { name: '完成', exact: true })
  const bounds = await done.boundingBox()
  assert(bounds && bounds.y > 0 && bounds.y + bounds.height <= 570)
  assert(
    await done.evaluate((el) => {
      const r = el.getBoundingClientRect()
      return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
    }),
  )
  await done.click()
  await page.waitForSelector('.dialog', { state: 'detached' })
  console.log('Compact settings button', bounds)
} finally {
  await terminate(app)
}
