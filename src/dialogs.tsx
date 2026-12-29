import { useState, useRef, useEffect, type ReactNode, type FormEvent } from 'react'
import {
  Check,
  FileText,
  Trash2,
  X,
  Search,
  SlidersHorizontal,
  Command,
  AlertTriangle,
  Keyboard,
  Table2,
  Link,
  CodeXml,
  ChartNoAxesColumn,
} from 'lucide-react'
import { actions, menus } from './commands'
import { type Desk } from './desk'
import { selectionText, insertBlock, insertValue } from './editor'
import { countWords } from './markdown'
import { defaults, type Preferences } from './types'
const themes = [
  ['pine', '松绿'],
  ['paper', 'GitHub 浅色'],
  ['night', '墨夜'],
  ['auto', '跟随系统'],
] as const
function Settings({ d }: { d: Desk }) {
  const p = d.prefs
  const set = (next: Partial<Preferences>) => d.setPrefs(next)
  return (
    <div className="settings">
      <h3>外观</h3>
      <div className="theme-choices">
        {themes.map(([id, label]) => (
          <button
            key={id}
            data-sample={id}
            aria-pressed={id === p.theme}
            onClick={() => set({ theme: id })}
          >
            <div className="sample">
              <span>Aa</span>
              <i />
              <i />
              <i />
            </div>
            <span>
              {label}
              {p.theme === id && <Check size={14} />}
            </span>
          </button>
        ))}
      </div>
      <label>
        正文字体
        <select value={p.font} onChange={(e) => set({ font: e.target.value as Preferences['font'] })}>
          <option value="sans">无衬线 · 系统默认</option>
          <option value="serif">衬线 · 宋体</option>
          <option value="mono">等宽 · 代码</option>
        </select>
      </label>
      <div className="preferences-range">
        {(
          [
            ['size', '字号', 12, 32, 1, ' px'],
            ['width', '正文宽度', 520, 1500, 20, ' px'],
            ['lineHeight', '行高', 1.35, 2.4, 0.01, ''],
          ] as const
        ).map(([key, title, min, max, step, unit]) => (
          <label key={key}>
            {title}
            <input
              type="range"
              min={min}
              max={max}
              step={step}
              value={p[key]}
              onChange={(e) => set({ [key]: Number(e.target.value) })}
            />
            <output>
              {p[key]}
              {unit}
            </output>
          </label>
        ))}
      </div>
      <h3>编辑与保存</h3>
      {(
        [
          ['autoSave', '自动保存已有文件', '停止输入约 1.4 秒后写入磁盘'],
          ['restore', '启动时恢复上次打开的文件', '意外退出的草稿始终保留'],
          ['paragraphs', '回车新建段落', '即时编辑时按 Shift+Enter 只换一行'],
          ['richPaste', '粘贴时保留排版', '转换网页格式和表格，Ctrl+Shift+V 粘贴纯文本'],
          ['wrap', '自动换行', ''],
          ['spell', '拼写检查', '可用语言取决于系统'],
        ] as const
      ).map(([key, label, hint]) => (
        <label key={key}>
          <span>
            {label}
            {hint && <small>{hint}</small>}
          </span>
          <input
            type="checkbox"
            className="switch"
            checked={p[key]}
            onChange={() => set({ [key]: !p[key] })}
          />
        </label>
      ))}
      <div className="dialog-actions">
        <button onClick={() => set(defaults)}>恢复默认设置</button>
        <button className="primary" onClick={() => d.dismiss()}>
          完成
        </button>
      </div>
    </div>
  )
}
export function fileName(path: string) {
  return path.split(/[\\/]/).pop() || path
}
function LicenseText({ file, title }: { file: 'license' | 'notices'; title: string }) {
  const [open, setOpen] = useState(false)
  const [content, setContent] = useState('')
  useEffect(() => {
    if (!open || content) return
    const ctrl = new AbortController()
    fetch(file + '.txt', { signal: ctrl.signal })
      .then((response) => {
        if (!response.ok) throw new Error('Missing notice')
        return response.text()
      })
      .then(setContent)
      .catch(() => {
        if (!ctrl.signal.aborted) setContent('无法读取文件，请查看应用目录中的许可声明。')
      })
    return () => ctrl.abort()
  }, [open, file, content])
  return (
    <details onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>{title}</summary>
      {open && (
        <pre tabIndex={0} aria-label={title}>
          {content || '正在读取…'}
        </pre>
      )}
    </details>
  )
}
function Palette({ d, recent }: { d: Desk; recent: boolean }) {
  const [query, setQuery] = useState('')
  const [index, select] = useState(0)
  const rows = recent
    ? d.recent.map((path) => ({ icon: FileText, label: fileName(path), path, key: '', id: path }))
    : actions.map((a) => ({ ...a, path: '' }))
  const filtered = rows.filter((a) =>
    (a.label + ' ' + a.id + ' ' + (a.key || '')).toLowerCase().includes(query.toLowerCase()),
  )
  const go = (i: number) => {
    const row = filtered[i]
    if (!row) return
    d.dismiss()
    if (recent) void d.open(row.path).catch(d.fail)
    else d.run(row.id)
  }
  useEffect(() => {
    document.querySelector('.palette-row.current')?.scrollIntoView({ block: 'nearest' })
  }, [index])
  return (
    <div className="palette">
      <label className="searchbox">
        <Search size={16} />
        <input
          autoFocus
          value={query}
          placeholder={recent ? '查找最近打开的文档' : '搜索操作或快捷键'}
          onChange={(e) => {
            setQuery(e.target.value)
            select(0)
          }}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing || !filtered.length) return
            if (e.key === 'Enter') go(index)
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault()
              select((index + (e.key === 'ArrowDown' ? 1 : -1) + filtered.length) % filtered.length)
            }
          }}
        />
      </label>
      <div className="palette-rows">
        {filtered.map((a, i) => (
          <button
            className={'palette-row ' + (i === index ? 'current' : '')}
            key={a.id}
            onMouseMove={() => select(i)}
            onClick={() => go(i)}
            title={a.path || a.label}
          >
            <a.icon size={16} />
            <span>
              {a.label}
              {recent && <small>{a.path}</small>}
            </span>
            <kbd>{a.key}</kbd>
          </button>
        ))}
        {!filtered.length && (
          <div className="empty">{recent && !query ? '还没有最近打开的文件' : '没有找到匹配项'}</div>
        )}
      </div>
      {recent && (
        <div className="dialog-actions">
          <button onClick={() => void window.openlilt.clearRecent().catch(d.fail)}>
            <Trash2 size={14} /> 清空记录
          </button>
          <button
            className="primary"
            onClick={() => {
              d.dismiss()
              d.run('open')
            }}
          >
            打开文件…
          </button>
        </div>
      )}
    </div>
  )
}
function Insert({ d }: { d: Desk }) {
  const kind = d.modal!
  const [label, setLabel] = useState(selectionText(d.view))
  const [url, setUrl] = useState('')
  const [lang, setLang] = useState('')
  const [cols, setCols] = useState(3)
  const [rows, setRows] = useState(3)
  const apply = (e: FormEvent) => {
    e.preventDefault()
    d.dismiss()
    if (kind === 'link')
      insertValue(
        d.view,
        '[' +
          (label || url).replace(/([\[\]])/g, '\\$1') +
          '](' +
          url.trim().replaceAll(' ', '%20').replaceAll('(', '%28').replaceAll(')', '%29') +
          ')',
      )
    else insertBlock(d.view, kind, lang, rows, cols)
  }
  return (
    <form className="insert" onSubmit={apply}>
      {kind === 'table' && (
        <>
          <div className="grid-picker" aria-label="选择表格大小">
            {Array.from({ length: 60 }, (_, i) => {
              const r = Math.floor(i / 10) + 1,
                c = (i % 10) + 1
              return (
                <button
                  key={i}
                  type="button"
                  aria-label={r + ' 行 ' + c + ' 列'}
                  className={r <= rows && c <= cols ? 'filled' : ''}
                  onClick={() => {
                    setRows(r)
                    setCols(c)
                  }}
                />
              )
            })}
          </div>
          <div className="grid-inputs">
            <label>
              行数（含表头）
              <input
                autoFocus
                type="number"
                min={1}
                max={40}
                value={rows || ''}
                onChange={(e) => setRows(+e.target.value)}
                required
              />
            </label>
            <label>
              列数
              <input
                type="number"
                min={1}
                max={20}
                value={cols || ''}
                onChange={(e) => setCols(+e.target.value)}
                required
              />
            </label>
          </div>
        </>
      )}
      {kind === 'link' && (
        <>
          <label>
            显示文字
            <input
              autoFocus={!label}
              value={label}
              placeholder="可选，默认显示链接"
              onChange={(e) => setLabel(e.target.value)}
            />
          </label>
          <label>
            链接地址
            <input
              autoFocus={!!label}
              value={url}
              required
              placeholder="https:// 或相对文档路径"
              onChange={(e) => setUrl(e.target.value)}
            />
          </label>
        </>
      )}
      {kind === 'codeblock' && (
        <>
          <label>
            编程语言
            <input
              autoFocus
              list="lang-list"
              placeholder="例如 python、bash、cpp"
              pattern="[A-Za-z0-9_+#.\\-]*"
              value={lang}
              onChange={(e) => setLang(e.target.value)}
            />
          </label>
          <datalist id="lang-list">
            {[
              'bash',
              'python',
              'cpp',
              'c',
              'javascript',
              'typescript',
              'json',
              'yaml',
              'java',
              'rust',
              'go',
              'sql',
              'html',
              'css',
              'dockerfile',
              'markdown',
              'xml',
              'matlab',
              'diff',
              'latex',
            ].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </datalist>
        </>
      )}
      <div className="dialog-actions">
        <button type="button" onClick={() => d.dismiss()}>
          取消
        </button>
        <button className="primary">插入</button>
      </div>
    </form>
  )
}
function Stats({ d }: { d: Desk }) {
  const selected = selectionText(d.view)
  const text = selected || d.active.state.doc.toString()
  const words = countWords(text)
  return (
    <>
      <p>{selected ? '选中部分' : d.active.info.name}</p>
      <dl className="stats">
        {[
          ['字词', words],
          ['字符（含空格）', [...text].length],
          ['非空白字符', [...text.replace(/\s/g, '')].length],
          ['行数', text.split('\n').length],
          ['预计阅读时间', Math.max(1, Math.ceil(words / 400)) + ' 分钟'],
        ].map(([key, n]) => (
          <div key={key}>
            <dt>{key}</dt>
            <dd>{n}</dd>
          </div>
        ))}
      </dl>
    </>
  )
}
export function Dialogs({ d }: { d: Desk }) {
  const name = d.modal!
  const question = d.question
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    const target = el.querySelector<HTMLElement>(
      'input[autofocus],input:not([type=range]),[data-default]',
    )
    if (name !== 'settings') target?.focus()
    return () => el.close()
  }, [name])
  const dialogs = {
    settings: ['偏好设置', SlidersHorizontal],
    commands: ['命令面板', Command],
    recent: ['最近打开', FileText],
    about: ['关于 OpenLilt', null],
    ask: [question?.title, AlertTriangle],
    shortcuts: ['键盘快捷键', Keyboard],
    table: ['插入表格', Table2],
    link: ['插入链接', Link],
    codeblock: ['插入代码块', CodeXml],
    stats: ['字数统计', ChartNoAxesColumn],
  } as const
  const [title, Icon] = dialogs[name]
  let body: ReactNode
  switch (name) {
    case 'settings':
      body = <Settings d={d} />
      break
    case 'recent':
    case 'commands':
      body = <Palette d={d} recent={name === 'recent'} />
      break
    case 'stats':
      body = <Stats d={d} />
      break
    case 'ask':
      body = (
        <>
          <p>{question!.message}</p>
          <div className="dialog-actions">
            {question?.extra && (
              <button className="negative" onClick={() => d.dismiss(2)}>
                {question.extra}
              </button>
            )}
            <button onClick={() => d.dismiss()}>取消</button>
            <button
              data-default
              className={question?.danger ? 'danger' : 'primary'}
              onClick={() => d.dismiss(1)}
            >
              {question?.ok}
            </button>
          </div>
        </>
      )
      break
    case 'about':
      body = (
        <div className="about">
          <img src="icon.png" alt="" />
          <h2>OpenLilt</h2>
          <p>版本 {d.version} · GPL-3.0-only</p>
          <p>
            专注于本地文件的 Markdown 编辑器。
            <br />
            排版、公式和代码高亮均可离线使用。
          </p>
          <button
            onClick={() => {
              d.dismiss()
              d.run('example')
            }}
          >
            打开示例文档
          </button>
          <div className="legal">
            <LicenseText file="license" title="GNU 通用公共许可证第 3 版" />
            <LicenseText file="notices" title="第三方许可声明" />
          </div>
          <small>© 2026 OpenLilt contributors · 本程序不提供担保</small>
        </div>
      )
      break
    case 'shortcuts':
      body = (
        <div className="hotkeys">
          {Object.entries(menus)
            .filter(([_, items]) => items.some((a) => a?.key))
            .map(([title, items]) => (
              <section key={title}>
                <h3>{title}</h3>
                {title === '视图' && (
                  <div>
                    <span>调整正文字号</span>
                    <kbd>Ctrl+滚轮</kbd>
                  </div>
                )}
                {items.map(
                  (a) =>
                    a?.key && (
                      <div key={a.id}>
                        <span>{a.label}</span>
                        <kbd>{a.key}</kbd>
                      </div>
                    ),
                )}
              </section>
            ))}
        </div>
      )
      break
    default:
      body = <Insert d={d} />
  }
  return (
    <dialog
      className={'dialog ' + name}
      ref={ref}
      onCancel={(e) => {
        e.preventDefault()
        d.dismiss()
      }}
      onMouseDown={(e) => {
        if (e.target === ref.current && name !== 'ask') d.dismiss()
      }}
    >
      <div className="inner">
        <header>
          {Icon && <Icon size={18} />}
          <strong>{title}</strong>
          <button className="icon" aria-label="关闭对话框" onClick={() => d.dismiss()}>
            <X size={17} />
          </button>
        </header>
        <div className="dialog-body">{body}</div>
      </div>
    </dialog>
  )
}
