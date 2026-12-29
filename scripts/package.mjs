// Pure JS x64 packager. Both targets can be created on Windows or Linux.
import { readFile, writeFile, copyFile, mkdir, readdir, rename, unlink, cp, rm } from 'node:fs/promises'
import { createWriteStream } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'
import { pipeline } from 'node:stream/promises'
import { createPackage } from '@electron/asar'
import { downloadArtifact } from '@electron/get'
import { extract } from '@electron-internal/extract-zip'
import { ZipFile } from 'yazl'
import { NtExecutable, NtExecutableResource, Resource, Data } from 'resedit'
import { debian } from './linux.mjs'

process.chdir(fileURLToPath(new URL('..', import.meta.url)))
const readJSON = async (path) => JSON.parse(await readFile(path, 'utf8'))
const pkg = await readJSON('package.json')
const electronVersion = (await readJSON('node_modules/electron/package.json')).version
const checksums = await readJSON('node_modules/electron/checksums.json')
const version = pkg.version
const wanted = process.argv.slice(2)
const platforms = wanted.length ? wanted : ['win32', 'linux']
if (platforms.some((p) => p !== 'win32' && p !== 'linux'))
  throw new Error('Use npm run pack -- win32 or npm run pack -- linux')
const out = resolve('release'),
  stage = join(out, '.stage')
await mkdir(out, { recursive: true })
// Only rebuild the fixed private staging directory. Do not remove previous releases.
await rm(stage, { recursive: true, force: true })
await mkdir(stage, { recursive: true })
const appDir = join(stage, 'app')
await mkdir(appDir)
await cp('dist', join(appDir, 'dist'), { recursive: true })
await writeFile(
  join(appDir, 'package.json'),
  JSON.stringify({
    name: pkg.name,
    version,
    productName: pkg.productName,
    main: pkg.main,
    license: pkg.license,
  }),
)
const archive = join(stage, 'app.asar')
await createPackage(appDir, archive)
async function brandWindows(filename) {
  const exe = NtExecutable.from(await readFile(filename), { ignoreCert: true })
  const resources = NtExecutableResource.from(exe)
  const icon = Data.IconFile.from(await readFile('dist/icon.ico'))
  const group = Resource.IconGroupEntry.fromEntries(resources.entries)[0]
  Resource.IconGroupEntry.replaceIconsForResource(
    resources.entries,
    group.id,
    group.lang,
    icon.icons.map((i) => i.data),
  )
  const info = Resource.VersionInfo.fromEntries(resources.entries)[0]
  const [a, b, c] = version.split('.').map(Number)
  info.setFileVersion(a, b, c, 0, 1033)
  info.setProductVersion(a, b, c, 0, 1033)
  info.setStringValues(
    { lang: 1033, codepage: 1200 },
    {
      FileDescription: 'OpenLilt',
      ProductName: 'OpenLilt',
      InternalName: 'OpenLilt',
      OriginalFilename: 'OpenLilt.exe',
      CompanyName: 'OpenLilt contributors',
      LegalCopyright: 'Copyright 2026 OpenLilt contributors',
    },
  )
  info.outputToResourceEntries(resources.entries)
  resources.outputResource(exe)
  await writeFile(filename, Buffer.from(exe.generate()))
}
async function windowsZip(folder, files, output) {
  const zip = new ZipFile()
  const writing = pipeline(zip.outputStream, createWriteStream(output))
  for (const name of files) zip.addFile(join(folder, name), 'OpenLilt/' + name)
  zip.end()
  await writing
}
async function contents(dir, prefix = '') {
  const files = []
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (entry.isDirectory())
      files.push(...(await contents(join(dir, entry.name), prefix + entry.name + '/')))
    else if (entry.isFile()) files.push(prefix + entry.name)
    else throw new Error('Unexpected entry ' + entry.name)
  }
  return files.sort()
}
for (const platform of platforms) {
  const win = platform === 'win32'
  console.log('Packaging', platform, 'x64 with Electron', electronVersion)
  const zip = await downloadArtifact({
    version: electronVersion,
    platform,
    arch: 'x64',
    artifactName: 'electron',
    checksums,
    cacheRoot: process.env.electron_config_cache,
  })
  const digest = createHash('sha256')
    .update(await readFile(zip))
    .digest('hex')
  if (checksums[`electron-v${electronVersion}-${platform}-x64.zip`] !== digest)
    throw new Error('Runtime checksum mismatch')
  const folder = join(stage, platform)
  await mkdir(folder)
  await extract(zip, { dir: folder })
  await unlink(join(folder, 'resources/default_app.asar'))
  await copyFile(archive, join(folder, 'resources/app.asar'))
  await rename(join(folder, 'LICENSE'), join(folder, 'LICENSE.electron.txt'))
  await copyFile('LICENSE', join(folder, 'LICENSE.OpenLilt.txt'))
  await copyFile('dist/ui/notices.txt', join(folder, 'THIRD-PARTY-NOTICES.txt'))
  await rename(
    join(folder, win ? 'electron.exe' : 'electron'),
    join(folder, win ? 'OpenLilt.exe' : 'openlilt'),
  )
  if (win) await brandWindows(join(folder, 'OpenLilt.exe'))
  const name = win ? `OpenLilt-${version}-windows-x64.zip` : `openlilt_${version}_amd64.deb`
  const dest = join(out, name)
  const files = await contents(folder)
  if (win) await windowsZip(folder, files, dest)
  else await debian(folder, files, stage, dest, version)
  const hash = createHash('sha256')
    .update(await readFile(dest))
    .digest('hex')
  await writeFile(dest + '.sha256', hash + '  ' + name + '\n')
  console.log(hash, name)
}
