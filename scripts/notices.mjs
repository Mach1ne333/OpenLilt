import { readFile, readdir } from 'node:fs/promises'
import { join } from 'node:path'

// Include the full license files, including alternate licenses and bundled notices.
export async function collectNotices() {
  const { packages } = JSON.parse(await readFile('package-lock.json', 'utf8'))
  const notices = [
    'OpenLilt ' + packages[''].version + ' · Third-party notices',
    'Source: https://github.com/Mach1ne333/OpenLilt',
    'The application directory also contains LICENSE.electron.txt and LICENSES.chromium.html.',
  ]
  for (const [path, meta] of Object.entries(packages)) {
    if (!path || meta.dev) continue
    const files = (await readdir(path))
      .filter((name) => /^(licen[cs]e|copying|notice)([.-]|$)/i.test(name))
      .sort()
    if (!files.some((name) => /^(licen[cs]e|copying)/i.test(name))) {
      throw new Error('No license file for ' + path)
    }
    notices.push(
      '='.repeat(72),
      path.split('node_modules/').pop() + ' ' + meta.version + ' · ' + meta.license,
    )
    for (const file of files) {
      notices.push(await readFile(join(path, file), 'utf8'))
    }
  }
  return notices.join('\n\n') + '\n'
}
