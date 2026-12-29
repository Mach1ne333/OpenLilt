// High-level regression checks for workflows that use a real local path.
import assert from 'node:assert/strict'
import { readFile, writeFile, mkdir, mkdtemp } from 'node:fs/promises'
import { join } from 'node:path'
import { performance } from 'node:perf_hooks'
import { setTimeout as wait } from 'node:timers/promises'
import { launch, terminate, artifacts } from './session.mjs'
await mkdir(artifacts, { recursive: true })
const profile = await mkdtemp(join(artifacts, 'writing-'))
const file = join(profile, '空 白.md')
const large = join(profile, 'long.md')
const input = Array.from(
  { length: 790 },
  (_, i) =>
    `## Field notes ${i}\n\n松针落在肩头。**清晨**的湖，` +
    '\u0060code\u0060' +
    `，前面转弯就到了。\n\n- [ ] 日出\n- [x] 露水\n\n`,
).join('')
await writeFile(large, input)
await writeFile(file, '')
const { app, page, errors } = await launch({ profile, args: [file] })
const key = (s) => page.keyboard.press(s)
const type = (s) => page.keyboard.insertText(s)
const editor = page.locator('.cm-content')
async function paste(plain, html = '') {
  await editor.evaluate(
    (el, { plain, html }) => {
      const data = new DataTransfer()
      data.setData('text/plain', plain)
      if (html) data.setData('text/html', html)
      el.dispatchEvent(
        new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }),
      )
    },
    { plain, html },
  )
}
async function saved(needle) {
  let data = ''
  for (let i = 0; i < 65; i++) {
    data = (await readFile(file, 'utf8')).replaceAll('\r\n', '\n')
    if (data.includes(needle)) return data
    await wait(80)
  }
  throw new Error('Missing ' + JSON.stringify(needle) + ' in ' + JSON.stringify(data.slice(-300)))
}
try {
  console.log('· CLI file with spaces, paragraph vs single break')
  await page.waitForFunction(() => document.title.includes('空 白.md'))
  await type('第一段')
  await key('Enter')
  await type('第二段')
  await key('Shift+Enter')
  await type('同一段')
  await key('Enter')
  await paste(
    '标题',
    '<h2>卷一</h2><p><strong>加粗</strong>和<em>斜体</em></p><script>document.title="bad"</script>',
  )
  await key('Control+s')
  const rich = await saved('## 卷一')
  assert(rich.includes('第一段\n\n第二段\n同一段\n\n'), rich)
  assert(rich.includes('**加粗**和*斜体*'), rich)
  assert(!rich.includes('document.title'))
  console.log('· Spreadsheet paste in both HTML and TSV')
  await key('Control+End')
  await key('Enter')
  await paste('列1\t列2\n甲\t乙\n')
  await key('Control+s')
  await saved('| 甲 | 乙 |')
  await key('Control+End')
  await key('Enter')
  await key('Enter')
  await paste(
    '',
    '<table><tr><th>时间</th><th>天气</th></tr><tr><td>06:00</td><td>小雨</td></tr></table>',
  )
  await key('Control+s')
  await saved('| 06:00 | 小雨 |')
  console.log('· Source-only paste and consecutive IME composition events')
  await key('Control+/')
  await page.waitForSelector('.source-mode')
  await key('Control+End')
  await key('Enter')
  await paste('仅纯文本', '<h1>不要标题</h1>')
  await key('Enter')
  const cdp = await page.context().newCDPSession(page)
  for (const part of ['山川', '中文', '输入', '测试']) {
    for (const text of ['a', 'ab', 'abc'])
      await cdp.send('Input.imeSetComposition', {
        text,
        selectionStart: text.length,
        selectionEnd: text.length,
      })
    await cdp.send('Input.insertText', { text: part })
  }
  await key('Control+s')
  await saved('仅纯文本\n山川中文输入测试')
  await key('Control+/')
  await page.waitForSelector('.live-mode')
  console.log('· Auto-save, search/replace, resilient draft status')
  await key('Control+,')
  await page.locator('dialog.settings .switch').first().click()
  await page.waitForFunction(() => document.querySelector('dialog.settings .switch').checked)
  await page.locator('dialog.settings .primary').click()
  await page.waitForSelector('.cm-editor.cm-focused')
  await key('Control+End')
  await key('Enter')
  await type('草稿被保存')
  await saved('草稿被保存')
  await key('Control+f')
  await page.locator('.cm-search input[name=search]').fill('草稿被保存')
  await page.locator('.cm-search input[name=replace]').fill('已替换')
  await page.locator('.cm-search button[name=replaceAll]').click()
  await key('Escape')
  await key('Control+s')
  await saved('已替换')
  console.log('· Linked TOC, duplicate anchors, typed Markdown and common shortcuts')
  await key('Control+End')
  await key('Enter')
  await page.keyboard.type('[TOC]')
  await key('Enter')
  await page.keyboard.type('## Repeat')
  await key('Enter')
  await page.keyboard.type('## Repeat')
  await key('Enter')
  await page.keyboard.type('**bold** then ' + String.fromCharCode(96) + 'code' + String.fromCharCode(96))
  await key('Enter')
  await page.waitForFunction(() => document.querySelectorAll('.doc-toc button').length === 4)
  await page.locator('.doc-toc button').last().click()
  await key('Control+s')
  await saved('**bold** then ' + String.fromCharCode(96) + 'code' + String.fromCharCode(96))
  const html = join(profile, 'out.html')
  await app.evaluate(({ dialog }, path) => {
    dialog.showSaveDialog = async () => ({ canceled: false, filePath: path })
  }, html)
  await page.getByRole('button', { name: '文件', exact: true }).first().click()
  await page.getByRole('menuitem', { name: /导出 HTML/ }).click()
  for (let n = 0; n < 80; n++) {
    if (await readFile(html, 'utf8').catch(() => '')) break
    await wait(90)
  }
  const exported = await readFile(html, 'utf8')
  assert(exported.includes('id="repeat-1"') && exported.includes('href="#repeat-1"'))
  console.log('· Larger document, 790 sections and 1,580 tasks')
  await app.evaluate(({ dialog }, path) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [path] })
  }, large)
  const before = performance.now()
  await key('Control+o')
  await page.waitForFunction(() => document.title.includes('long.md'))
  await page.waitForFunction(() => document.querySelectorAll('.heading-row').length === 790, undefined, {
    timeout: 18000,
  })
  console.log('  load to full outline (ms)', Math.round(performance.now() - before))
  await key('Control+End')
  await wait(250)
  const start = performance.now()
  await page.keyboard.type('lilt.Test0123456789')
  console.log('  synthetic typing, 19 keystrokes (ms)', Math.round(performance.now() - start))
  await key('Control+s')
  await wait(650)
  assert.equal((await readFile(large, 'utf8')).trim(), input + 'lilt.Test0123456789')
  console.log('· Multi-tab close: discarding one tab then canceling keeps both live')
  await key('Control+,')
  await page.locator('dialog.settings .switch').first().click()
  await page.waitForFunction(() => !document.querySelector('dialog.settings .switch').checked)
  await page.locator('dialog.settings .primary').click()
  await key('Control+n')
  await page.waitForSelector('.cm-placeholder')
  await type('第一个草稿')
  await key('Control+n')
  await page.waitForSelector('.cm-placeholder')
  await type('第二个草稿')
  await page.locator('.close-win').click()
  await page.waitForSelector('dialog.ask')
  await page.locator('dialog.ask .negative').click()
  await page.waitForFunction(() =>
    document.querySelector('dialog.ask[open]')?.textContent?.includes('未命名 2.md'),
  )
  await page.locator('dialog.ask').getByText('取消', { exact: true }).click()
  await page.waitForSelector('.cm-editor.cm-focused')
  assert((await editor.innerText()).includes('第二个草稿'))
  await key('Control+Shift+Tab')
  await page.waitForFunction(() =>
    document.querySelector('.cm-content')?.innerText.includes('第一个草稿'),
  )
  assert.equal(await page.locator('.tabs .unsaved').count(), 2)
  assert.deepEqual(errors, [])
  console.log('Extended regression checks passed.')
} catch (e) {
  await page.screenshot({ path: join(artifacts, 'extended-failure.png') }).catch(() => {})
  throw e
} finally {
  await terminate(app)
}
