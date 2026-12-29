import { EditorView, type ViewUpdate } from '@codemirror/view'
import { type Text, type EditorState } from '@codemirror/state'
import { openSearchPanel, gotoLine } from '@codemirror/search'
import { undo, redo, selectAll } from '@codemirror/commands'
import {
  editorState,
  insertBlock,
  insertValue,
  options,
  editingOptions,
  mode,
  appearance,
  prefix,
  surround,
} from './editor'
import { activeHeading, countWords } from './markdown'
import { outlineField } from './decorations'
import { renderPage, standalone } from './render'
import { wheelZoom } from './zoom'
import { defaults, type Preferences, type DocInfo, type OpenDoc, type HostEvent } from './types'

export type DialogName =
  | 'settings'
  | 'about'
  | 'table'
  | 'link'
  | 'codeblock'
  | 'commands'
  | 'shortcuts'
  | 'stats'
  | 'ask'
  | 'recent'
export type Question = {
  title: string
  message: string
  ok: string
  extra?: string
  danger?: boolean
  resolve: (answer: number) => void
}
export type Tab = {
  info: DocInfo
  state: EditorState
  baseline: Text | null
  dirty: boolean
  external: boolean
  source: boolean
  scroll: number
  words: number
  backup?: number
  autosave?: number
  saving?: Promise<boolean>
}
const api = window.openlilt
function meta(doc: OpenDoc): DocInfo {
  return { id: doc.id, path: doc.path, name: doc.name, eol: doc.eol, bom: doc.bom }
}
export class Desk {
  tabs: Tab[] = []
  active!: Tab
  view!: EditorView
  prefs = defaults
  version = ''
  folder: string | null = null
  recent: string[] = []
  typewriter = false
  focused = false
  maximized = false
  exporting = false
  closing = false
  modal: DialogName | null = null
  dialogSerial = 0
  question: Question | null = null
  toast = ''
  error = false
  refreshFiles = 0
  private previousPanel: 'files' | 'outline' = 'outline'
  private timer = 0
  private persistence = 0
  private updateFrame = 0
  private wordsTimer = 0
  private listeners = new Set<() => void>()
  revision = 0
  subscribe = (cb: () => void) => {
    this.listeners.add(cb)
    return () => {
      this.listeners.delete(cb)
    }
  }
  snapshot = () => this.revision
  refresh = () => {
    if (this.updateFrame) return
    this.updateFrame = requestAnimationFrame(() => {
      this.updateFrame = 0
      this.revision++
      this.listeners.forEach((fn) => fn())
    })
  }
  notify = (message: string, error = false) => {
    this.toast = message
    this.error = error
    this.refresh()
    clearTimeout(this.timer)
    this.timer = window.setTimeout(
      () => {
        this.toast = ''
        this.refresh()
      },
      error ? 7300 : 2500,
    )
  }
  fail = (e: unknown) => {
    this.notify(
      (e instanceof Error ? e.message : String(e)).replace(
        /^Error invoking remote method .*?: Error: /,
        '',
      ),
      true,
    )
  }
  async start(host: HTMLElement) {
    const initial = await api.start()
    this.prefs = initial.prefs
    this.folder = initial.folder
    this.recent = initial.recent
    this.version = initial.version
    this.tabs = initial.docs.map((d) => this.tab(d))
    this.active = this.tabs.find((t) => t.info.path === initial.active) ?? this.tabs[0]
    this.view = new EditorView({ state: this.active.state, parent: host })
    // Both editing modes share this scroller. Leave the sidebar and dialogs alone.
    this.view.scrollDOM.addEventListener('wheel', wheelZoom(this.run), {
      capture: true,
      passive: false,
    })
    this.view.focus()
    this.persist()
    if (this.tabs.some((t) => t.baseline === null)) this.notify('已恢复上次未保存的内容，请检查后保存。')
    if (this.active.source) this.notify('较大的文档已切到源码模式，可用 Ctrl+/ 切回')
    if (initial.warnings.length) this.notify(initial.warnings.join(' · '), true)
    api.onEvent((event) => void this.event(event).catch(this.fail))
    window.addEventListener('focus', () => this.checkDisk())
    this.refresh()
  }
  private tab(doc: OpenDoc, source = doc.text.length > 1_500_000): Tab {
    const state = editorState(
      doc.id,
      doc.text,
      this.prefs,
      {
        change: (update) => this.onChange(update),
        image: (file) => void this.image(file).catch(this.fail),
        drop: (files) => void this.drop(files).catch(this.fail),
        link: (url) => void this.link(url).catch(this.fail),
        prefs: () => this.prefs,
        typewriter: () => this.typewriter,
      },
      source,
    )
    return {
      info: meta(doc),
      state,
      baseline: doc.recovered ? null : state.doc,
      dirty: !!doc.recovered,
      external: false,
      source,
      scroll: 0,
      words: countWords(doc.text),
    }
  }
  private onChange(update: ViewUpdate) {
    const tab = this.active
    if (!tab) return
    tab.state = update.state
    if (update.docChanged) {
      tab.dirty = !tab.baseline?.eq(tab.state.doc)
      clearTimeout(this.wordsTimer)
      this.wordsTimer = window.setTimeout(() => {
        tab.words = countWords(tab.state.doc.toString())
        this.refresh()
      }, 190)
      this.backup(tab)
    }
    if (
      update.docChanged ||
      update.selectionSet ||
      update.state.field(outlineField) !== update.startState.field(outlineField)
    )
      this.refresh()
  }
  private backup(tab: Tab) {
    clearTimeout(tab.backup)
    clearTimeout(tab.autosave)
    tab.backup = window.setTimeout(() => {
      void api.backup(tab.info.id, tab.dirty ? tab.state.doc.toString() : null).catch(this.fail)
    }, 650)
    if (tab.dirty && tab.info.path && this.prefs.autoSave && !tab.external) {
      tab.autosave = window.setTimeout(() => {
        if (!this.closing) void this.save(tab, 'auto')
      }, 1400)
    }
  }
  private async event(event: HostEvent) {
    switch (event.kind) {
      case 'closing':
        return this.closeWindow()
      case 'open':
        return this.add(event.docs)
      case 'folder':
        return this.setFolder(event.folder)
      case 'error':
        return this.notify(event.message, true)
      case 'maximize':
        this.maximized = event.maximized
        break
      case 'recent':
        this.recent = event.paths
        break
    }
    this.refresh()
  }
  private store() {
    const paths = this.tabs.flatMap((t) => (t.info.path ? [t.info.path] : []))
    return api.session(paths, this.active?.info.path || null, this.prefs, this.folder)
  }
  private persist() {
    clearTimeout(this.persistence)
    this.persistence = window.setTimeout(() => void this.store().catch(this.fail), 250)
  }
  setPrefs(patch: Partial<Preferences>) {
    this.prefs = { ...this.prefs, ...patch }
    if ('wrap' in patch || 'spell' in patch)
      this.view.dispatch({ effects: options.reconfigure(editingOptions(this.prefs)) })
    if ('autoSave' in patch) this.tabs.filter((t) => t.dirty).forEach((t) => this.backup(t))
    this.persist()
    this.refresh()
    requestAnimationFrame(() => this.view.requestMeasure())
  }
  setFolder(path: string) {
    this.folder = path
    this.refreshFiles++
    this.setPrefs({ sidebar: 'files' })
  }
  togglePanel(panel?: 'files' | 'outline') {
    const current = this.prefs.sidebar
    if (current !== 'closed') this.previousPanel = current
    this.setPrefs({
      sidebar: panel
        ? current === panel
          ? 'closed'
          : panel
        : current === 'closed'
          ? this.previousPanel
          : 'closed',
    })
  }
  get headings() {
    return this.active.state.field(outlineField)
  }
  get position() {
    const { doc, selection } = this.active.state
    const line = doc.lineAt(selection.main.head)
    return {
      line: line.number,
      col: selection.main.head - line.from + 1,
      section: activeHeading(this.headings, selection.main.head),
    }
  }
  go(pos: number) {
    this.view.dispatch({
      selection: { anchor: pos },
      effects: EditorView.scrollIntoView(pos, { y: 'start', yMargin: 28 }),
    })
    this.view.focus()
  }
  private async link(url: string) {
    if (url.startsWith('#')) {
      const slug = decodeURIComponent(url.slice(1)).toLowerCase()
      const heading = this.headings.find((h) => h.title.toLowerCase().replace(/\s/g, '-') === slug)
      if (heading) this.go(heading.pos)
      else this.notify('没有找到这个标题')
    } else {
      const doc = await api.link(url, this.active.info.id)
      if (doc) this.add([doc])
    }
  }
  async drop(files: File[]) {
    const docs = files.filter((f) => !f.type.startsWith('image/'))
    if (docs.length) this.add(await api.drop(docs))
    for (const file of files.filter((f) => f.type.startsWith('image/'))) await this.image(file)
  }
  async image(file?: File) {
    const tab = this.active
    if (!tab.info.path && !(await this.save(tab))) return
    if (file && file.size > 32 * 1024 * 1024) throw new Error('图片不能超过 32 MiB')
    const ref = await api.image(
      tab.info.id,
      file ? new Uint8Array(await file.arrayBuffer()) : undefined,
      file?.type,
    )
    if (!ref || !this.tabs.includes(tab)) return
    if (this.active !== tab) this.switch(tab)
    const title = (file?.name.replace(/\.[^.]+$/, '') || '图片').replace(/[\[\]\r\n]/g, '')
    insertValue(this.view, '![' + title + '](' + ref + ')')
  }
  private checkDisk() {
    const tab = this.active
    if (!tab?.info.path || tab.saving || this.closing) return
    void api
      .changed(tab.info.id)
      .then((changed) => {
        if (tab.saving || !this.tabs.includes(tab)) return
        tab.external = changed
        this.refresh()
      })
      .catch(this.fail)
  }
  switch(tab: Tab) {
    if (!this.tabs.includes(tab)) return
    if (this.active !== tab) {
      this.active.scroll = this.view.scrollDOM.scrollTop
      this.active.state = this.view.state
      this.active = tab
      this.view.setState(tab.state)
      this.view.dispatch({ effects: options.reconfigure(editingOptions(this.prefs)) })
      this.view.scrollDOM.scrollTop = tab.scroll
      tab.words = countWords(tab.state.doc.toString())
      this.persist()
      this.checkDisk()
    }
    this.view.focus()
    this.refresh()
  }
  add(docs: OpenDoc[]) {
    if (!docs.length) return
    let tab = this.active
    const empty =
      this.tabs.length === 1 && !tab.info.path && !tab.dirty && !tab.state.doc.length ? tab : null
    for (const doc of docs) {
      const found = this.tabs.find((t) => t.info.id === doc.id)
      if (found) tab = found
      else {
        tab = this.tab(doc)
        this.tabs.push(tab)
      }
    }
    this.switch(tab)
    if (empty && docs.some((d) => d.path) && tab !== empty) void this.closeTab(empty).catch(this.fail)
    if (tab.state.doc.length > 1500000 && tab.source) {
      this.notify('较大的文档已切到源码模式，可用 Ctrl+/ 切回')
    }
  }
  async open(path?: string) {
    this.add(await api.open(path))
  }
  async reload(tab: Tab) {
    if (
      tab.dirty &&
      (await this.ask('重新读取磁盘版本？', '未保存的编辑将被替换。', '重新读取', undefined, true)) !== 1
    )
      return
    const doc = await api.reload(tab.info.id)
    clearTimeout(tab.backup)
    clearTimeout(tab.autosave)
    await api.backup(tab.info.id, null)
    const newer = this.tab(doc, tab.source)
    this.tabs[this.tabs.indexOf(tab)] = newer
    if (this.active === tab) this.switch(newer)
    this.refresh()
  }
  save(tab = this.active, mode: 'normal' | 'as' | 'auto' = 'normal'): Promise<boolean> {
    if (tab.saving)
      return tab.saving.then((ok) => (ok && tab.dirty && mode !== 'auto' ? this.save(tab, mode) : ok))
    tab.saving = this.performSave(tab, mode)
      .catch((e) => {
        this.fail(e)
        return false
      })
      .finally(() => {
        tab.saving = undefined
        this.refresh()
      })
    this.refresh()
    return tab.saving
  }
  private async performSave(tab: Tab, mode: 'normal' | 'as' | 'auto') {
    const snap = tab.state.doc
    const text = snap.toString()
    let result = await api.save(tab.info.id, text, mode)
    if (result === 'conflict') {
      tab.external = true
      this.refresh()
      if (mode === 'auto') return false
      const choice = await this.ask(
        '磁盘上的文件已改变',
        tab.info.name + ' 可能被其他程序编辑或移动。可以将当前内容另存为新文件。',
        '另存为',
        '覆盖磁盘版本',
      )
      if (!choice) return false
      result = await api.save(tab.info.id, text, choice === 1 ? 'as' : 'overwrite')
    }
    if (!result || result === 'conflict') return false
    const changedPath = tab.info.path !== result.path
    tab.info = result
    tab.baseline = snap
    tab.external = false
    tab.dirty = !snap.eq(tab.state.doc)
    if (changedPath && tab === this.active) this.view.dispatch({ effects: modeRefresh(tab) })
    if (tab.dirty) this.backup(tab)
    else {
      clearTimeout(tab.backup)
      clearTimeout(tab.autosave)
      await api.backup(tab.info.id, null)
    }
    if (mode !== 'auto') this.notify('已保存 · ' + tab.info.name)
    if (changedPath) this.refreshFiles++
    this.persist()
    return true
  }
  private async confirmTab(tab: Tab) {
    if (tab.saving) await tab.saving
    if (!tab.dirty) return true
    this.switch(tab)
    const result = await this.ask(
      '保存对「' + tab.info.name + '」的修改？',
      '关闭后，未保存的编辑将丢失。',
      '保存',
      '不保存',
    )
    if (!result) return false
    if (result === 1) return (await this.save(tab)) && !tab.dirty
    return true
  }
  async closeTab(tab = this.active) {
    if (!this.tabs.includes(tab) || this.closing) return
    if (!(await this.confirmTab(tab))) return
    const index = this.tabs.indexOf(tab)
    if (index < 0) return
    if (this.tabs.length === 1) this.tabs.push(this.tab(await api.create()))
    clearTimeout(tab.backup)
    clearTimeout(tab.autosave)
    this.tabs.splice(index, 1)
    if (this.active === tab) this.switch(this.tabs[Math.min(this.tabs.length - 1, index)])
    await api.forget(tab.info.id)
    this.persist()
    this.refresh()
  }
  private async closeWindow() {
    if (this.closing || this.question) return
    this.closing = true
    this.dismiss()
    try {
      for (const tab of this.tabs) if (!(await this.confirmTab(tab))) return
      clearTimeout(this.persistence)
      await this.store()
      for (const tab of this.tabs) {
        clearTimeout(tab.backup)
        clearTimeout(tab.autosave)
        await api.backup(tab.info.id, null)
      }
      await api.win('exit')
    } finally {
      this.closing = false
    }
  }
  private toggleSource() {
    this.active.source = !this.active.source
    const anchor = this.view.state.selection.main.head
    this.view.dispatch({
      effects: [modeRefresh(this.active), EditorView.scrollIntoView(anchor, { y: 'nearest' })],
    })
    this.view.focus()
    this.refresh()
  }
  show(name: DialogName) {
    this.dialogSerial++
    this.modal = name
    this.refresh()
  }
  dismiss(answer = 0) {
    document.querySelector<HTMLDialogElement>('dialog[open]')?.close()
    const question = this.question
    this.modal = null
    this.question = null
    this.refresh()
    question?.resolve(answer)
    this.view?.focus()
  }
  ask(title: string, message: string, ok: string, extra?: string, danger?: boolean) {
    return new Promise<number>((resolve) => {
      if (this.question) {
        resolve(0)
        return
      }
      this.question = { title, message, ok, extra, danger, resolve }
      this.show('ask')
    })
  }
  async export(format: 'pdf' | 'html') {
    if (this.exporting) return
    const tab = this.active
    const article = document.querySelector<HTMLElement>('#print')!
    this.exporting = true
    this.notify('正在排版…')
    try {
      article.innerHTML = renderPage(tab.state.doc.toString(), tab.info.id)
      await Promise.all(
        Array.from(article.querySelectorAll('img')).map((img) => img.decode().catch(() => {})),
      )
      await document.fonts.ready
      const html = format === 'html' ? await standalone(tab.info.name, article) : undefined
      const path = await api.exportFile(tab.info.id, format, html)
      this.notify(path ? '已导出 · ' + path : '')
    } finally {
      this.exporting = false
      article.replaceChildren()
      this.refresh()
    }
  }
  run = (action: string) => {
    void this.execute(action).catch(this.fail)
  }
  private async execute(action: string) {
    const view = this.view,
      tab = this.active
    const markers: Record<string, string> = {
      bold: '**',
      italic: '*',
      strike: '~~',
      code: '`',
      highlight: '==',
      inlineMath: '$',
    }
    if (markers[action]) return surround(view, markers[action])
    if (/^(h[0-6]|quote|task|ul|ol)$/.test(action)) return prefix(view, action)
    if (action.startsWith('theme.'))
      return this.setPrefs({ theme: action.slice(6) as Preferences['theme'] })
    switch (action) {
      case 'new':
        return this.add([await api.create()])
      case 'open':
        return this.open()
      case 'folder': {
        const path = await api.folder()
        if (path) this.setFolder(path)
        return
      }
      case 'save':
        return this.save(tab)
      case 'saveAs':
        return this.save(tab, 'as')
      case 'reload':
        return this.reload(tab)
      case 'reveal':
        return api.reveal(tab.info.id)
      case 'close':
        return this.closeTab(tab)
      case 'quit':
        return api.win('close')
      case 'example':
        return this.add([await api.example()])
      case 'undo':
        undo(view)
        break
      case 'redo':
        redo(view)
        break
      case 'selectAll':
        selectAll(view)
        break
      case 'pastePlain':
        view.focus()
        view.dom.setAttribute('data-plain-paste', '')
        try {
          await api.edit('pasteAndMatchStyle')
        } finally {
          window.setTimeout(() => view.dom.removeAttribute('data-plain-paste'), 200)
        }
        return
      case 'cut':
      case 'copy':
      case 'paste':
        view.focus()
        return api.edit(action)
      case 'search':
        openSearchPanel(view)
        return
      case 'goto':
        gotoLine(view)
        return
      case 'image':
        return this.image()
      case 'toc':
      case 'rule':
      case 'math':
        return insertBlock(view, action)
      case 'settings':
      case 'about':
      case 'link':
      case 'table':
      case 'codeblock':
      case 'commands':
      case 'shortcuts':
      case 'stats':
      case 'recent':
        return this.show(action)
      case 'source':
        return this.toggleSource()
      case 'sidebar':
        return this.togglePanel()
      case 'outline':
      case 'files':
        return this.togglePanel(action)
      case 'fullscreen':
        return api.win('fullscreen')
      case 'focus':
        this.focused = !this.focused
        break
      case 'typewriter':
        this.typewriter = !this.typewriter
        break
      case 'wrap':
        return this.setPrefs({ wrap: !this.prefs.wrap })
      case 'zoomIn':
      case 'zoomOut':
      case 'resetZoom': {
        const size =
          action === 'resetZoom'
            ? defaults.size
            : Math.min(32, Math.max(12, this.prefs.size + (action === 'zoomIn' ? 1 : -1)))
        if (size !== this.prefs.size) this.setPrefs({ size })
        return
      }
      case 'nextTab':
      case 'prevTab':
        return this.switch(
          this.tabs[
            (this.tabs.indexOf(tab) + (action === 'nextTab' ? 1 : -1) + this.tabs.length) %
              this.tabs.length
          ],
        )
      case 'html':
      case 'pdf':
        return this.export(action)
    }
    this.refresh()
    view.focus()
  }
}
function modeRefresh(tab: Tab) {
  return mode.reconfigure(appearance(tab.info.id, tab.source))
}
