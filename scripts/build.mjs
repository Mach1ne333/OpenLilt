import { build } from 'esbuild'
import { readFile, writeFile, copyFile, mkdir, readdir, rm } from 'node:fs/promises'
import { resolve } from 'node:path'
import sharp from 'sharp'
import pngToIco from 'png-to-ico'
import { collectNotices } from './notices.mjs'
import { lake } from './art.mjs'
import { fileURLToPath } from 'node:url'

process.chdir(fileURLToPath(new URL('..', import.meta.url)))
const out = 'dist/ui'
await mkdir(out, { recursive: true })
await mkdir('dist/example', { recursive: true })
for (const name of await readdir(out)) {
  if (/^chunk-[\w-]+\.js$/.test(name)) await rm(resolve(out, name))
}
await Promise.all([
  build({
    entryPoints: ['desktop/main.ts', 'desktop/preload.ts'],
    outdir: 'dist',
    outExtension: { '.js': '.cjs' },
    bundle: true,
    platform: 'node',
    target: 'node24',
    format: 'cjs',
    external: ['electron'],
  }),
  build({
    entryPoints: ['src/app.tsx'],
    outdir: out,
    entryNames: 'app',
    chunkNames: 'chunk-[hash]',
    platform: 'browser',
    target: 'chrome140',
    bundle: true,
    format: 'esm',
    splitting: true,
    minify: true,
    legalComments: 'eof',
    define: { 'process.env.NODE_ENV': '"production"' },
  }),
  copyFile('LICENSE', out + '/license.txt'),
  collectNotices().then((text) => writeFile(out + '/notices.txt', text)),
  copyFile('src/index.html', out + '/index.html'),
  copyFile('assets/山间手记.md', 'dist/example/山间手记.md'),
  lake('dist/example/pine-lake.png'),
  sharp('assets/icon.svg', { density: 180 })
    .resize(512)
    .png()
    .toFile(out + '/icon.png'),
])
const pngs = await Promise.all(
  [16, 24, 32, 48, 64, 128, 256].map((size) =>
    sharp(out + '/icon.png')
      .resize(size)
      .png()
      .toBuffer(),
  ),
)
await writeFile('dist/icon.ico', await pngToIco(pngs))
const css = await Promise.all(
  ['app', 'editor', 'panels'].map((name) => readFile('src/' + name + '.css', 'utf8')),
)
await writeFile(out + '/app.css', css.join('\n'))
const katexRoot = 'node_modules/katex/dist/'
let math = await readFile(katexRoot + 'katex.min.css', 'utf8')
for (const match of math.matchAll(/src:url\((fonts\/[^)]+\.woff2)\)[^}]+/g)) {
  const data = await readFile(katexRoot + match[1])
  math = math.replace(
    match[0],
    `src:url(data:font/woff2;base64,${data.toString('base64')}) format("woff2")`,
  )
}
await writeFile(out + '/reader.css', math + '\n' + (await readFile('src/reader.css', 'utf8')))
console.log('Built OpenLilt · dist/')
