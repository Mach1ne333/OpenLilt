import {
  useState,
  useEffect,
  useLayoutEffect,
  useRef,
  useSyncExternalStore,
  type ReactNode,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
} from 'react'
import { createRoot } from 'react-dom/client'
import {
  PanelLeft,
  FilePlus2,
  FolderOpen,
  Folder,
  FileText,
  Check,
  X,
  Minus,
  Square,
  Copy,
  Plus,
  Search,
  ChevronRight,
  ChevronDown,
  Settings2,
  CodeXml,
  Focus,
  AlignCenterVertical,
  ListTree,
  Files,
  CircleAlert,
  RefreshCw,
  Clock3,
  Ellipsis,
  CheckCheck,
  CheckCircle2,
  NotebookPen,
  SunMoon,
} from 'lucide-react'
import { Desk } from './desk'
import { checked, menus, shortcut, getAction, type Action } from './commands'
import { Dialogs, fileName } from './dialogs'
import { countWords } from './markdown'
import { defaults, type FileEntry } from './types'
const desk = new Desk()
const systemDark = window.matchMedia('(prefers-color-scheme: dark)')
systemDark.addEventListener('change', desk.refresh)
function currentTheme() {
  const theme = desk.prefs.theme
  return theme === 'auto' ? (systemDark.matches ? 'night' : 'pine') : theme
}
const host = window.openlilt
type MenuState = { key: string; x: number; y: number }
const contextItems = [
  'undo',
  'redo',
  '',
  'cut',
  'copy',
  'paste',
  'selectAll',
  '',
  'bold',
  'italic',
  'link',
  'image',
  'table',
  '',
  'source',
]
const compactItems = [
  'open',
  'save',
  'saveAs',
  'new',
  'folder',
  '',
  'search',
  'commands',
  'settings',
  'shortcuts',
]
function IconButton({
  title,
  children,
  run,
  active = false,
  cls = '',
}: {
  title: string
  children: ReactNode
  run: () => void
  active?: boolean
  cls?: string
}) {
  return (
    <button
      className={'icon ' + cls + (active ? ' active' : '')}
      title={title}
      aria-label={title}
      onClick={run}
    >
      {children}
    </button>
  )
}
function Popup({ menu, close }: { menu: MenuState; close: () => void }) {
  const rows: (Action | null)[] =
    menus[menu.key] ||
    (menu.key === 'context' ? contextItems : compactItems).map((k) => (k ? getAction(k) : null))
  const [cursor, setCursor] = useState(-1)
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = ref.current!
    el.style.left = Math.max(5, Math.min(menu.x, innerWidth - el.offsetWidth - 6)) + 'px'
    el.style.top = Math.max(5, Math.min(menu.y, innerHeight - el.offsetHeight - 6)) + 'px'
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        close()
      }
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault()
        e.stopPropagation()
        let next = cursor < 0 ? (e.key === 'ArrowDown' ? -1 : 0) : cursor
        do {
          next = (next + (e.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length
        } while (!rows[next])
        setCursor(next)
        el.querySelectorAll<HTMLElement>('button')[
          rows.slice(0, next).filter(Boolean).length
        ]?.scrollIntoView({ block: 'nearest' })
      }
      if (e.key === 'Enter' && rows[cursor]) {
        e.preventDefault()
        close()
        desk.run(rows[cursor]!.id)
      }
    }
    document.addEventListener('keydown', onKey, true)
    return () => document.removeEventListener('keydown', onKey, true)
  }, [menu, cursor])
  return (
    <div className="popup" ref={ref} role="menu" onMouseDown={(e) => e.preventDefault()}>
      {rows.map((a, i) =>
        a ? (
          <button
            key={a.id}
            role="menuitem"
            disabled={a.id === 'reveal' && !desk.active.info.path}
            onMouseEnter={() => setCursor(i)}
            className={i === cursor ? 'current' : ''}
            onClick={() => {
              close()
              desk.run(a.id)
            }}
          >
            {checked(desk, a.id) ? <Check className="tick" /> : <a.icon />}
            <span>{a.label}</span>
            <kbd>{a.key}</kbd>
          </button>
        ) : (
          <hr key={i} />
        ),
      )}
    </div>
  )
}
function TitleBar({ menu, set }: { menu: MenuState | null; set: (m: MenuState | null) => void }) {
  const title = desk.active.info.name
  const launch = (e: ReactMouseEvent, key: string) => {
    const rect = e.currentTarget.getBoundingClientRect()
    set({ key, x: rect.left, y: rect.bottom + 4 })
  }
  return (
    <header className="titlebar">
      <div className="menubar">
        <button className="brand" aria-label="关于 OpenLilt" onClick={() => desk.run('about')}>
          <img src="icon.png" alt="" />
        </button>
        {Object.keys(menus).map((key) => (
          <button
            key={key}
            className={'menu-name ' + (menu?.key === key ? 'active' : '')}
            aria-expanded={menu?.key === key}
            onMouseEnter={(e) => {
              if (menu && menus[menu.key] && menu.key !== key) launch(e, key)
            }}
            onMouseDown={(e) => {
              e.preventDefault()
              if (menu?.key === key) set(null)
              else launch(e, key)
            }}
            onClick={(e) => {
              if (!e.detail) launch(e, key)
            }}
          >
            {key}
          </button>
        ))}
        <button
          className="compact icon"
          aria-label="菜单"
          onClick={(e) => (menu ? set(null) : launch(e, 'compact'))}
        >
          <Ellipsis />
        </button>
      </div>
      <div className="window-title" title={desk.active.info.path || title}>
        <span>
          {desk.active.dirty ? '●  ' : ''}
          {title}
        </span>
        <em>—</em>OpenLilt
      </div>
      <div className="win-controls">
        <IconButton title="查找与替换  Ctrl+F" cls="top-search" run={() => desk.run('search')}>
          <Search />
        </IconButton>
        <IconButton title="最小化" run={() => void host.win('min')}>
          <Minus />
        </IconButton>
        <IconButton title={desk.maximized ? '还原' : '最大化'} run={() => void host.win('max')}>
          {desk.maximized ? <Copy /> : <Square />}
        </IconButton>
        <IconButton title="关闭窗口" cls="close-win" run={() => void host.win('close')}>
          <X />
        </IconButton>
      </div>
    </header>
  )
}
function Tabs() {
  const id = desk.active.info.id
  useLayoutEffect(() => {
    document.querySelector('.tabs .selected')?.scrollIntoView({ inline: 'nearest', block: 'nearest' })
  }, [id])
  if (desk.tabs.length <= 1) return null
  return (
    <div
      className="tabs"
      onWheel={(event) => {
        event.currentTarget.scrollLeft += event.deltaY
      }}
    >
      {desk.tabs.map((t) => (
        <div
          key={t.info.id}
          title={t.info.path || t.info.name}
          className={t === desk.active ? 'selected' : ''}
          onAuxClick={(e) => {
            if (e.button === 1) void desk.closeTab(t).catch(desk.fail)
          }}
        >
          <button onClick={() => desk.switch(t)}>
            <FileText size={14} />
            <span>{t.info.name}</span>
          </button>
          <IconButton
            title={'关闭 ' + t.info.name}
            run={() => void desk.closeTab(t).catch(desk.fail)}
            cls={t.dirty ? 'unsaved' : ''}
          >
            <X />
          </IconButton>
        </div>
      ))}
      <IconButton cls="new-tab" title="新建  Ctrl+N" run={() => desk.run('new')}>
        <Plus />
      </IconButton>
    </div>
  )
}
function Tree({ path, depth = 0 }: { path: string; depth?: number }) {
  const [children, setChildren] = useState<FileEntry[]>([])
  const [expanded, setExpanded] = useState<Set<string>>(new Set())
  const [error, setError] = useState('')
  useEffect(() => {
    let mounted = true
    setError('')
    host
      .files(path)
      .then((rows) => {
        if (mounted) setChildren(rows)
      })
      .catch((e) => {
        if (mounted) setError(e.message)
      })
    return () => {
      mounted = false
    }
  }, [path, desk.refreshFiles])
  if (error) return <p className="empty">文件夹无法访问</p>
  if (children.length === 0) return <p className="empty">没有 Markdown 文件</p>
  return (
    <>
      {children.map((entry) => {
        const open = expanded.has(entry.path)
        const Icon = entry.dir ? (open ? FolderOpen : Folder) : FileText
        return (
          <div key={entry.path}>
            <button
              style={{ paddingLeft: 10 + depth * 15 }}
              className={'nav-row tree-row ' + (entry.path === desk.active.info.path ? 'selected' : '')}
              title={entry.path}
              onClick={() => {
                if (entry.dir) {
                  const next = new Set(expanded)
                  if (open) next.delete(entry.path)
                  else next.add(entry.path)
                  setExpanded(next)
                } else void desk.open(entry.path).catch(desk.fail)
              }}
            >
              {entry.dir ? open ? <ChevronDown size={12} /> : <ChevronRight size={12} /> : <i />}
              <Icon size={15} />
              <span>{entry.name}</span>
            </button>
            {entry.dir && open && <Tree path={entry.path} depth={depth + 1} />}
          </div>
        )
      })}
    </>
  )
}
function Outline() {
  const headings = desk.headings
  const section = desk.position.section
  const [query, setQuery] = useState('')
  const [folded, setFolded] = useState(new Set<number>())
  useEffect(() => {
    setFolded(new Set())
    setQuery('')
  }, [desk.active.info.id])
  useEffect(() => {
    document.querySelector('.outline .selected')?.scrollIntoView({ block: 'nearest' })
  }, [section])
  const base = headings.reduce((min, h) => Math.min(min, h.level), 6)
  let hiddenLevel = Infinity
  return (
    <>
      {headings.length > 14 && (
        <label className="filter">
          <Search size={14} />
          <input
            type="search"
            placeholder="筛选标题"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
      )}
      <div className="nav-scroll outline">
        {headings.length === 0 && (
          <div className="empty">
            <ListTree />
            <p>暂无标题</p>输入 # 和空格添加标题
          </div>
        )}
        {headings.map((h, i) => {
          if (query && !h.title.toLowerCase().includes(query.toLowerCase())) return null
          if (!query && h.level > hiddenLevel) return null
          hiddenLevel = folded.has(i) ? h.level : Infinity
          const children = !query && headings[i + 1]?.level > h.level
          return (
            <div
              key={i}
              className={
                'nav-row heading-row ' +
                (section === i ? 'selected ' : '') +
                (h.level === base ? 'top-level' : '')
              }
              style={{ paddingLeft: 6 + (h.level - base) * 13 }}
            >
              {children ? (
                <button
                  className="chevron"
                  title={folded.has(i) ? '展开章节' : '折叠章节'}
                  onClick={() => {
                    const next = new Set(folded)
                    if (next.has(i)) next.delete(i)
                    else next.add(i)
                    setFolded(next)
                  }}
                >
                  {folded.has(i) ? <ChevronRight size={13} /> : <ChevronDown size={13} />}
                </button>
              ) : (
                <i />
              )}
              <button className="heading-link" onClick={() => desk.go(h.pos)} title={h.title}>
                {h.title}
              </button>
            </div>
          )
        })}
      </div>
    </>
  )
}
function Side() {
  const { sidebar, sideWidth } = desk.prefs
  const file = sidebar === 'files'
  const dir = desk.folder
  function startResize(e: React.PointerEvent) {
    const start = e.clientX
    const resize = (event: PointerEvent) =>
      desk.setPrefs({
        sideWidth: Math.max(170, Math.min(sideWidth + event.clientX - start, 460, innerWidth / 2)),
      })
    window.addEventListener('pointermove', resize)
    window.addEventListener('pointerup', () => window.removeEventListener('pointermove', resize), {
      once: true,
    })
  }
  return (
    <aside style={{ width: sideWidth }} className={sidebar === 'closed' ? 'closed' : ''}>
      <div className="side-head">
        <button
          className={!file ? 'selected' : ''}
          onClick={() => desk.setPrefs({ sidebar: 'outline' })}
        >
          <ListTree />
          大纲
        </button>
        <button className={file ? 'selected' : ''} onClick={() => desk.setPrefs({ sidebar: 'files' })}>
          <Files />
          文件
        </button>
        <IconButton title="隐藏侧边栏  Ctrl+Shift+L" run={() => desk.togglePanel()}>
          <PanelLeft />
        </IconButton>
      </div>
      {file ? (
        <div className="nav-scroll">
          {dir ? (
            <>
              <div className="folder-root">
                <FolderOpen size={15} />
                <b title={dir}>{fileName(dir) || dir}</b>
                <IconButton
                  title="刷新目录"
                  run={() => {
                    desk.refreshFiles++
                    desk.refresh()
                  }}
                >
                  <RefreshCw />
                </IconButton>
              </div>
              <Tree path={dir} />
            </>
          ) : (
            <>
              <button className="open-folder" onClick={() => desk.run('folder')}>
                <FolderOpen size={16} /> 打开文件夹
              </button>
              <div className="folder-root">
                <Clock3 size={14} />
                <b>最近打开</b>
              </div>
              {desk.recent.length === 0 && <p className="empty">还没有打开过文件</p>}
              {desk.recent.map((path) => (
                <button
                  key={path}
                  className={'nav-row recent-row ' + (path === desk.active.info.path ? 'selected' : '')}
                  title={path}
                  onClick={() => void desk.open(path).catch(desk.fail)}
                >
                  <FileText size={15} />
                  <span>{fileName(path)}</span>
                </button>
              ))}
            </>
          )}
        </div>
      ) : (
        <Outline />
      )}
      <div className="side-tools">
        <IconButton title="新建  Ctrl+N" run={() => desk.run('new')}>
          <FilePlus2 />
        </IconButton>
        <IconButton title="打开文件夹  Ctrl+Shift+O" run={() => desk.run('folder')}>
          <FolderOpen />
        </IconButton>
        <IconButton title="偏好设置  Ctrl+," run={() => desk.run('settings')}>
          <Settings2 />
        </IconButton>
      </div>
      <div
        className="divider"
        onPointerDown={startResize}
        onDoubleClick={() => desk.setPrefs({ sideWidth: 232 })}
      />
    </aside>
  )
}
function Status() {
  const t = desk.active
  const sel = t.state.selection.main
  const { line, col } = desk.position
  return (
    <footer>
      <IconButton
        title="切换侧边栏  Ctrl+Shift+L"
        active={desk.prefs.sidebar !== 'closed'}
        run={() => desk.run('sidebar')}
      >
        <PanelLeft />
      </IconButton>
      <IconButton
        title={t.source ? '即时编辑  Ctrl+/' : '源代码模式  Ctrl+/'}
        active={t.source}
        run={() => desk.run('source')}
      >
        <CodeXml />
      </IconButton>
      <div className="bar-sep" />
      {desk.focused && (
        <IconButton title="退出专注  F8" active run={() => desk.run('focus')}>
          <Focus />
        </IconButton>
      )}
      {desk.typewriter && (
        <IconButton title="退出打字机  F9" active run={() => desk.run('typewriter')}>
          <AlignCenterVertical />
        </IconButton>
      )}
      <button
        className="file-state"
        title={t.info.path || '保存  Ctrl+S'}
        onClick={() => desk.run(t.dirty || !t.info.path ? 'save' : 'reveal')}
      >
        {t.dirty ? <NotebookPen /> : <CheckCheck />}
        {t.saving ? '保存中…' : t.dirty ? '未保存' : t.info.path ? '已保存' : '新文档'}
      </button>
      <div className="spacer" />
      <button className="count" title="字数统计" onClick={() => desk.run('stats')}>
        {sel.empty ? '' : countWords(t.state.sliceDoc(sel.from, sel.to)) + ' / '}
        {t.words.toLocaleString('zh-CN')} 字词
      </button>
      <button className="position" onClick={() => desk.run('goto')}>
        行 {line}，列 {col}
      </button>
      <span className="encoding">UTF-8{t.info.bom ? ' BOM' : ''}</span>
      <span className="encoding">{t.info.eol}</span>
      <button
        className="zoom-size"
        title={`Ctrl+滚轮调整字号 · 点击还原为 ${defaults.size} px  Ctrl+Shift+0`}
        aria-label={`当前字号 ${desk.prefs.size} px，点击还原为 ${defaults.size} px`}
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => desk.run('resetZoom')}
      >
        {desk.prefs.size} px
      </button>
      <div className="bar-sep" />
      <IconButton title="专注模式  F8" active={desk.focused} run={() => desk.run('focus')}>
        <Focus />
      </IconButton>
      <IconButton
        title="切换明暗主题"
        run={() => desk.run('theme.' + (currentTheme() === 'night' ? 'pine' : 'night'))}
      >
        <SunMoon />
      </IconButton>
    </footer>
  )
}
function Editor() {
  const ref = useRef<HTMLDivElement>(null)
  const [failure, fail] = useState('')
  useLayoutEffect(() => {
    void desk.start(ref.current!).catch((e) => {
      console.error(e)
      fail(String(e))
    })
  }, [])
  return (
    <div className="editor" ref={ref}>
      {failure && <p className="error-box">{failure}</p>}
    </div>
  )
}
function App() {
  useSyncExternalStore(desk.subscribe, desk.snapshot)
  const [menu, setMenu] = useState<MenuState | null>(null)
  const [drag, setDrag] = useState(false)
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (desk.modal || !desk.active || e.defaultPrevented) return
      const action = shortcut(e)
      if (action) {
        e.preventDefault()
        e.stopPropagation()
        setMenu(null)
        desk.run(action)
      } else if (e.key === 'Escape' && !menu && desk.focused) desk.run('focus')
    }
    const click = (e: MouseEvent) => {
      if (!(e.target as Element).closest('.menubar,.popup')) setMenu(null)
    }
    const drop = (e: DragEvent) => {
      setDrag(false)
      e.preventDefault()
      if (!desk.modal && e.dataTransfer?.files.length)
        void desk.drop(Array.from(e.dataTransfer.files)).catch(desk.fail)
    }
    const over = (e: DragEvent) => {
      e.preventDefault()
      if (e.dataTransfer?.types.includes('Files')) setDrag(true)
    }
    const leave = (e: DragEvent) => {
      if (!e.relatedTarget) setDrag(false)
    }
    document.addEventListener('mousedown', click, true)
    document.addEventListener('keydown', key, true)
    window.addEventListener('drop', drop)
    window.addEventListener('dragover', over)
    window.addEventListener('dragleave', leave)
    return () => {
      document.removeEventListener('mousedown', click, true)
      document.removeEventListener('keydown', key, true)
      window.removeEventListener('drop', drop)
      window.removeEventListener('dragover', over)
      window.removeEventListener('dragleave', leave)
    }
  }, [menu])
  const p = desk.prefs
  const t = desk.active
  useEffect(() => {
    if (t) document.title = (t.dirty ? '● ' : '') + t.info.name + ' — OpenLilt'
  }, [t?.info.name, t?.dirty])
  const style = {
    '--size': p.size + 'px',
    '--page': p.width + 'px',
    '--leading': p.lineHeight,
    '--body-font': `var(--${p.font})`,
  } as CSSProperties
  return (
    <div
      className={
        'shell ' +
        (desk.focused ? 'focus ' : '') +
        (desk.typewriter ? 'typewriter ' : '') +
        (drag ? 'dragging' : '')
      }
      style={style}
      data-theme={currentTheme()}
    >
      {t && <TitleBar menu={menu} set={setMenu} />}
      <div className="body">
        {t && <Side />}
        <main>
          {t && <Tabs />}
          {t?.external && (
            <div className="disk-alert">
              <CircleAlert size={16} />
              <span>磁盘上的文件已更改或移动</span>
              <button onClick={() => desk.run('reload')}>重新读取</button>
              <button onClick={() => desk.run('saveAs')}>另存为</button>
              <IconButton
                title="保留当前内容"
                run={() => {
                  t.external = false
                  desk.refresh()
                }}
              >
                <X />
              </IconButton>
            </div>
          )}
          <div
            className="editor-wrap"
            onContextMenu={(e) => {
              if ((e.target as Element).closest('input,textarea')) return
              e.preventDefault()
              setMenu({ key: 'context', x: e.clientX, y: e.clientY })
            }}
            onDropCapture={() => setDrag(false)}
          >
            <Editor />
          </div>
        </main>
      </div>
      {t && <Status />}
      {menu && <Popup key={menu.key} menu={menu} close={() => setMenu(null)} />}
      {desk.modal && <Dialogs key={desk.dialogSerial} d={desk} />}
      {desk.toast && (
        <div
          className={'toast ' + (desk.error ? 'error' : '')}
          role="status"
          onClick={() => desk.notify('')}
        >
          {desk.error ? <CircleAlert /> : <CheckCircle2 />}
          <span>{desk.toast}</span>
        </div>
      )}
    </div>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
