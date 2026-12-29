import assert from 'node:assert/strict'
import { launch, terminate, artifacts } from './session.mjs'
import { join, basename } from 'node:path'
import { readFile, writeFile, stat, mkdir, readdir } from 'node:fs/promises'
import { setTimeout as wait } from 'node:timers/promises'

async function until(check, title, timeout = 6000) {
  for (let start = Date.now(); Date.now() - start < timeout;) {
    if (await check().catch(() => false)) return
    await wait(90)
  }
  throw new Error('Timed out while checking ' + title)
}
async function saveAs(app, file) {
  await app.evaluate(({ dialog }, path) => {
    dialog.showSaveDialog = async () => ({ canceled: false, filePath: path })
  }, file)
}
async function openAs(app, files) {
  await app.evaluate(({ dialog }, paths) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: paths })
  }, files)
}
async function screenshot(page, name) {
  await wait(250)
  await page.screenshot({ path: join(artifacts, name + '.png') })
}
const { app, page, profile, errors } = await launch()
const sample = join(profile, 'example', '山间手记.md')
const tests = join(profile, '工作目录')
await mkdir(tests, { recursive: true })
const key = (x) => page.keyboard.press(x)
const editor = page.locator('.cm-content')
const type = (x) => page.keyboard.insertText(x)
const contains = async (s) => (await editor.innerText()).includes(s)
let stage = 'launch'
function step(s) {
  stage = s
  console.log('·', s)
}
try {
  console.log('Profile', profile)
  step('Example, outline, local art, math, code, sidebar')
  await page.waitForSelector('.picture img')
  assert.equal(await page.locator('.picture img').evaluate((img) => img.naturalWidth), 1800)
  assert.equal(await page.locator('.heading-row').count(), 7)
  await screenshot(page, 'main')
  step('Ctrl+wheel changes only the document size, in live and source modes')
  const scroller = page.locator('.cm-scroller')
  const expectSize = (size) =>
    page.waitForFunction((n) => document.querySelector('.zoom-size')?.textContent === n + ' px', size)
  const wheel = async (delta) => {
    await page.keyboard.down('Control')
    try {
      await page.mouse.wheel(0, delta)
    } finally {
      await page.keyboard.up('Control')
    }
  }
  await expectSize(17)
  await page.mouse.move(650, 400)
  await wheel(-100)
  await expectSize(18)
  assert.equal(await scroller.evaluate((s) => getComputedStyle(s).fontSize), '18px')
  assert.equal(await scroller.evaluate((s) => s.scrollTop), 0)
  await wheel(100)
  await expectSize(17)
  await page.mouse.wheel(0, 120)
  await page.waitForFunction(() => document.querySelector('.cm-scroller').scrollTop > 0)
  await expectSize(17)
  await key('Control+/')
  await page.waitForSelector('.source-mode')
  await wheel(-100)
  await expectSize(18)
  assert.equal(await scroller.evaluate((s) => getComputedStyle(s).fontSize), '16.2px')
  await page.locator('.zoom-size').click()
  await expectSize(17)
  await key('Control+/')
  await page.waitForSelector('.live-mode')
  assert.equal(
    await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0].webContents.getZoomFactor(),
    ),
    1,
  )
  assert(!(await page.title()).startsWith('●'))
  await page.locator('.heading-link').filter({ hasText: '一段计算' }).click()
  await page.waitForSelector('.katex')
  await page.locator('.heading-link').first().click()
  await key('Control+Shift+l')
  await page.waitForSelector('aside.closed', { state: 'attached' })
  await key('Control+Shift+l')
  await page.waitForSelector('.heading-link')
  step('Source switch and round trip without overwriting markers')
  await key('Control+/')
  await page.waitForSelector('.source-mode')
  assert(await contains('**环湖小径**'))
  assert(await contains('| 时间 | 地点'))
  await key('Control+/')
  await page.waitForSelector('.live-mode')
  const original = await readFile(sample, 'utf8')
  await key('Control+s')
  await wait(260)
  assert.equal(await readFile(sample, 'utf8'), original)
  step('Export a self-contained HTML file and A4 PDF')
  const html = join(tests, '导出.html')
  await saveAs(app, html)
  await page.getByRole('button', { name: '文件', exact: true }).first().click()
  await page.getByRole('menuitem', { name: /导出 HTML/ }).click()
  await until(async () => (await stat(html)).size > 10000, 'HTML export')
  const output = await readFile(html, 'utf8')
  assert(output.includes('data:image/png;base64,'))
  assert(output.includes('class="katex"'))
  assert(output.includes('<table>'))
  assert(!output.includes('openlilt://app/media/'))
  const pdf = join(tests, '导出.pdf')
  await saveAs(app, pdf)
  await key('Control+Shift+e')
  await until(async () => (await stat(pdf)).size > 10000, 'PDF export', 12000)
  assert.equal((await readFile(pdf)).subarray(0, 4).toString(), '%PDF')
  step('Click-edit a table, use Tab, edit a Chinese cell and toggle a checkbox')
  const cells = page.locator('.lilt-grid td')
  await cells.nth(1).click()
  await page.waitForSelector('input.cell-editor')
  await key('Control+a')
  await type('雪松入口')
  await key('Tab')
  await type('日出时分')
  await key('Escape')
  await page.locator('.task-marker').last().click()
  await key('Control+s')
  await until(async () => {
    const data = await readFile(sample, 'utf8')
    return data.includes('雪松入口') && data.includes('日出时分') && data.includes('- [x] 带一支')
  }, 'table/checkbox Markdown')
  step('Save as with referenced images, verify identical artwork and relative paths')
  const copy = join(tests, '手记副本.md')
  await saveAs(app, copy)
  await app.evaluate(({ dialog }) => {
    dialog.showMessageBox = async () => ({ response: 0, checkboxChecked: false })
  })
  await key('Control+Shift+s')
  await until(
    async () => (await readFile(copy, 'utf8')).includes('pine-lake.png'),
    'save as with images',
  )
  assert.deepEqual(
    await readFile(join(tests, 'pine-lake.png')),
    await readFile(join(profile, 'example', 'pine-lake.png')),
  )
  step('New tab, IME composition, keyboard formatting, undo/redo, save as')
  await key('Control+n')
  await page.waitForSelector('.tabs')
  await page.waitForSelector('.cm-placeholder')
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Input.imeSetComposition', { text: 'songmo', selectionStart: 6, selectionEnd: 6 })
  await cdp.send('Input.insertText', { text: '山川编辑' })
  await until(() => contains('山川编辑'), 'Chinese composition')
  await key('Control+1')
  await page.waitForSelector('.h1')
  await key('End')
  await key('Enter')
  await type('本地测试')
  await key('Shift+Home')
  await key('Control+b')
  await key('Control+z')
  await key('Control+y')
  await key('ArrowRight')
  await key('End')
  await key('Enter')
  await type('```python')
  await key('Enter')
  await type('print(42)')
  await key('Control+End')
  await key('Enter')
  await key('Enter')
  await type('正文')
  const doc = join(tests, '第一篇.md')
  await saveAs(app, doc)
  await key('Control+s')
  await until(async () => (await stat(doc)).size > 0, 'new file')
  const saved = (await readFile(doc, 'utf8')).replaceAll('\r\n', '\n')
  console.log(JSON.stringify(saved))
  assert(saved.startsWith('# 山川编辑\n\n**本地测试**'))
  assert(saved.includes('```python\nprint(42)\n```'))
  step('Insert a table from the menu, extend a row and edit a column')
  await key('Control+t')
  await page.waitForSelector('dialog.table')
  await page.locator('.grid-picker button').nth(11).click()
  await page.locator('dialog .primary').click()
  await page.waitForSelector('.lilt-grid')
  assert.equal(await page.locator('.lilt-grid tr').count(), 2)
  await page.locator('.lilt-grid td').first().click()
  await type('任务')
  await page.locator('button[title="在下方添加行"]').click()
  await page.waitForFunction(() => document.querySelectorAll('.lilt-grid tr').length === 3)
  await type('第二行')
  await key('Escape')
  await key('Control+s')
  await until(async () => (await readFile(doc, 'utf8')).includes('第二行'), 'table row insertion')
  step('Clipboard image becomes a relative file, search, settings, alternate theme')
  await key('Control+End')
  await key('Enter')
  await editor.evaluate(async (el) => {
    const blob = await fetch('icon.png').then((r) => r.blob())
    const data = new DataTransfer()
    data.items.add(new File([blob], '粘贴图片.png', { type: 'image/png' }))
    el.dispatchEvent(
      new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }),
    )
  })
  await until(async () => (await readdir(join(tests, '第一篇.assets'))).length === 1, 'clipboard paste')
  await page.waitForSelector('.picture img')
  await key('Control+f')
  await page.waitForSelector('.cm-search')
  await page.locator('.cm-search input[name=search]').fill('正文')
  await key('Enter')
  await key('Escape')
  await key('Control+,')
  await page.locator('[data-sample=auto]').click()
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.waitForSelector('.shell[data-theme=night]')
  await page.emulateMedia({ colorScheme: 'light' })
  await page.waitForSelector('.shell[data-theme=pine]')
  await page.locator('[data-sample=night]').click()
  await page.locator('.settings button.primary').click()
  await page.waitForSelector('[data-theme=night]')
  await key('Control+s')
  await until(async () => (await readFile(doc, 'utf8')).includes('.assets/img-'), 'image ref saved')
  step('Detect external writes, cancel conflict without losing disk edits, reload')
  await writeFile(doc, '# 外部版本\n')
  await key('Control+s')
  await page.waitForSelector('dialog.ask')
  await page.locator('dialog.ask').getByText('取消', { exact: true }).click()
  assert.equal(await readFile(doc, 'utf8'), '# 外部版本\n')
  await page.locator('.disk-alert').getByText('重新读取').click()
  await until(() => contains('外部版本'), 'external reload')
  step('Ctrl+wheel limits, keyboard reset and persisted size')
  const spin = (deltaY) =>
    scroller.evaluate((target, deltaY) => {
      for (let i = 0; i < 25; i++) {
        const evt = new WheelEvent('wheel', { ctrlKey: true, deltaY, bubbles: true, cancelable: true })
        if (target.dispatchEvent(evt)) throw new Error('Unconsumed Ctrl+wheel event')
      }
    }, deltaY)
  await spin(-100)
  await expectSize(32)
  await spin(100)
  await expectSize(12)
  await key('Control+Shift+0')
  await expectSize(17)
  await page.mouse.move(650, 400)
  await wheel(-100)
  await expectSize(18)
  step('File picker, UTF-8 BOM and CRLF, reopen via folder tree')
  const other = join(tests, '另一份.md')
  const utf = '\ufeff# 标签\r\n\r\n- [ ] 这是测试\r\n'
  await writeFile(other, utf)
  await openAs(app, [other])
  await key('Control+o')
  await until(() => contains('这是测试'), 'open UTF-8 file')
  await key('Control+s')
  await wait(220)
  assert.equal(await readFile(other, 'utf8'), utf)
  await openAs(app, [tests])
  await key('Control+Shift+o')
  await page
    .locator('.tree-row')
    .filter({ hasText: basename(doc) })
    .click()
  await until(() => contains('外部版本'), 'switch via tree')
  step('Close protection and recovery draft')
  await key('Control+End')
  await type('恢复副本')
  await key('Control+w')
  await page.waitForSelector('dialog.ask')
  await page.locator('dialog.ask').getByText('取消', { exact: true }).click()
  await until(
    async () => (await readdir(join(profile, 'drafts'))).some((f) => f.endsWith('.json')),
    'draft file',
  )
  assert.deepEqual(errors, [])
} catch (err) {
  console.error('Failed at', stage)
  console.error(
    'Toast:',
    await page
      .locator('.toast')
      .allTextContents()
      .catch(() => []),
  )
  await screenshot(page, 'failed').catch(() => {})
  throw err
} finally {
  await terminate(app)
}
const second = await launch({ profile })
try {
  step('Relaunch, restore, save and clear recovered draft')
  await second.page.waitForFunction(() => document.querySelector('.zoom-size')?.textContent === '18 px')
  await until(
    async () => (await second.page.locator('.cm-content').innerText()).includes('恢复副本'),
    'session restore',
  )
  await second.page.keyboard.press('Control+s')
  await until(async () => (await readdir(join(profile, 'drafts'))).length === 0, 'remove draft')
  assert.deepEqual(second.errors, [])
} finally {
  await terminate(second.app)
}
console.log('OpenLilt smoke tests passed.')
