import { EditorState, EditorSelection, Compartment, Prec } from '@codemirror/state'
import {
  EditorView,
  keymap,
  lineNumbers,
  placeholder,
  highlightActiveLine,
  type ViewUpdate,
} from '@codemirror/view'
import {
  markdown,
  insertNewlineContinueMarkupCommand,
  deleteMarkupBackward,
} from '@codemirror/lang-markdown'
import { languages } from '@codemirror/language-data'
import { GFM } from '@lezer/markdown'
import {
  syntaxHighlighting,
  HighlightStyle,
  bracketMatching,
  indentUnit,
  syntaxTree,
} from '@codemirror/language'
import { tags as t } from '@lezer/highlight'
import { search, searchKeymap } from '@codemirror/search'
import {
  insertNewline,
  defaultKeymap,
  history,
  historyKeymap,
  indentLess,
  indentMore,
  insertTab,
} from '@codemirror/commands'
import { pasteAsMarkdown } from './paste'
import { liveSyntax } from './markdown'
import { presentation, outlineField, focusLines } from './decorations'
import { newGrid, writeGrid } from './table'
import type { Preferences } from './types'

const colors = HighlightStyle.define([
  { tag: [t.heading, t.strong], fontWeight: 'bold' },
  { tag: t.emphasis, fontStyle: 'italic' },
  {
    tag: [t.keyword, t.controlKeyword, t.modifier, t.operatorKeyword, t.definitionKeyword],
    color: 'var(--syn-violet)',
  },
  { tag: [t.string, t.special(t.string), t.regexp, t.attributeValue], color: 'var(--syn-green)' },
  { tag: [t.typeName, t.className, t.tagName, t.namespace, t.annotation], color: 'var(--syn-red)' },
  {
    tag: [t.function(t.variableName), t.function(t.propertyName), t.definition(t.name), t.attributeName],
    color: 'var(--syn-blue)',
  },
  { tag: [t.constant(t.name), t.number, t.bool, t.null, t.atom, t.literal], color: 'var(--syn-ochre)' },
  { tag: [t.comment, t.processingInstruction], color: 'var(--subtle)', fontStyle: 'italic' },
  { tag: [t.link, t.url], color: 'var(--accent)' },
])
export const mode = new Compartment()
export const options = new Compartment()
export function appearance(id: string, source: boolean) {
  return source
    ? [
        lineNumbers(),
        highlightActiveLine(),
        bracketMatching(),
        EditorView.editorAttributes.of({ class: 'source-mode' }),
      ]
    : [presentation(id), focusLines, EditorView.editorAttributes.of({ class: 'live-mode' })]
}
export function editingOptions(prefs: Preferences) {
  return [
    prefs.wrap ? EditorView.lineWrapping : [],
    EditorView.contentAttributes.of({
      spellcheck: String(prefs.spell),
      'aria-label': 'Markdown 编辑区',
      autocapitalize: 'off',
    }),
  ]
}
const zh = {
  Find: '查找',
  Replace: '替换',
  next: '下一个',
  previous: '上一个',
  all: '全部选中',
  'match case': '区分大小写',
  'by word': '全词',
  regexp: '正则',
  replace: '替换',
  'replace all': '全部替换',
  close: '关闭',
  'Go to line': '转到行',
  go: '跳转',
  'replaced $ matches': '已替换 $ 项',
  'current match': '当前匹配',
}
export type Hooks = {
  change: (update: ViewUpdate) => void
  image: (file: File) => void
  link: (url: string) => void
  drop: (files: File[]) => void
  prefs: () => Preferences
  typewriter: () => boolean
}
export function editorState(id: string, doc: string, prefs: Preferences, hooks: Hooks, source = false) {
  return EditorState.create({
    doc,
    extensions: [
      markdown({
        extensions: [GFM, liveSyntax],
        codeLanguages: languages,
        addKeymap: false,
        completeHTMLTags: false,
      }),
      syntaxHighlighting(colors),
      outlineField,
      history({ minDepth: 140 }),
      indentUnit.of('  '),
      options.of(editingOptions(prefs)),
      mode.of(appearance(id, source)),
      search({ top: true }),
      EditorState.phrases.of(zh),
      placeholder('开始写作…'),
      Prec.highest(
        keymap.of([
          {
            key: 'End',
            run: (view) => logicalEnd(view, false),
            shift: (view) => logicalEnd(view, true),
          },
          { key: 'Mod-Enter', run: exitBlock },
          { key: 'Enter', run: continueBlock, shift: insertNewline },
          { key: 'Enter', run: insertNewlineContinueMarkupCommand({ nonTightLists: false }) },
          { key: 'Enter', run: (view) => hooks.prefs().paragraphs && paragraph(view) },
          { key: 'Backspace', run: deleteMarkupBackward },
          {
            key: 'Tab',
            run: (view) => {
              const line = view.state.doc.lineAt(view.state.selection.main.head).text
              if (!view.state.selection.main.empty || /^\s*(?:\d+[.)]|[-+*])\s/.test(line))
                return indentMore(view)
              return insertTab(view)
            },
            shift: indentLess,
          },
        ]),
      ),
      keymap.of([...searchKeymap, ...historyKeymap, ...defaultKeymap]),
      EditorView.updateListener.of((update) => {
        hooks.change(update)
        if (hooks.typewriter() && (update.docChanged || update.selectionSet)) {
          const view = update.view
          requestAnimationFrame(() => {
            if (!view.dom.isConnected || !view.hasFocus) return
            view.dispatch({
              effects: EditorView.scrollIntoView(view.state.selection.main.head, { y: 'center' }),
            })
          })
        }
      }),
      EditorView.domEventHandlers({
        paste(event, view) {
          if (view.dom.hasAttribute('data-plain-paste')) {
            view.dom.removeAttribute('data-plain-paste')
            return false
          }
          if (
            event.clipboardData &&
            hooks.prefs().richPaste &&
            view.dom.classList.contains('live-mode') &&
            !inBlock(view)
          ) {
            const md = pasteAsMarkdown(event.clipboardData)
            if (md) {
              event.preventDefault()
              const { from, to } = view.state.selection.main
              const before = md.block && view.state.doc.lineAt(from).from !== from ? '\n\n' : ''
              const after =
                md.block && (to === view.state.doc.length || view.state.sliceDoc(to, to + 2) !== '\n\n')
                  ? '\n\n'
                  : ''
              const insert = before + md.value + after
              view.dispatch(view.state.replaceSelection(insert), {
                scrollIntoView: true,
                userEvent: 'input.paste',
              })
              return true
            }
          }
          const file = Array.from(event.clipboardData?.files || []).find((f) =>
            f.type.startsWith('image/'),
          )
          if (!file) return false
          event.preventDefault()
          hooks.image(file)
          return true
        },
        drop(event) {
          const files = Array.from(event.dataTransfer?.files || [])
          if (!files.length) return false
          event.preventDefault()
          event.stopPropagation()
          hooks.drop(files)
          return true
        },
        mousedown(event) {
          const link = (event.target as Element).closest<HTMLElement>('[data-href]')
          if (!link?.dataset.href || (!event.ctrlKey && !event.metaKey)) return false
          event.preventDefault()
          hooks.link(link.dataset.href)
          return true
        },
      }),
    ],
  })
}
function inBlock(view: EditorView) {
  const { state } = view
  const head = state.selection.main.head
  let node = syntaxTree(state).resolveInner(head, -1)
  if (node.name === 'Document') node = syntaxTree(state).resolveInner(head, 1)
  while (node.parent) {
    if (
      [
        'FencedCode',
        'CodeBlock',
        'DisplayFormula',
        'Table',
        'HTMLBlock',
        'InlineCode',
        'Formula',
      ].includes(node.name)
    )
      return node
    node = node.parent
  }
  return null
}
function exitBlock(view: EditorView) {
  const block = inBlock(view)
  if (!block || block.name === 'InlineCode' || block.name === 'Formula') return false
  const { state } = view
  const last = state.doc.lineAt(block.to)
  const next = last.number < state.doc.lines ? state.doc.line(last.number + 1) : null
  const add = next?.length === 0 ? '' : next ? '\n' : '\n\n'
  const place = last.to + (next ? 1 : 2)
  view.dispatch({
    changes: { from: last.to, insert: add },
    selection: { anchor: place },
    scrollIntoView: true,
    userEvent: 'input',
  })
  return true
}
function paragraph(view: EditorView) {
  if (!view.dom.classList.contains('live-mode')) return false
  const { state } = view
  const { head, empty } = state.selection.main
  const line = state.doc.lineAt(head)
  if (
    !empty ||
    !line.text.trim() ||
    /^\s*(?:[>|\t]|```|~~~|\$\$|[-*+]\s|\d+[.)]\s)/.test(line.text) ||
    line.text.includes('|')
  )
    return false
  const block = inBlock(view)
  if (block && !(block.to === head && ['InlineCode', 'Formula'].includes(block.name))) return false
  view.dispatch({
    changes: { from: head, insert: '\n\n' },
    selection: { anchor: head + 2 },
    scrollIntoView: true,
    userEvent: 'input',
  })
  return true
}
function logicalEnd(view: EditorView, extend: boolean) {
  if (!view.dom.classList.contains('live-mode')) return false
  const { state } = view
  const { anchor, head } = state.selection.main
  const end = state.doc.lineAt(head).to
  view.dispatch({
    selection: { anchor: extend ? anchor : end, head: end },
    scrollIntoView: true,
    userEvent: 'select',
  })
  return true
}
function continueBlock(view: EditorView) {
  const { state } = view,
    { head, empty } = state.selection.main
  const line = state.doc.lineAt(head)
  if (!empty) return false
  if (head !== line.to) {
    // A cursor at the last visible letter may sit just inside a closing
    // emphasis mark. Finish the span before starting the next paragraph.
    const tail = state.sliceDoc(head, line.to)
    if (view.dom.classList.contains('live-mode') && /^(?:\*{1,3}|_{1,3}|~~|==|`{1,2}|\$)$/.test(tail)) {
      const token = syntaxTree(state).resolveInner(head, -1)
      if (
        token.to === line.to &&
        ['StrongEmphasis', 'Emphasis', 'Strikethrough', 'InlineCode', 'Formula', 'Marker'].includes(
          token.name,
        )
      ) {
        view.dispatch({
          changes: { from: line.to, insert: '\n' },
          selection: { anchor: line.to + 1 },
          scrollIntoView: true,
          userEvent: 'input',
        })
        return true
      }
    }
    return false
  }
  const fence = /^(\s*)(`{3,}|~{3,})([\w.+#-]*)\s*$/.exec(line.text)
  const math = line.text.trim() === '$$'
  if (!fence && !math) return false
  let parent = syntaxTree(state).resolveInner(head, -1)
  while (parent.parent && parent.name !== 'FencedCode' && parent.name !== 'DisplayFormula')
    parent = parent.parent
  if (parent.from < line.from) return false
  const closer = fence ? fence[1] + fence[2] : '$$'
  for (let i = line.number + 1; i <= state.doc.lines; i++)
    if (state.doc.line(i).text.trim() === closer.trim()) return false
  view.dispatch({
    changes: { from: head, insert: '\n\n' + closer },
    selection: { anchor: head + 1 },
    scrollIntoView: true,
    userEvent: 'input',
  })
  return true
}
export function selectionText(view: EditorView) {
  const { from, to } = view.state.selection.main
  return view.state.sliceDoc(from, to)
}
function apply(view: EditorView, from: number, to: number, insert: string, start: number, end = start) {
  view.dispatch({
    changes: { from, to, insert },
    selection: EditorSelection.single(from + start, from + end),
    scrollIntoView: true,
    userEvent: 'input.format',
  })
  view.focus()
}
export function surround(view: EditorView, marker: string) {
  const { state } = view
  const { from, to } = state.selection.main
  const len = marker.length
  const value = selectionText(view)
  if (
    from >= len &&
    state.sliceDoc(from - len, from) === marker &&
    state.sliceDoc(to, to + len) === marker
  ) {
    apply(view, from - len, to + len, value, 0, value.length)
  } else if (value.startsWith(marker) && value.endsWith(marker) && value.length >= 2 * len) {
    const inner = value.slice(len, -len)
    apply(view, from, to, inner, 0, inner.length)
  } else apply(view, from, to, marker + value + marker, len, len + value.length)
}
export function prefix(view: EditorView, kind: string) {
  const state = view.state
  const { from, to } = state.selection.main
  const start = state.doc.lineAt(from)
  const end = state.doc.lineAt(to > from && state.doc.lineAt(to).from === to ? to - 1 : to)
  const values = state.sliceDoc(start.from, end.to).split('\n')
  const heading = kind.match(/^h([0-6])$/)
  const prefixAt = (i: number) =>
    heading
      ? heading[1] === '0'
        ? ''
        : '#'.repeat(+heading[1]) + ' '
      : kind === 'ol'
        ? String(i + 1) + '. '
        : kind === 'ul'
          ? '- '
          : kind === 'task'
            ? '- [ ] '
            : kind === 'quote'
              ? '> '
              : ''
  const remove = values.every((line, i) => line.startsWith(prefixAt(i)))
  const result = values
    .map((line, i) => {
      if (heading) return (remove ? '' : prefixAt(i)) + line.replace(/^#{1,6}(?:\s+|$)/, '')
      if (remove) return line.slice(prefixAt(i).length)
      if (kind === 'quote') return '> ' + line
      return prefixAt(i) + line.replace(/^(?:[-*+] (?:\[[ xX]\] )?|\d+\. )/, '')
    })
    .join('\n')
  const anchor =
    values.length === 1 && from === to
      ? Math.max(0, Math.min(result.length, from - start.from + result.length - values[0].length))
      : result.length
  apply(view, start.from, end.to, result, anchor)
}
export function insertBlock(view: EditorView, kind: string, lang = '', rows = 3, cols = 3) {
  const { state } = view
  const { from, to } = state.selection.main
  const first = state.doc.lineAt(from),
    last = state.doc.lineAt(to)
  const value = selectionText(view)
  const before =
    from > first.from ? '\n\n' : first.number > 1 && state.doc.line(first.number - 1).length ? '\n' : ''
  const after = to < last.to || kind === 'table' || kind === 'toc' ? '\n\n' : '\n'
  const content =
    kind === 'codeblock'
      ? '```' + lang + '\n' + value + '\n```'
      : kind === 'math'
        ? '$$\n' + value + '\n$$'
        : kind === 'table'
          ? writeGrid(newGrid(rows, cols))
          : kind === 'toc'
            ? '[TOC]'
            : '---'
  const raw = before + content + after
  const anchor =
    kind === 'codeblock' || kind === 'math'
      ? before.length + content.indexOf('\n') + 1 + value.length
      : raw.length
  apply(view, from, to, raw, anchor)
}
export function insertValue(view: EditorView, value: string) {
  const { from, to } = view.state.selection.main
  apply(view, from, to, value, value.length)
}
