import { StateField, type EditorState, type Range } from '@codemirror/state'
import { syntaxTree } from '@codemirror/language'
import { Decoration, EditorView, type WidgetType } from '@codemirror/view'
import { Toc } from './toc'
import { headingAt, type Heading } from './markdown'
import { Bullet, Equation, FencedHeader, Picture, Rule, Task, tableWidget } from './widgets'

export const outlineField = StateField.define<Heading[]>({
  create: outline,
  update(value, tr) {
    return tr.docChanged || syntaxTree(tr.state) !== syntaxTree(tr.startState)
      ? outline(tr.state)
      : value
  },
})
function outline(state: EditorState) {
  const entries: Heading[] = []
  syntaxTree(state).iterate({
    enter(n) {
      if (n.name === 'FencedCode' || n.name === 'CodeBlock') return false
      const match = /^(?:ATX|Setext)Heading(\d)/.exec(n.name)
      if (match) entries.push(headingAt(state.doc, n.from, Number(match[1])))
    },
  })
  return entries
}
export function presentation(id: string) {
  return StateField.define({
    create: (state: EditorState) => decorate(state, id),
    update(value, tr) {
      if (!tr.docChanged && !tr.selection && syntaxTree(tr.startState) === syntaxTree(tr.state))
        return value
      return decorate(tr.state, id)
    },
    provide: (field) => EditorView.decorations.from(field),
  })
}
function decorate(state: EditorState, id: string) {
  const ranges: Range<Decoration>[] = []
  const doc = state.doc
  const selection = state.selection.main
  const head = selection.head
  const touch = (a: number, b: number) => head > a && head < b
  const line = (from: number, cls: string) => ranges.push(Decoration.line({ class: cls }).range(from))
  const mark = (a: number, b: number, cls: string, attributes?: Record<string, string>) => {
    if (a < b) ranges.push(Decoration.mark({ class: cls, attributes }).range(a, b))
  }
  const replace = (from: number, to: number, widget?: WidgetType, block = false) => {
    if (from < to) ranges.push(Decoration.replace({ widget, block }).range(from, to))
  }
  const insert = (p: number, widget: WidgetType) =>
    ranges.push(Decoration.widget({ widget, side: 1 }).range(p))
  const text = (from: number, to: number) => state.sliceDoc(from, to)
  const accents: Record<string, string> = {
    StrongEmphasis: 'strong',
    Emphasis: 'em',
    Strikethrough: 'strike',
    InlineCode: 'code',
    Marker: 'marker',
  }
  syntaxTree(state).iterate({
    enter(n) {
      const { name, from: a, to: b } = n
      if (b <= a) return
      if (name === 'FencedCode') {
        const start = doc.lineAt(a),
          end = doc.lineAt(b)
        const closed = end.number !== start.number && /^\s*(?:`{3,}|~{3,})\s*$/.test(end.text)
        for (let i = start.number; i <= end.number; i++) {
          const content = doc.line(i)
          const header = i === start.number,
            footer = i === end.number && closed
          line(
            content.from,
            'code-line' +
              (header ? ' code-first' : '') +
              (i === end.number ? ' code-last' : '') +
              (footer ? ' fence-end' : ''),
          )
          if (header && !(head > a && head <= content.to)) {
            const lang = content.text
              .slice(a - start.from)
              .replace(/^(?:`{3,}|~{3,})/, '')
              .trim()
            replace(a, content.to, new FencedHeader(a, b, lang))
          }
          if (footer && !(head >= content.from && head <= content.to)) {
            replace(content.from, content.to)
            line(content.from, 'concealed-end')
          }
        }
        return false
      }
      if (name === 'CodeBlock') {
        for (let i = doc.lineAt(a).number; i <= doc.lineAt(b).number; i++)
          line(doc.line(i).from, 'code-line')
        return false
      }
      if (name === 'DisplayFormula' || name === 'Formula') {
        const display = name === 'DisplayFormula',
          size = display ? 2 : 1
        const raw = text(a, b).trim()
        if (!raw.endsWith(display ? '$$' : '$') || raw.length <= size * 2) return false
        const tex = raw.slice(size, -size)
        if (!touch(a, b)) replace(a, b, new Equation(a, tex, display), display)
        else {
          mark(a, b, 'formula-source')
          if (display) insert(b, new Equation(a, tex, true))
        }
        return false
      }
      if (name === 'Contents') {
        if (!touch(a, b)) replace(a, b, new Toc(a, state.field(outlineField)), true)
        return false
      }
      if (name === 'Table') {
        if (
          !touch(a, b) &&
          !(head === b && b === doc.length) &&
          doc.lineAt(a).from === a &&
          doc.lineAt(b).to === b
        ) {
          const widget = tableWidget(id, a, text(a, b))
          if (widget) replace(a, b, widget, true)
        } else {
          for (let i = doc.lineAt(a).number; i <= doc.lineAt(b).number; i++)
            line(doc.line(i).from, 'table-source')
        }
        return false
      }
      if (name === 'HorizontalRule') {
        if (!touch(a, b)) replace(a, b, new Rule(a))
        return false
      }
      if (name === 'Image') {
        const link = n.node.getChild('URL')
        if (!link) return false
        const url = text(link.from, link.to).replace(/^<|>$/g, '')
        const alt = text(a, b).match(/^!\[(.*?)\]/)?.[1] || ''
        const block = doc.lineAt(a).text.trim() === text(a, b)
        if (!touch(a, b)) replace(a, b, new Picture(id, a, url, alt, block))
        else {
          mark(a, b, 'md-format')
          if (block) insert(b, new Picture(id, a, url, alt, block))
        }
        return false
      }
      if (name === 'Link' || name === 'Autolink') {
        const link = n.node.getChild('URL')
        if (!link) return
        const url = text(link.from, link.to).replace(/^<|>$/g, '')
        mark(a, b, 'md-link', { 'data-href': url, title: 'Ctrl + 单击打开 ' + url })
        if (!touch(a, b)) {
          if (name === 'Link') {
            const brackets = n.node.getChildren('LinkMark')
            if (brackets.length > 1 && brackets[1].from > a + 1) {
              replace(a, a + 1)
              replace(brackets[1].from, b)
            }
          } else {
            replace(a, a + 1)
            replace(b - 1, b)
          }
        } else mark(link.from, link.to, 'md-format')
      }
      if (name === 'URL' && n.node.parent?.name === 'Paragraph') {
        const url = text(a, b)
        mark(a, b, 'md-link', {
          'data-href': url.startsWith('www.') ? 'https://' + url : url,
          title: 'Ctrl + 单击打开',
        })
      }
      if (name in accents) {
        const node = n.node
        const width = name === 'Marker' ? 2 : (node.firstChild?.to ?? a + 1) - a
        if (!touch(a, b) && b - a > 2 * width) {
          replace(a, a + width)
          replace(b - width, b)
        } else {
          mark(a, a + width, 'md-format')
          mark(b - width, b, 'md-format')
        }
        mark(a, b, 'md-' + accents[name])
        if (name === 'InlineCode' || name === 'Marker') return false
      }
      if (/^(ATX|Setext)Heading\d$/.test(name)) {
        const start = doc.lineAt(a)
        line(start.from, 'heading h' + name.slice(-1))
        for (const marker of n.node.getChildren('HeaderMark')) {
          const end =
            marker.from === a && text(marker.to, marker.to + 1) === ' ' ? marker.to + 1 : marker.to
          if (head > marker.from && head <= marker.to) mark(marker.from, marker.to, 'md-format')
          else replace(marker.from, end)
        }
      }
      if (name === 'Blockquote') {
        for (let i = doc.lineAt(a).number; i <= doc.lineAt(b).number; i++)
          line(doc.line(i).from, 'quote')
      }
      if (name === 'QuoteMark' && !(head > a && head <= b))
        replace(a, text(b, b + 1) === ' ' ? b + 1 : b)
      if (name === 'ListMark') {
        const task = /^\s+\[[ xX]\]\s/.test(text(b, Math.min(doc.lineAt(b).to, b + 8)))
        const first = doc.lineAt(a)
        line(first.from, 'list-line')
        if (task) replace(a, text(b, b + 1) === ' ' ? b + 1 : b)
        else if (/^[-+*]$/.test(text(a, b)) && head !== b) replace(a, b, new Bullet())
        else mark(a, b, 'list-number')
      }
      if (name === 'TaskMarker') {
        const checked = text(a, b).toLowerCase() === '[x]'
        if (!touch(a, b)) replace(a, b, new Task(a, checked))
        if (checked) mark(b, doc.lineAt(b).to, 'done')
      }
    },
  })
  return Decoration.set(ranges, true)
}
export const focusLines = EditorView.decorations.compute(['selection', 'doc'], (state) => {
  const line = state.doc.lineAt(state.selection.main.head)
  return Decoration.set([Decoration.line({ class: 'writing-line' }).range(line.from)])
})
