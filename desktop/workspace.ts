import { mkdir, readdir, readFile, realpath, unlink, copyFile } from 'node:fs/promises'
import { constants } from 'node:fs'
import { join, basename, dirname, extname } from 'node:path'
import { randomUUID } from 'node:crypto'
import { readDoc, allowedText, atomicWrite, encode, digest, fileStamp, inside } from './files.ts'
import { defaults, type Preferences, type OpenDoc, type DocInfo } from '../src/types.ts'
export type RecordData = { info: DocInfo; stamp: string | null; contentStamp?: string }
type Draft = RecordData & { text: string }
type Settings = {
  prefs: Preferences
  recent: string[]
  folder: string | null
  paths: string[]
  active: string | null
  bounds?: { width: number; height: number; max: boolean }
}
export function cleanPrefs(input: Partial<Preferences>): Preferences {
  const p = { ...defaults, ...input }
  const number = (n: number, min: number, max: number, fallback: number) =>
    Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback
  return {
    theme: ['paper', 'pine', 'night', 'auto'].includes(p.theme) ? p.theme : defaults.theme,
    font: ['serif', 'mono', 'sans'].includes(p.font) ? p.font : 'sans',
    size: number(p.size, 12, 32, defaults.size),
    width: number(p.width, 520, 1500, defaults.width),
    lineHeight: number(p.lineHeight, 1.35, 2.4, defaults.lineHeight),
    paragraphs: p.paragraphs !== false,
    richPaste: p.richPaste !== false,
    autoSave: p.autoSave === true,
    restore: p.restore !== false,
    sidebar: ['outline', 'files', 'closed'].includes(p.sidebar) ? p.sidebar : defaults.sidebar,
    sideWidth: number(p.sideWidth, 170, 460, defaults.sideWidth),
    spell: p.spell === true,
    wrap: p.wrap !== false,
  }
}
const same = (a: string, b: string) =>
  process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b

export class Workspace {
  root: string
  drafts: string
  records = new Map<string, RecordData>()
  settings: Settings = { prefs: defaults, recent: [], folder: null, paths: [], active: null }
  folders = new Set<string>()
  warnings: string[] = []
  firstRun = true
  private pending = new Map<string, Promise<unknown>>()
  constructor(root: string) {
    this.root = root
    this.drafts = join(root, 'drafts')
  }
  async init() {
    await mkdir(this.drafts, { recursive: true })
    try {
      const data = JSON.parse(await readFile(join(this.root, 'session.json'), 'utf8'))
      this.settings = {
        ...this.settings,
        ...data,
        prefs: cleanPrefs(data.prefs),
        recent: Array.isArray(data.recent)
          ? data.recent.filter((s: unknown) => typeof s === 'string')
          : [],
        paths: Array.isArray(data.paths) ? data.paths.filter((s: unknown) => typeof s === 'string') : [],
      }
      this.firstRun = false
      if (this.settings.folder) this.folders.add(this.settings.folder)
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'ENOENT')
        this.warnings.push('上次的设置无法读取，已使用默认设置')
    }
  }
  // Serialize writes to each draft and the session file, including close/backup races.
  private queue(key: string, task: () => Promise<unknown>) {
    const next = (this.pending.get(key) ?? Promise.resolve()).catch(() => {}).then(task)
    this.pending.set(key, next)
    return next.finally(() => {
      if (this.pending.get(key) === next) this.pending.delete(key)
    })
  }
  async flush() {
    await Promise.allSettled(this.pending.values())
  }
  async persist() {
    await this.queue('session', () =>
      atomicWrite(join(this.root, 'session.json'), JSON.stringify(this.settings, null, 2)),
    )
  }
  recent(path: string) {
    this.settings.recent = [path, ...this.settings.recent.filter((p) => !same(path, p))].slice(0, 16)
  }
  canRead(path: string) {
    return this.settings.recent.includes(path) || this.canList(path)
  }
  canList(path: string) {
    return [...this.folders].some((root) => inside(root, path))
  }
  record(id: string) {
    const record = this.records.get(id)
    if (!record) throw new Error('文档已关闭')
    return record
  }
  byPath(path: string) {
    return [...this.records.values()].find((r) => r.info.path && same(r.info.path, path))
  }
  create(): OpenDoc {
    const names = new Set([...this.records.values()].map((r) => r.info.name))
    let name = '未命名.md'
    for (let n = 2; names.has(name); n++) name = '未命名 ' + n + '.md'
    const info: DocInfo = {
      id: randomUUID(),
      name,
      path: null,
      eol: process.platform === 'win32' ? 'CRLF' : 'LF',
      bom: false,
    }
    this.records.set(info.id, { info, stamp: null })
    return { ...info, text: '' }
  }
  async open(path: string, remember = true): Promise<OpenDoc> {
    const actual = await realpath(path)
    const old = this.byPath(actual)
    if (old) return { ...old.info, text: '' } // existing editor state remains authoritative
    const { doc, stamp } = await readDoc(actual)
    const { text, ...info } = doc
    const duplicate = this.byPath(actual)
    if (duplicate) return { ...duplicate.info, text: '' }
    this.records.set(doc.id, { info, stamp, contentStamp: digest(Buffer.from(text)) })
    if (remember) this.recent(actual)
    return doc
  }
  async reload(id: string) {
    const rec = this.record(id)
    if (!rec.info.path) throw new Error('未指定路径')
    const { doc, stamp } = await readDoc(rec.info.path, id)
    const { text, ...info } = doc
    this.records.set(id, { info, stamp, contentStamp: digest(Buffer.from(text)) })
    return doc
  }
  async changed(id: string) {
    const { info, stamp } = this.record(id)
    return !!info.path && (await fileStamp(info.path)) !== stamp
  }
  async save(id: string, text: string, target: string | null, force = false) {
    const rec = this.record(id)
    const path = target || rec.info.path
    if (!path || !allowedText(path)) throw new Error('请使用 .md、.markdown 或 .txt 等文本扩展名')
    const actual = join(await realpath(dirname(path)), basename(path))
    const other = this.byPath(actual)
    if (other && other.info.id !== id) throw new Error('这个文件已在另一个标签页中打开')
    const info = { ...rec.info, path: actual, name: basename(actual) }
    const data = encode(text, info)
    const check = rec.info.path && same(rec.info.path, actual) && !force ? rec.stamp : undefined
    const contentStamp = digest(Buffer.from(text))
    if (check && rec.contentStamp === contentStamp) {
      // A no-op save must not normalize mixed line endings or change mtime.
      if ((await fileStamp(actual)) !== check) return 'conflict' as const
      return info
    }
    if (!(await atomicWrite(actual, data, check))) return 'conflict' as const
    this.records.set(id, { info, stamp: digest(data), contentStamp })
    this.recent(actual)
    return info
  }
  async backup(id: string, text: string | null) {
    const rec = this.record(id)
    const dest = join(this.drafts, id + '.json')
    await this.queue(id, async () => {
      if (text === null) {
        try {
          await unlink(dest)
        } catch (e) {
          if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e
        }
      } else {
        await atomicWrite(dest, JSON.stringify({ ...rec, text }))
      }
    })
  }
  async recover() {
    const docs: OpenDoc[] = []
    for (const name of await readdir(this.drafts)) {
      if (!/^[\da-f-]{36}\.json$/i.test(name)) continue
      try {
        const draft: Draft = JSON.parse(await readFile(join(this.drafts, name), 'utf8'))
        if (draft.info.id + '.json' !== name || typeof draft.text !== 'string') throw new Error()
        const { info, stamp, text } = draft
        if (info.path && !allowedText(info.path)) throw new Error()
        this.records.set(info.id, { info, stamp })
        docs.push({ ...info, text, recovered: true })
      } catch {
        this.warnings.push('无法读取恢复副本 ' + name)
      }
    }
    return docs
  }
  async example(source: string) {
    const dir = join(this.root, 'example')
    await mkdir(dir, { recursive: true })
    for (const file of ['山间手记.md', 'pine-lake.png']) {
      try {
        await copyFile(join(source, file), join(dir, file), constants.COPYFILE_EXCL)
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e
      }
    }
    return this.open(join(dir, '山间手记.md'), false)
  }
  async forget(id: string) {
    await this.backup(id, null)
    this.records.delete(id)
  }
}
export function suggestedFile(info: DocInfo, text: string) {
  if (info.path) return info.path
  const heading = text
    .match(/^#\s+(.+)$/m)?.[1]
    ?.replace(/[\\/:*?"<>|\x00-\x1f]/g, '')
    .trim()
    .slice(0, 80)
  return heading ? heading + '.md' : info.name
}
export function exportPath(path: string, format: string) {
  return join(dirname(path), basename(path, extname(path)) + '.' + format)
}
