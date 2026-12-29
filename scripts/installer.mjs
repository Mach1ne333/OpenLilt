// Compile an optional per-user NSIS installer from the exact portable files.
import { execFileSync } from 'node:child_process'
import { readFile, readdir, writeFile } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'

process.chdir(fileURLToPath(new URL('..', import.meta.url)))
const stage = resolve('release/.stage')
const source = join(stage, 'win32')
const version = JSON.parse(await readFile('package.json', 'utf8')).version
const name = `OpenLilt-${version}-setup-x64.exe`
const path = resolve('release', name)
const list = []
async function inventory(base, part = '') {
  for (const entry of await readdir(base, { withFileTypes: true })) {
    if (!/^[\w. -]+$/.test(entry.name)) throw new Error('Unexpected filename ' + entry.name)
    const sub = part + '\\' + entry.name
    if (entry.isDirectory()) {
      await inventory(join(base, entry.name), sub)
      list.push(`RMDir "$INSTDIR${sub}"`)
    } else if (entry.isFile()) list.push(`Delete "$INSTDIR${sub}"`)
  }
}
await inventory(source)
await writeFile(join(stage, 'uninstall-files.nsh'), list.join('\n') + '\n')
const tool = process.env.MAKENSIS || 'makensis'
const flag = process.platform === 'win32' ? '/' : '-'
execFileSync(
  tool,
  [
    flag + 'V2',
    flag + 'INPUTCHARSET',
    'UTF8',
    flag + 'DVERSION=' + version,
    flag + 'DOUTFILE=' + path,
    flag + 'DSTAGE=' + stage,
    resolve('scripts/windows.nsi'),
  ],
  { stdio: 'inherit' },
)
const hash = createHash('sha256')
  .update(await readFile(path))
  .digest('hex')
await writeFile(path + '.sha256', hash + '  ' + name + '\n')
console.log(hash, name)
