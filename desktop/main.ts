import { app, BrowserWindow, dialog, ipcMain, Menu, protocol, session, shell } from 'electron'
import { readFile, realpath, stat } from 'node:fs/promises'
import { join, extname, dirname, resolve, isAbsolute } from 'node:path'
import { imagePlan, copyImages } from './images'
import { Workspace, suggestedFile, exportPath } from './workspace'
import {
  allowedText,
  atomicWrite,
  checkedChild,
  extensions,
  imageTypes,
  readImage,
  saveImage,
} from './files'
import type { Bridge, HostEvent, OpenDoc, Startup } from '../src/types'

const ui = 'openlilt://app/'
const root = join(__dirname, 'ui')
const examples = join(__dirname, 'example')
const filters = [{ name: 'Markdown 与文本', extensions }]
const argvFiles = (argv: string[], base = process.cwd()) =>
  argv
    .slice(process.defaultApp ? 2 : 1)
    .filter((s) => !s.startsWith('-') && allowedText(s))
    .map((s) => (isAbsolute(s) ? s : resolve(base, s)))
app.setName('OpenLilt')
if (process.platform === 'linux') app.setDesktopName('openlilt.desktop')
app.setAppUserModelId('org.openlilt.editor')
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'openlilt',
    privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true },
  },
])
const workspace = new Workspace(app.getPath('userData'))
let win: BrowserWindow
let exiting = false
let starting = true
let waiting = argvFiles(process.argv)
const send = (event: HostEvent) => {
  if (win && !win.isDestroyed()) win.webContents.send('openlilt:host', event)
}
const notifyRecent = () => send({ kind: 'recent', paths: workspace.settings.recent })
const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e))
const onError = (e: unknown) => send({ kind: 'error', message: errorText(e) })
async function openMany(paths: string[], sessionRestore = false) {
  const docs: OpenDoc[] = []
  for (const file of paths) {
    try {
      const doc = await workspace.open(file, !sessionRestore)
      if (!docs.some((d) => d.id === doc.id)) docs.push(doc)
    } catch (e) {
      if (starting) workspace.warnings.push(`${file} 无法打开，${errorText(e)}`)
      else onError(e)
    }
  }
  if (!starting) notifyRecent()
  return docs
}
async function boot(): Promise<Startup> {
  const settings = workspace.settings
  const docs = await workspace.recover()
  const append = (doc: OpenDoc) => {
    if (!docs.some((d) => d.id === doc.id)) docs.push(doc)
  }
  if (settings.prefs.restore) (await openMany(settings.paths, true)).forEach(append)
  let active = docs.find((doc) => doc.recovered)?.path ?? settings.active
  if (!docs.length && !waiting.length && workspace.firstRun) append(await workspace.example(examples))
  while (waiting.length) {
    const requested = await openMany(waiting.splice(0))
    requested.forEach(append)
    if (requested.length) active = requested.at(-1)!.path
  }
  if (!docs.length) append(workspace.create())
  starting = false
  return {
    docs,
    prefs: settings.prefs,
    folder: settings.folder,
    active,
    recent: settings.recent,
    version: app.getVersion(),
    warnings: workspace.warnings,
  }
}
const types: Record<string, string> = {
  '.txt': 'text/plain; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.woff2': 'font/woff2',
  ...imageTypes,
}
const securityPolicy =
  "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
function response(bytes: Buffer, mime: string, media = false) {
  return new Response(new Uint8Array(bytes), {
    headers: {
      'Content-Type': mime,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-store',
      'Content-Security-Policy': media
        ? "default-src 'none'; style-src 'unsafe-inline'; sandbox"
        : securityPolicy,
    },
  })
}
async function localResource(request: Request): Promise<Response> {
  try {
    const url = new URL(request.url)
    if (url.host !== 'app' || request.method !== 'GET') throw new Error()
    if (url.pathname.startsWith('/media/')) {
      const path = workspace.record(url.pathname.slice(7)).info.path
      if (!path) throw new Error()
      const ref = url.searchParams.get('path') || ''
      const { data, mime } = await readImage(dirname(path), ref)
      return response(data, mime, true)
    }
    const name = url.pathname === '/' ? 'index.html' : url.pathname.slice(1)
    if (!/^[\w.-]+$/.test(name) || !types[extname(name)]) throw new Error()
    return response(await readFile(join(root, name)), types[extname(name)])
  } catch {
    return new Response('Not available', { status: 404 })
  }
}
function handle<K extends Exclude<keyof Bridge, 'onEvent' | 'drop'>>(name: K, listener: Bridge[K]) {
  ipcMain.handle('openlilt:' + name, (e, ...args) => {
    if (!e.senderFrame || e.senderFrame !== win.webContents.mainFrame || e.senderFrame.url !== ui)
      throw new Error('无效的调用来源')
    return (listener as (...args: unknown[]) => unknown)(...args)
  })
}
function register() {
  handle('start', boot)
  handle('create', async () => workspace.create())
  handle('example', () => workspace.example(examples))
  handle('open', async (path) => {
    if (path) {
      const resolved = await realpath(path)
      if (!workspace.canRead(resolved)) throw new Error('请通过文件选择器打开此路径')
      return openMany([resolved])
    }
    const { filePaths } = await dialog.showOpenDialog(win, {
      title: '打开 Markdown',
      filters,
      properties: ['openFile', 'multiSelections'],
    })
    return openMany(filePaths)
  })
  ipcMain.handle('openlilt:drop', async (e, paths: string[]) => {
    if (e.senderFrame !== win.webContents.mainFrame || e.senderFrame?.url !== ui)
      throw new Error('无效的调用来源')
    const files: string[] = []
    for (const path of paths) {
      if (!path || !isAbsolute(path)) continue
      if ((await stat(path)).isDirectory()) {
        const folder = await realpath(path)
        workspace.folders.add(folder)
        send({ kind: 'folder', folder })
      } else if (allowedText(path)) files.push(path)
    }
    return openMany(files)
  })
  handle('folder', async () => {
    const { filePaths } = await dialog.showOpenDialog(win, {
      title: '打开文件夹',
      properties: ['openDirectory'],
    })
    if (!filePaths.length) return null
    const folder = await realpath(filePaths[0])
    workspace.folders.add(folder)
    return folder
  })
  handle('files', async (path) => {
    const dir = await realpath(path)
    if (!workspace.canList(dir)) throw new Error('请选择文件夹')
    const { listFiles } = await import('./files')
    return listFiles(dir)
  })
  handle('clearRecent', async () => {
    workspace.settings.recent = []
    notifyRecent()
    await workspace.persist()
  })
  handle('session', async (paths, active, prefs, folder) => {
    workspace.settings.paths = paths.filter((p) => workspace.byPath(p))
    workspace.settings.active = active
    workspace.settings.prefs = prefs
    workspace.settings.folder = folder && workspace.folders.has(folder) ? folder : null
    await workspace.persist()
  })
  handle('save', async (id, text, mode) => {
    const { info } = workspace.record(id)
    let target = info.path
    if (!target || mode === 'as') {
      if (mode === 'auto') return null
      const { filePath } = await dialog.showSaveDialog(win, {
        title: '保存 Markdown',
        defaultPath: suggestedFile(info, text),
        filters,
        properties: ['showOverwriteConfirmation', 'createDirectory'],
      })
      if (!filePath) return null
      target = extname(filePath) ? filePath : filePath + '.md'
      if (!allowedText(target)) throw new Error('请使用 Markdown 或纯文本扩展名')
      if (
        target !== filePath &&
        (await stat(target).then(
          () => true,
          () => false,
        ))
      ) {
        const answer = await dialog.showMessageBox(win, {
          type: 'warning',
          message: '文件已存在，确认覆盖？',
          detail: target,
          buttons: ['覆盖', '取消'],
          cancelId: 1,
          defaultId: 1,
        })
        if (answer.response !== 0) return null
      }
      if (info.path && dirname(info.path) !== dirname(target)) {
        const plan = await imagePlan(info.path, target, text)
        if (plan.length) {
          const choice = await dialog.showMessageBox(win, {
            type: 'question',
            message: '另存时一起复制图片？',
            detail:
              '发现 ' + plan.length + ' 张本地图片。复制后将保留相对路径，已有的不同图片不会被覆盖。',
            buttons: ['复制图片和文档', '仅保存文档', '取消'],
            cancelId: 2,
            defaultId: 0,
          })
          if (choice.response === 2) return null
          if (choice.response === 0) await copyImages(target, plan)
        }
      }
    }
    const saved = await workspace.save(id, text, target, mode === 'overwrite')
    notifyRecent()
    return saved
  })
  handle('changed', (id) => workspace.changed(id))
  handle('reload', (id) => workspace.reload(id))
  handle('forget', (id) => workspace.forget(id))
  handle('backup', (id, text) => workspace.backup(id, text))
  handle('reveal', async (id) => {
    const { info } = workspace.record(id)
    if (info.path) shell.showItemInFolder(info.path)
  })
  handle('edit', async (action) => {
    if (['copy', 'cut', 'paste', 'pasteAndMatchStyle', 'selectAll', 'undo', 'redo'].includes(action))
      win.webContents[action]()
  })
  handle('image', async (id, data, type) => {
    const path = workspace.record(id).info.path
    if (!path) throw new Error('请先保存文档')
    if (data && type) return saveImage(path, data, type)
    const { filePaths } = await dialog.showOpenDialog(win, {
      title: '插入图片副本',
      filters: [{ name: '图片', extensions: Object.keys(imageTypes).map((e) => e.slice(1)) }],
      properties: ['openFile'],
    })
    if (!filePaths.length) return null
    const file = filePaths[0]
    if ((await stat(file)).size > 32 * 1024 * 1024) throw new Error('图片过大')
    return saveImage(path, await readFile(file), imageTypes[extname(file).toLowerCase()])
  })
  handle('link', async (url, id) => {
    const path = workspace.record(id).info.path
    if (/^https?:\/\//i.test(url)) {
      const parsed = new URL(url)
      if (!['https:', 'http:'].includes(parsed.protocol)) throw new Error('无法打开链接')
      const { response } = await dialog.showMessageBox(win, {
        type: 'question',
        message: '在默认浏览器中打开链接？',
        detail: parsed.href,
        buttons: ['打开', '取消'],
        cancelId: 1,
        defaultId: 1,
      })
      if (response === 0) await shell.openExternal(parsed.href)
    } else if (path) {
      const file = await checkedChild(dirname(path), decodeURIComponent(url.split('#')[0]))
      const doc = await workspace.open(file)
      notifyRecent()
      return doc
    }
    return null
  })
  handle('exportFile', async (id, format, html) => {
    const { info } = workspace.record(id)
    if (!['pdf', 'html'].includes(format)) throw new Error('不支持的格式')
    const { filePath } = await dialog.showSaveDialog(win, {
      title: '导出 ' + format.toUpperCase(),
      defaultPath: exportPath(info.path || info.name, format),
      filters: [{ name: format.toUpperCase(), extensions: [format] }],
      properties: ['showOverwriteConfirmation'],
    })
    if (!filePath) return null
    if (extname(filePath).toLowerCase() !== '.' + format)
      throw new Error('请保留 .' + format + ' 扩展名')
    const content =
      format === 'pdf'
        ? await win.webContents.printToPDF({
            pageSize: 'A4',
            printBackground: true,
            preferCSSPageSize: true,
            generateDocumentOutline: true,
          })
        : html
    if (!content) throw new Error('没有可导出的内容')
    await atomicWrite(filePath, content)
    return filePath
  })
  handle('win', async (action) => {
    if (action === 'min') win.minimize()
    if (action === 'max') win.isMaximized() ? win.unmaximize() : win.maximize()
    if (action === 'fullscreen') win.setFullScreen(!win.isFullScreen())
    if (action === 'close') win.close()
    if (action === 'exit') {
      const { width, height } = win.getNormalBounds()
      workspace.settings.bounds = { width, height, max: win.isMaximized() }
      await workspace.persist().catch(() => {})
      await workspace.flush()
      exiting = true
      win.close()
    }
  })
}
async function launch() {
  await workspace.init()
  protocol.handle('openlilt', localResource)
  session.defaultSession.setPermissionRequestHandler((_, __, callback) => callback(false))
  session.defaultSession.setPermissionCheckHandler(() => false)
  session.defaultSession.setSpellCheckerDictionaryDownloadURL('openlilt://app/disabled/')
  Menu.setApplicationMenu(null)
  register()
  const bounds = workspace.settings.bounds
  win = new BrowserWindow({
    width: bounds?.width || 1250,
    height: bounds?.height || 870,
    minWidth: 620,
    minHeight: 430,
    show: false,
    frame: false,
    backgroundColor: workspace.settings.prefs.theme === 'night' ? '#202523' : '#ffffff',
    title: 'OpenLilt',
    icon: join(root, 'icon.png'),
    webPreferences: {
      preload: join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webSecurity: true,
      webviewTag: false,
      spellcheck: true,
      navigateOnDragDrop: false,
    },
  })
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', (event) => event.preventDefault())
  win.webContents.on('will-attach-webview', (event) => event.preventDefault())
  win.on('close', (event) => {
    if (!exiting && !win.webContents.isCrashed() && !starting) {
      event.preventDefault()
      send({ kind: 'closing' })
    }
  })
  win.on('maximize', () => send({ kind: 'maximize', maximized: true }))
  win.on('unmaximize', () => send({ kind: 'maximize', maximized: false }))
  win.once('ready-to-show', () => {
    if (bounds?.max) win.maximize()
    win.show()
  })
  await win.loadURL(ui)
}
if (!app.requestSingleInstanceLock()) app.quit()
else {
  app.on('second-instance', (_, argv, dir) => {
    const paths = argvFiles(argv, dir)
    if (starting) waiting.push(...paths)
    else
      void openMany(paths)
        .then((docs) => send({ kind: 'open', docs }))
        .catch(onError)
    if (win && !win.isDestroyed()) {
      if (win.isMinimized()) win.restore()
      win.focus()
    }
  })
  app.on('window-all-closed', () => app.quit())
  app
    .whenReady()
    .then(launch)
    .catch((error) => {
      dialog.showErrorBox('OpenLilt 未能启动', errorText(error))
      app.exit(1)
    })
}
