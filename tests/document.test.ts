import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, writeFile, readFile, readdir, mkdir, rm, symlink } from 'node:fs/promises'
import { join, basename, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import {
  atomicWrite,
  decode,
  encode,
  fileStamp,
  checkedChild,
  resolveChild,
  listFiles,
  readDoc,
  readImage,
  saveImage,
} from '../desktop/files.ts'
import { Workspace, cleanPrefs, suggestedFile } from '../desktop/workspace.ts'
import { defaults } from '../src/types.ts'
import { mediaUrl } from '../src/markdown.ts'

async function scratch(t: test.TestContext) {
  const root = await mkdtemp(join(tmpdir(), 'openlilt-check-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const w = new Workspace(join(root, 'profile'))
  await w.init()
  return { w, root }
}
test('UTF-8 with or without BOM, LF/CRLF/CR and terminal newlines round-trip', () => {
  for (const bom of ['', '\uFEFF'])
    for (const sep of ['\r', '\r\n', '\n'])
      for (const end of ['', sep, sep + sep]) {
        const source = Buffer.from(bom + '# 山川 🍃' + sep + '  - text  ' + end)
        const doc = decode(source)
        assert.equal(doc.bom, !!bom)
        assert.equal(doc.text.includes('\r'), false)
        assert.deepEqual(encode(doc.text, doc), source)
      }
  assert.throws(() => decode(Buffer.from([0x80, 0x81])))
  assert.throws(() => decode(Buffer.from([0x41, 0])))
})
test('atomic writes check external changes, including disappearance, before rename', async (t) => {
  const { root } = await scratch(t)
  const path = join(root, '中文.md')
  assert.equal(await atomicWrite(path, 'first', null), true)
  const first = await fileStamp(path)
  await writeFile(path, 'external')
  assert.equal(await atomicWrite(path, 'local', first), false)
  assert.equal(await readFile(path, 'utf8'), 'external')
  await rm(path)
  assert.equal(await atomicWrite(path, 'local', first), false)
  assert.deepEqual(
    (await readdir(root)).filter((n) => n.endsWith('.tmp')),
    [],
  )
})
test('a save conflict can be resolved by saving a separate copy', async (t) => {
  const { root, w } = await scratch(t)
  const file = join(root, 'note.md'),
    other = join(root, 'copy.md')
  await writeFile(file, '\uFEFF# before\r\n')
  const doc = await w.open(file)
  assert.equal((await w.open(file)).id, doc.id)
  await writeFile(file, 'outside')
  assert.equal(await w.changed(doc.id), true)
  assert.equal(await w.save(doc.id, 'local\n', null), 'conflict')
  await w.save(doc.id, 'local\n', other)
  assert.equal(await readFile(file, 'utf8'), 'outside')
  assert.equal(await readFile(other, 'utf8'), '\uFEFFlocal\r\n')
  assert.equal(await w.changed(doc.id), false)
  const another = await w.open(file)
  await assert.rejects(w.save(another.id, 'oops', other))
  await assert.rejects(readDoc(join(root, 'test.exe')))
  await assert.rejects(w.save(another.id, 'oops', join(root, 'test.js')))
})
test('recovery keeps a draft and the original disk version independently', async (t) => {
  const { root, w } = await scratch(t)
  const path = join(root, 'file.md')
  await writeFile(path, 'original')
  const doc = await w.open(path)
  await Promise.all([w.backup(doc.id, 'first'), w.backup(doc.id, 'latest')])
  await writeFile(path, 'external')
  const restart = new Workspace(w.root)
  await restart.init()
  const records = await restart.recover()
  assert.equal(records.length, 1)
  assert.equal(records[0].text, 'latest')
  assert.equal(records[0].recovered, true)
  assert.equal(await restart.save(doc.id, 'latest', null), 'conflict')
  assert.equal(await readFile(path, 'utf8'), 'external')
  await restart.forget(doc.id)
  assert.equal((await restart.recover()).length, 0)
})
test('untitled drafts can be cleared without racing pending writes', async (t) => {
  const { w } = await scratch(t)
  const doc = w.create()
  assert.equal(suggestedFile(doc, '# 项目 / WIP: 示例'), '项目  WIP 示例.md')
  await Promise.all([w.backup(doc.id, 'draft'), w.forget(doc.id)])
  await w.flush()
  assert.deepEqual(await readdir(w.drafts), [])
})
test('folder scope, sort order and image confinement', async (t) => {
  const { w, root } = await scratch(t)
  const dir = join(root, 'project')
  await mkdir(dir)
  await mkdir(join(dir, 'assets'))
  await Promise.all(
    ['10.md', '2.md', 'test.txt', 'hidden.js', '.ignore.md'].map((p) => writeFile(join(dir, p), 'demo')),
  )
  assert.deepEqual(
    (await listFiles(dir)).map((x) => x.name),
    ['assets', '2.md', '10.md', 'test.txt'],
  )
  assert.equal(w.canList(dir), false)
  w.folders.add(dir)
  assert.equal(w.canList(join(dir, 'assets')), true)
  assert.equal(w.canList(dir + '-copy'), false)
  for (const value of [
    '../private.png',
    '/root/test.png',
    'C:\\secrets\\a.jpg',
    '\\\\server\\a.jpg',
    'https://example.org/x',
    'file:///etc/passwd',
    'a\0.png',
  ]) {
    assert.throws(() => resolveChild(dir, value))
  }
  const image = new Uint8Array([137, 80, 78, 71])
  const raw = await saveImage(join(dir, '旅行 笔记 (1).md'), image, 'image/png')
  assert(!raw.includes('(') && !raw.includes(' '))
  const url = new URL(mediaUrl('123', raw))
  const { data, mime } = await readImage(dir, url.searchParams.get('path')!)
  assert.deepEqual([...data], [...image])
  assert.equal(mime, 'image/png')
  assert.equal(mediaUrl('123', 'https://example.org/image.png'), '')
  await assert.rejects(readImage(dir, '2.md'))
  await assert.rejects(saveImage(join(dir, 'demo.md'), image, 'application/javascript'))
  const linked = join(dir, 'outside')
  await symlink(w.root, linked, process.platform === 'win32' ? 'junction' : 'dir')
  await writeFile(join(w.root, 'data.png'), 'not public')
  await assert.rejects(checkedChild(dir, 'outside/data.png'))
  assert.equal(basename(resolve(dir, '2.md')), '2.md')
})
test('settings survive restart with reasonable bounds', async (t) => {
  const { w } = await scratch(t)
  const p = cleanPrefs({ ...defaults, size: 120, width: 1, sideWidth: 999, lineHeight: NaN })
  assert.deepEqual([p.size, p.width, p.sideWidth, p.lineHeight], [32, 520, 460, defaults.lineHeight])
  w.settings.prefs = p
  for (let i = 0; i < 18; i++) w.recent(i + '.md')
  w.recent('5.md')
  await w.persist()
  const other = new Workspace(w.root)
  await other.init()
  assert.equal(other.settings.prefs.size, 32)
  assert.equal(other.settings.recent[0], '5.md')
  assert.equal(other.settings.recent.length, 16)
})
