import { createHash, randomUUID } from 'node:crypto'
import {
  readFile,
  open,
  realpath,
  stat,
  rename,
  unlink,
  mkdir,
  readdir,
  writeFile,
  lstat,
} from 'node:fs/promises'
import { extname, basename, dirname, join, relative, isAbsolute, resolve, sep } from 'node:path'
import type { DocInfo, OpenDoc } from '../src/types.ts'

export const extensions = ['md', 'markdown', 'mdown', 'mkd', 'mkdn', 'mdx', 'txt', 'mdwn', 'qmd']
export const allowedText = (file: string) => extensions.includes(extname(file).slice(1).toLowerCase())
export const imageTypes: Record<string, string> = {
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.avif': 'image/avif',
  '.bmp': 'image/bmp',
}
export const extensionFor = (mime: string) =>
  Object.keys(imageTypes).find((ext) => imageTypes[ext] === mime)
export const sizeLimit = 16 * 1024 * 1024
export function inside(root: string, target: string) {
  const part = relative(root, target)
  return !isAbsolute(part) && part !== '..' && !part.startsWith('..' + sep)
}
export function resolveChild(root: string, value: string) {
  if (!value || /^([\\/]|[a-z][a-z0-9+.-]*:)/i.test(value) || /[\0\r\n]/.test(value))
    throw new Error('只支持文档目录下的相对路径')
  const file = resolve(root, value)
  if (!inside(root, file)) throw new Error('路径在文档目录之外')
  return file
}
export async function checkedChild(root: string, value: string) {
  root = await realpath(root)
  const file = resolveChild(root, value)
  const actual = await realpath(file)
  if (!inside(root, actual)) throw new Error('链接指向了目录外的文件')
  return actual
}
export const digest = (data: Uint8Array) => createHash('sha256').update(data).digest('hex')
export function decode(data: Buffer) {
  if (data.includes(0)) throw new Error('请打开 UTF-8 文本文件，文件包含二进制或 UTF-16 数据')
  let text: string
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(data)
  } catch {
    throw new Error('文件无法按 UTF-8 解码。为避免保存时乱码，请先转换编码。')
  }
  const bom = data[0] === 239 && data[1] === 187 && data[2] === 191
  const first = text.match(/\r\n|\r|\n/)?.[0]
  const eol: DocInfo['eol'] = first === '\r\n' ? 'CRLF' : first === '\r' ? 'CR' : 'LF'
  return { text: text.replace(/\r\n?/g, '\n'), eol, bom }
}
export function encode(text: string, info: Pick<DocInfo, 'eol' | 'bom'>) {
  const eol = info.eol === 'CRLF' ? '\r\n' : info.eol === 'CR' ? '\r' : '\n'
  const buffer = Buffer.from((info.bom ? '\uFEFF' : '') + text.replace(/\r\n?|\n/g, eol))
  if (buffer.length > sizeLimit) throw new Error('文档超过 16 MiB，请拆分后保存')
  return buffer
}
async function readLimited(file: string, limit = sizeLimit) {
  const meta = await stat(file)
  if (!meta.isFile() || meta.size > limit)
    throw new Error(`文件不是普通文件或超过 ${limit / 1048576} MiB`)
  return readFile(file)
}
export async function readDoc(path: string, id: string = randomUUID()) {
  if (!allowedText(path)) throw new Error('请选择 Markdown 或纯文本文件')
  path = await realpath(path)
  if (!allowedText(path)) throw new Error('目标不是支持的文档')
  const bytes = await readLimited(path)
  const doc: OpenDoc = { id, name: basename(path), path, ...decode(bytes) }
  return { doc, stamp: digest(bytes) }
}
export async function fileStamp(file: string) {
  try {
    return digest(await readLimited(file))
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
    throw error
  }
}
// Write beside the destination so rename stays on the same volume. A failed save
// leaves the old file in place. Check for competing edits just before replacement.
export async function atomicWrite(file: string, bytes: string | Uint8Array, expected?: string | null) {
  const temp = join(dirname(file), '.openlilt-' + randomUUID() + '.tmp')
  let mode = 0o600
  try {
    const old = await lstat(file)
    if (!old.isFile()) throw new Error('不能替换符号链接或目录')
    mode = old.mode & 0o777
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e
  }
  const handle = await open(temp, 'wx', mode)
  try {
    try {
      await handle.writeFile(bytes)
      await handle.sync()
    } finally {
      await handle.close()
    }
    if (expected !== undefined && (await fileStamp(file)) !== expected) return false
    await rename(temp, file)
    return true
  } finally {
    await unlink(temp).catch(() => {})
  }
}
export async function listFiles(dir: string) {
  const entries = await readdir(dir, { withFileTypes: true })
  return entries
    .filter(
      (item) =>
        !item.name.startsWith('.') &&
        item.name !== 'node_modules' &&
        (item.isDirectory() || (item.isFile() && allowedText(item.name))),
    )
    .map((item) => ({ name: item.name, path: join(dir, item.name), dir: item.isDirectory() }))
    .sort(
      (a, b) =>
        Number(b.dir) - Number(a.dir) || a.name.localeCompare(b.name, 'zh-CN', { numeric: true }),
    )
}
export async function readImage(root: string, ref: string) {
  const file = await checkedChild(root, ref)
  const mime = imageTypes[extname(file).toLowerCase()]
  if (!mime) throw new Error('不支持此图片格式')
  return { data: await readLimited(file, 32 * 1024 * 1024), mime }
}
export async function saveImage(doc: string, bytes: Uint8Array, mime: string) {
  const ext = extensionFor(mime)
  if (!ext || bytes.length === 0 || bytes.length > 32 * 1024 * 1024)
    throw new Error('仅支持 32 MiB 以内的图片')
  const folder = basename(doc, extname(doc)) + '.assets'
  const base = await realpath(dirname(doc))
  const dir = join(base, folder)
  await mkdir(dir, { recursive: true })
  if (!inside(base, await realpath(dir))) throw new Error('图片目录指向了文档目录之外')
  const filename = 'img-' + new Date().toISOString().slice(0, 10) + '-' + randomUUID().slice(0, 8) + ext
  await writeFile(join(dir, filename), bytes, { flag: 'wx' })
  return encodeURIComponent(folder).replaceAll('(', '%28').replaceAll(')', '%29') + '/' + filename
}
