import { GFM, parser } from '@lezer/markdown'
import { dirname, join, relative, resolve, extname, sep } from 'node:path'
import { copyFile, lstat, mkdir, realpath, stat, readFile } from 'node:fs/promises'
import { constants } from 'node:fs'
import { imageTypes, checkedChild, resolveChild, inside, digest } from './files.ts'
import { liveSyntax } from '../src/markdown.ts'

const md = parser.configure([GFM, liveSyntax])
export function localImages(text: string) {
  const paths = new Set<string>()
  md.parse(text).iterate({
    enter(node) {
      if (node.name === 'FencedCode' || node.name === 'CodeBlock' || node.name === 'InlineCode')
        return false
      if (node.name !== 'Image') return
      const link = node.node.getChild('URL')
      if (!link) return false
      const raw = text.slice(link.from, link.to).replace(/^<|>$/g, '').split(/[?#]/)[0]
      let value = raw
      try {
        value = decodeURIComponent(raw)
      } catch {
        /* literal percent */
      }
      if (
        !value ||
        /[:\r\n\0]/.test(value) ||
        /^[\\/]/.test(value) ||
        !imageTypes[extname(value).toLowerCase()]
      )
        return false
      if (!value.split(/[\\/]/).some((part) => part === '..')) paths.add(value)
      return false
    },
  })
  return Array.from(paths)
}
type ImageCopy = { source: string; target: string; ref: string; size: number }
export async function imagePlan(original: string, destination: string, text: string) {
  const output = await realpath(dirname(destination))
  const sourceRoot = resolve(dirname(original))
  const plan: ImageCopy[] = []
  if (!relative(output, sourceRoot)) return plan
  for (const ref of localImages(text)) {
    try {
      const source = await checkedChild(sourceRoot, ref)
      const target = resolveChild(output, ref)
      const meta = await stat(source)
      if (!meta.isFile() || !imageTypes[extname(source).toLowerCase()] || meta.size > 32 * 1024 * 1024)
        continue
      if (!plan.some((p) => p.target === target)) plan.push({ source, target, ref, size: meta.size })
    } catch {
      /* Non-local or missing images are left as written. */
    }
  }
  return plan
}
// Never overwrite an unrelated image when saving under a new name. Each
// directory is checked before walking into it, including preexisting links.
export async function copyImages(destination: string, plan: ImageCopy[]) {
  const root = await realpath(dirname(destination))
  const pending: ImageCopy[] = []
  for (const item of plan) {
    if (!inside(root, item.target)) throw new Error('图片路径超出目标目录')
    let dir = root
    for (const part of relative(root, dirname(item.target)).split(sep).filter(Boolean)) {
      dir = join(dir, part)
      try {
        await mkdir(dir)
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e
      }
      if (!(await lstat(dir)).isDirectory() || !inside(root, await realpath(dir)))
        throw new Error('不能写入指向其他目录的链接')
    }
    try {
      const old = await lstat(item.target)
      if (
        !old.isFile() ||
        old.size !== item.size ||
        digest(await readFile(item.source)) !== digest(await readFile(item.target))
      ) {
        throw new Error('目标目录已有不同的同名图片「' + item.ref + '」，请另选目录或选择仅保存文档')
      }
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') pending.push(item)
      else throw e
    }
  }
  for (const item of pending) await copyFile(item.source, item.target, constants.COPYFILE_EXCL)
}
