import {
  FilePlus2,
  FolderOpen,
  Folder,
  History,
  Save,
  SaveAll,
  FileText,
  FileCode2,
  Settings2,
  LogOut,
  X,
  FolderSearch,
  Undo2,
  Redo2,
  Scissors,
  Copy,
  Clipboard,
  TextSelect,
  Search,
  ArrowRightToLine,
  Command,
  Heading1,
  Heading2,
  Heading3,
  Heading4,
  Heading5,
  Heading6,
  Pilcrow,
  Quote,
  CodeXml,
  Table2,
  SquareFunction,
  List,
  ListOrdered,
  ListChecks,
  Minus,
  Bold,
  Italic,
  Strikethrough,
  Code,
  Highlighter,
  Link2,
  Image,
  Radical,
  FilePenLine,
  PanelLeft,
  FileStack,
  ListTree,
  Focus,
  AlignCenterVertical,
  Maximize,
  WrapText,
  ZoomIn,
  ZoomOut,
  Scaling,
  Sun,
  Moon,
  Monitor,
  TreePine,
  NotebookPen,
  Keyboard,
  Info,
  ChartNoAxesColumn,
  type LucideIcon,
} from 'lucide-react'
import type { Desk } from './desk'
export type Action = { id: string; label: string; icon: LucideIcon; key?: string; alt?: string }
type Row = [string, string, LucideIcon, string?, string?] | null
const menusConfig: Record<string, Row[]> = {
  文件: [
    ['new', '新建', FilePlus2, 'Ctrl+N'],
    ['open', '打开文件…', FolderOpen, 'Ctrl+O'],
    ['folder', '打开文件夹…', Folder, 'Ctrl+Shift+O'],
    ['recent', '最近打开…', History, 'Ctrl+P'],
    null,
    ['save', '保存', Save, 'Ctrl+S'],
    ['saveAs', '另存为…', SaveAll, 'Ctrl+Shift+S'],
    ['reveal', '在文件管理器中显示', FolderSearch],
    null,
    ['pdf', '导出 PDF…', FileText, 'Ctrl+Shift+E'],
    ['html', '导出 HTML…', FileCode2],
    null,
    ['settings', '偏好设置', Settings2, 'Ctrl+,'],
    ['close', '关闭标签页', X, 'Ctrl+W'],
    ['quit', '退出', LogOut, 'Alt+F4'],
  ],
  编辑: [
    ['undo', '撤销', Undo2, 'Ctrl+Z'],
    ['redo', '重做', Redo2, 'Ctrl+Y', 'Ctrl+Shift+Z'],
    null,
    ['cut', '剪切', Scissors, 'Ctrl+X'],
    ['copy', '复制', Copy, 'Ctrl+C'],
    ['paste', '粘贴', Clipboard, 'Ctrl+V'],
    ['pastePlain', '粘贴为纯文本', Clipboard, 'Ctrl+Shift+V'],
    ['selectAll', '全选', TextSelect, 'Ctrl+A'],
    null,
    ['search', '查找与替换', Search, 'Ctrl+F', 'Ctrl+H'],
    ['goto', '转到行…', ArrowRightToLine, 'Ctrl+G'],
    ['commands', '命令面板', Command, 'Ctrl+Shift+P'],
  ],
  段落: [
    ['h1', '一级标题', Heading1, 'Ctrl+1'],
    ['h2', '二级标题', Heading2, 'Ctrl+2'],
    ['h3', '三级标题', Heading3, 'Ctrl+3'],
    ['h4', '四级标题', Heading4, 'Ctrl+4'],
    ['h5', '五级标题', Heading5, 'Ctrl+5'],
    ['h6', '六级标题', Heading6, 'Ctrl+6'],
    ['h0', '正文', Pilcrow, 'Ctrl+0'],
    null,
    ['quote', '引用', Quote, 'Ctrl+Shift+Q'],
    ['codeblock', '代码块…', CodeXml, 'Ctrl+Shift+K'],
    ['math', '公式块', SquareFunction, 'Ctrl+Shift+M'],
    ['table', '插入表格…', Table2, 'Ctrl+T'],
    null,
    ['ul', '无序列表', List, 'Ctrl+Shift+['],
    ['ol', '有序列表', ListOrdered, 'Ctrl+Shift+]'],
    ['task', '任务列表', ListChecks, 'Ctrl+Shift+X'],
    ['rule', '分隔线', Minus],
    ['toc', '文档目录', ListTree],
  ],
  格式: [
    ['bold', '粗体', Bold, 'Ctrl+B'],
    ['italic', '斜体', Italic, 'Ctrl+I'],
    ['strike', '删除线', Strikethrough, 'Alt+Shift+5'],
    ['highlight', '高亮', Highlighter, 'Ctrl+Shift+H'],
    ['code', '行内代码', Code, 'Ctrl+Shift+`'],
    ['inlineMath', '行内公式', Radical, 'Ctrl+M'],
    null,
    ['link', '超链接…', Link2, 'Ctrl+K'],
    ['image', '插入图片…', Image, 'Ctrl+Shift+I'],
  ],
  视图: [
    ['source', '源代码模式', FilePenLine, 'Ctrl+/'],
    ['sidebar', '侧边栏', PanelLeft, 'Ctrl+Shift+L'],
    ['outline', '大纲', ListTree, 'Ctrl+Shift+1'],
    ['files', '文件树', FileStack, 'Ctrl+Shift+2'],
    null,
    ['focus', '专注模式', Focus, 'F8'],
    ['typewriter', '打字机模式', AlignCenterVertical, 'F9'],
    ['fullscreen', '全屏', Maximize, 'F11'],
    ['wrap', '自动换行', WrapText, 'Alt+Z'],
    null,
    ['zoomIn', '放大字号', ZoomIn, 'Ctrl+=', 'Ctrl+Shift+='],
    ['zoomOut', '缩小字号', ZoomOut, 'Ctrl+-'],
    ['resetZoom', '还原字号', Scaling, 'Ctrl+Shift+0'],
    ['stats', '字数统计', ChartNoAxesColumn],
  ],
  主题: [
    ['theme.pine', '松绿', TreePine],
    ['theme.paper', 'GitHub 浅色', Sun],
    ['theme.night', '墨夜', Moon],
    ['theme.auto', '跟随系统', Monitor],
  ],
  帮助: [
    ['example', '打开示例文档', NotebookPen],
    ['shortcuts', '键盘快捷键', Keyboard, 'F1'],
    ['about', '关于 OpenLilt', Info],
  ],
}
export const menus = Object.fromEntries(
  Object.entries(menusConfig).map(([key, rows]) => [
    key,
    rows.map((row) =>
      row ? { id: row[0], label: row[1], icon: row[2], key: row[3], alt: row[4] } : null,
    ),
  ]),
) as Record<string, (Action | null)[]>
export const actions = Object.values(menus)
  .flat()
  .filter((a): a is Action => a !== null)
export const getAction = (key: string) => actions.find((a) => a.id === key)!
export function checked(d: Desk, key: string) {
  if (key === 'source') return d.active.source
  if (key === 'sidebar') return d.prefs.sidebar !== 'closed'
  if (key === 'focus') return d.focused
  if (key === 'typewriter') return d.typewriter
  if (key === 'wrap') return d.prefs.wrap
  if (key === 'files' || key === 'outline') return key === d.prefs.sidebar
  return key === 'theme.' + d.prefs.theme
}
const map: Record<string, string> = { 'Ctrl+Tab': 'nextTab', 'Ctrl+Shift+Tab': 'prevTab' }
for (const a of actions) {
  if (a.key) map[a.key] = a.id
  if (a.alt) map[a.alt] = a.id
}
const symbols: Record<string, string> = {
  Slash: '/',
  Backquote: '`',
  BracketLeft: '[',
  BracketRight: ']',
  Equal: '=',
  Minus: '-',
  Comma: ',',
  NumpadAdd: '=',
  NumpadSubtract: '-',
}
export function shortcut(e: KeyboardEvent) {
  if (e.isComposing || e.keyCode === 229) return
  const key = symbols[e.code] || e.code.replace(/^(?:Key|Digit|Numpad)/, '')
  const id =
    map[
      (e.ctrlKey || e.metaKey ? 'Ctrl+' : '') +
        (e.altKey ? 'Alt+' : '') +
        (e.shiftKey ? 'Shift+' : '') +
        key
    ]
  if (!id || ['cut', 'copy', 'paste', 'selectAll', 'undo', 'redo', 'quit'].includes(id)) return
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
    if (
      ![
        'save',
        'saveAs',
        'new',
        'open',
        'close',
        'nextTab',
        'prevTab',
        'search',
        'source',
        'settings',
        'commands',
        'fullscreen',
      ].includes(id)
    )
      return
  }
  return id
}
