import { createGzip } from 'node:zlib'
import { createReadStream, createWriteStream } from 'node:fs'
import { writeFile, stat, readFile } from 'node:fs/promises'
import { join, basename } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { pack } from 'tar-stream'

const desktop = `[Desktop Entry]
Type=Application
Name=OpenLilt
Name[zh_CN]=OpenLilt
Comment=Edit local Markdown files
Comment[zh_CN]=编辑本地 Markdown 文档
Exec=/opt/OpenLilt/openlilt %F
Icon=openlilt
Terminal=false
Categories=Office;TextEditor;Utility;
StartupWMClass=OpenLilt
MimeType=text/markdown;text/x-markdown;text/plain;
`
async function compressedTar(filename, entries) {
  const tar = pack()
  const done = pipeline(tar, createGzip({ level: 6 }), createWriteStream(filename))
  for (const entry of entries) {
    const { name, file, data, mode = 0o644, linkname } = entry
    const size = file ? (await stat(file)).size : Buffer.byteLength(data || '')
    const info = {
      name,
      mode,
      size,
      uid: 0,
      gid: 0,
      uname: 'root',
      gname: 'root',
      mtime: new Date(0),
      ...(linkname ? { linkname, type: 'symlink' } : {}),
    }
    if (file) await pipeline(createReadStream(file), tar.entry(info))
    else
      await new Promise((resolve, reject) =>
        tar.entry(info, data || '', (err) => (err ? reject(err) : resolve())),
      )
  }
  tar.finalize()
  await done
}
function arMember(name, bytes) {
  const pad = (s, n) => String(s).padEnd(n)
  const hdr =
    pad(name + '/', 16) +
    pad(0, 12) +
    pad(0, 6) +
    pad(0, 6) +
    pad('100644', 8) +
    pad(bytes.length, 10) +
    '\x60\n'
  return Buffer.concat([Buffer.from(hdr), bytes, Buffer.from(bytes.length % 2 ? '\n' : '')])
}
export async function debian(folder, files, work, output, version) {
  const data = join(work, 'data.tar.gz'),
    control = join(work, 'control.tar.gz')
  const executable = ['openlilt', 'chrome_crashpad_handler']
  const entries = files.map((name) => ({
    file: join(folder, name),
    name: './opt/OpenLilt/' + name,
    mode: name === 'chrome-sandbox' ? 0o4755 : executable.includes(name) ? 0o755 : 0o644,
  }))
  const size = Math.ceil(
    (await Promise.all(entries.map((e) => stat(e.file)))).reduce((n, f) => n + f.size, 0) / 1024,
  )
  entries.push(
    { name: './usr/share/applications/openlilt.desktop', data: desktop },
    { name: './usr/share/icons/hicolor/512x512/apps/openlilt.png', file: 'dist/ui/icon.png' },
    { name: './usr/share/doc/openlilt/copyright', file: 'LICENSE' },
    { name: './usr/bin/openlilt', mode: 0o777, linkname: '/opt/OpenLilt/openlilt' },
  )
  await compressedTar(data, entries)
  const meta = `Package: openlilt
Version: ${version}
Architecture: amd64
Maintainer: OpenLilt contributors <69845961+Mach1ne333@users.noreply.github.com>
Homepage: https://github.com/Mach1ne333/OpenLilt
Section: editors
Priority: optional
Installed-Size: ${size}
Depends: libc6 (>= 2.31), libgtk-3-0 | libgtk-3-0t64, libnss3, libnspr4, libxss1, libxtst6, libasound2 | libasound2t64, libgbm1, libdrm2, libcups2 | libcups2t64, libatk-bridge2.0-0 | libatk-bridge2.0-0t64, libxkbcommon0, libx11-xcb1, libxcomposite1, libxdamage1, libxfixes3, libxrandr2, libdbus-1-3, xdg-utils
Recommends: fonts-noto-cjk
Description: Local-first Markdown editor
 Single-pane live editing, source mode, tables, TeX, and offline export.
`
  await compressedTar(control, [{ name: './control', data: meta }])
  await writeFile(
    output,
    Buffer.concat([
      Buffer.from('!<arch>\n'),
      arMember('debian-binary', Buffer.from('2.0\n')),
      arMember(basename(control), await readFile(control)),
      arMember(basename(data), await readFile(data)),
    ]),
  )
}
