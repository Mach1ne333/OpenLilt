import test from 'node:test'
import assert from 'node:assert/strict'
import { realpath, mkdtemp, writeFile, readFile, mkdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { localImages, imagePlan, copyImages } from '../desktop/images.ts'
import { Workspace } from '../desktop/workspace.ts'
import { parseTSV } from '../src/tsv.ts'
test('only referenced local images are copied, leaving links and code untouched', async (t) => {
  const root = await realpath(await mkdtemp(join(tmpdir(), 'openlilt-test-')))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(join(root, 'a', 'img'), { recursive: true })
  await mkdir(join(root, 'b'))
  const from = join(root, 'a', 'note.md')
  const to = join(root, 'b', 'copy.md')
  const source = join(root, 'a', 'img', '图 1.png')
  const dest = join(root, 'b', 'img', '图 1.png')
  await writeFile(source, 'image bytes')
  const text =
    '![one](img/图%201.png)\n\n![duplicate](img/图%201.png)\n\n`![code](skip.png)`\n\n![outside](../skip.png)\n\n![remote](https://example.com/out.png)'
  assert.deepEqual(localImages(text), ['img/图 1.png'])
  const plan = await imagePlan(from, to, text)
  assert.equal(plan.length, 1)
  await copyImages(to, plan)
  assert.equal(await readFile(dest, 'utf8'), 'image bytes')
  await copyImages(to, plan)
  await writeFile(dest, 'original file')
  await assert.rejects(copyImages(to, plan))
  assert.equal(await readFile(dest, 'utf8'), 'original file')
})
test('manual save without edits preserves mixed EOL bytes, while still detecting conflicts', async (t) => {
  const root = await realpath(await mkdtemp(join(tmpdir(), 'openlilt-eol-')))
  t.after(() => rm(root, { recursive: true, force: true }))
  const w = new Workspace(root)
  await w.init()
  const path = join(root, 'mixed.md')
  const raw = '\uFEFF# A\r\n\nB\rC\n'
  await writeFile(path, raw)
  const doc = await w.open(path)
  await w.save(doc.id, doc.text, null)
  assert.equal(await readFile(path, 'utf8'), raw)
  await writeFile(path, 'external')
  assert.equal(await w.save(doc.id, doc.text, null), 'conflict')
})
test('TSV paste accepts rectangular ranges and ignores indented source', () => {
  assert.deepEqual(parseTSV('A\tB\r\n1\t2\r\n')?.cells, [
    ['A', 'B'],
    ['1', '2'],
  ])
  assert.equal(parseTSV('\tpass\n\treturn\n'), null)
  assert.equal(parseTSV('a\tb\nc\td\te'), null)
  assert.equal(parseTSV('plain text'), null)
})
