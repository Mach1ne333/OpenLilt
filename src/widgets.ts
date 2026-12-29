import { WidgetType, EditorView } from '@codemirror/view'
import { formula, renderInline } from './render'
import { readGrid, transform, writeGrid, type Grid, type TableOp } from './table'
import { mediaUrl } from './markdown'
function element<K extends keyof HTMLElementTagNameMap>(name: K, cls: string, text?: string) {
  const dom = document.createElement(name)
  dom.className = cls
  if (text) dom.textContent = text
  return dom
}
function jump(view: EditorView, position: number) {
  view.dispatch({ selection: { anchor: position }, scrollIntoView: true })
  view.focus()
}
export class Bullet extends WidgetType {
  toDOM() {
    return element('span', 'list-bullet', '•')
  }
  eq() {
    return true
  }
  ignoreEvent() {
    return false
  }
}
export class Task extends WidgetType {
  constructor(
    readonly pos: number,
    readonly checked: boolean,
  ) {
    super()
  }
  eq(other: Task) {
    return this.pos === other.pos && this.checked === other.checked
  }
  toDOM(view: EditorView) {
    const el = element('input', 'task-marker')
    el.type = 'checkbox'
    el.checked = this.checked
    el.ariaLabel = this.checked ? '标记为未完成' : '标记为完成'
    el.addEventListener('mousedown', (e) => e.preventDefault())
    el.addEventListener('change', () => {
      view.dispatch({
        changes: { from: this.pos + 1, to: this.pos + 2, insert: el.checked ? 'x' : ' ' },
        userEvent: 'input',
      })
      view.focus()
    })
    return el
  }
}
export class Rule extends WidgetType {
  constructor(readonly pos: number) {
    super()
  }
  eq(other: Rule) {
    return this.pos === other.pos
  }
  toDOM(view: EditorView) {
    const el = element('span', 'rule')
    el.onclick = () => jump(view, this.pos + 1)
    return el
  }
}
export class FencedHeader extends WidgetType {
  constructor(
    readonly pos: number,
    readonly end: number,
    readonly lang: string,
  ) {
    super()
  }
  eq(other: FencedHeader) {
    return other.pos === this.pos && other.end === this.end && other.lang === this.lang
  }
  toDOM(view: EditorView) {
    const bar = element('span', 'fence-top')
    const lang = element('button', 'fence-lang', this.lang || '纯文本')
    lang.title = '编辑代码语言'
    lang.onclick = () => jump(view, view.state.doc.lineAt(this.pos).to)
    const copy = element('button', 'copy-code', '复制')
    copy.title = '复制代码内容'
    copy.onclick = async () => {
      const doc = view.state.doc
      const first = doc.lineAt(this.pos),
        last = doc.lineAt(this.end)
      const closed = /^\s*(?:```|~~~)/.test(last.text) && first.number !== last.number
      const end = closed ? Math.max(first.to + 1, last.from - 1) : this.end
      try {
        await navigator.clipboard.writeText(doc.sliceString(Math.min(first.to + 1, doc.length), end))
        copy.textContent = '已复制'
      } catch {
        copy.textContent = '复制失败'
      }
      setTimeout(() => {
        copy.textContent = '复制'
      }, 1500)
    }
    bar.append(lang, copy)
    return bar
  }
}
export class Picture extends WidgetType {
  constructor(
    readonly id: string,
    readonly pos: number,
    readonly url: string,
    readonly title: string,
    readonly block: boolean,
  ) {
    super()
  }
  eq(other: Picture) {
    return (
      this.id === other.id &&
      this.pos === other.pos &&
      this.url === other.url &&
      this.title === other.title &&
      this.block === other.block
    )
  }
  toDOM(view: EditorView) {
    const box = element('span', this.block ? 'picture wide-picture' : 'picture')
    const img = element('img', '')
    img.alt = this.title
    img.draggable = false
    const src = mediaUrl(this.id, this.url)
    const missing = () => {
      box.replaceChildren(
        element(
          'span',
          'image-missing',
          (src ? '图片不可用' : '外部图片未加载') + ' · ' + (this.title || this.url.slice(0, 80)),
        ),
      )
      view.requestMeasure()
    }
    if (src) {
      img.onload = () => view.requestMeasure()
      img.onerror = missing
      box.append(img)
      img.src = src
    } else missing()
    box.title = '点击编辑图片链接'
    box.onclick = () => jump(view, this.pos + 2)
    return box
  }
}
export class Equation extends WidgetType {
  constructor(
    readonly pos: number,
    readonly tex: string,
    readonly display: boolean,
  ) {
    super()
  }
  eq(other: Equation) {
    return this.pos === other.pos && this.tex === other.tex && this.display === other.display
  }
  toDOM(view: EditorView) {
    const el = element('span', this.display ? 'equation display-math' : 'equation')
    el.innerHTML = formula(this.tex, this.display)
    el.title = '点击编辑公式'
    el.onclick = () => jump(view, this.pos + (this.display ? 2 : 1))
    return el
  }
}

const tableActions: [TableOp | 'source', string, string][] = [
  ['row+', '＋行', '在下方添加行'],
  ['row-', '－行', '删除当前行'],
  ['col+', '＋列', '在右侧添加列'],
  ['col-', '－列', '删除当前列'],
  ['left', '左', '整列左对齐'],
  ['center', '中', '整列居中'],
  ['right', '右', '整列右对齐'],
  ['source', '</>', '编辑表格源码'],
]
export class TableWidget extends WidgetType {
  constructor(
    readonly id: string,
    readonly pos: number,
    readonly text: string,
    readonly grid: Grid,
  ) {
    super()
  }
  eq(other: TableWidget) {
    return this.pos === other.pos && this.text === other.text && this.id === other.id
  }
  get estimatedHeight() {
    return this.grid.cells.length * 45 + 8
  }
  // Keep a focused input alive across transactions, including IME composition.
  updateDOM(dom: HTMLElement, _view: EditorView, old: this) {
    return this.id === old.id && this.pos === old.pos && dom.dataset.raw === this.text
  }
  toDOM(view: EditorView) {
    const root = element('div', 'lilt-grid')
    const panel = element('div', 'table-actions')
    const scroller = element('div', 'table-scroll')
    const table = element('table', '')
    scroller.append(table)
    root.append(panel, scroller)
    const grid = structuredClone(this.grid)
    let r = 0,
      c = 0
    let current = this.text
    let focused: HTMLInputElement | null = null
    const commit = () => {
      const raw = writeGrid(grid)
      if (raw === current || !root.isConnected) return
      const to = this.pos + current.length
      if (view.state.sliceDoc(this.pos, to) !== current) return
      root.dataset.raw = raw
      current = raw
      view.dispatch({ changes: { from: this.pos, to, insert: raw }, userEvent: 'input.table' })
    }
    const focus = (row: number, col: number, select = false) => {
      const cell = table.rows[row]?.cells[col]
      if (!cell || focused?.parentElement === cell) return
      focused?.blur()
      r = row
      c = col
      const input = element('input', 'cell-editor')
      input.value = grid.cells[row][col]
      input.ariaLabel = `第 ${row + 1} 行，第 ${col + 1} 列`
      focused = input
      cell.classList.add('editing')
      cell.append(input)
      let edited = false
      input.oninput = () => {
        edited = true
        grid.cells[row][col] = input.value
        const content = cell.querySelector('.cell-text')!
        content.textContent = input.value || ' '
        commit()
      }
      input.onblur = () => {
        if (focused === input) focused = null
        grid.cells[row][col] = input.value.trim()
        cell.classList.remove('editing')
        input.remove()
        const content = cell.querySelector('.cell-text')
        if (content) content.innerHTML = renderInline(grid.cells[row][col], this.id) || '&nbsp;'
        if (
          edited &&
          root.isConnected &&
          view.state.sliceDoc(this.pos, this.pos + current.length) === current
        )
          commit()
      }
      input.onkeydown = (e) => {
        if (e.isComposing || e.keyCode === 229) return
        if (e.key === 'Escape' || ((e.ctrlKey || e.metaKey) && e.key === 'Enter')) {
          e.preventDefault()
          e.stopPropagation()
          input.blur()
          const end = this.pos + current.length
          const tail = view.state.sliceDoc(end, end + 2)
          const add = tail === '\n\n' ? '' : tail.startsWith('\n') ? '\n' : '\n\n'
          if (add)
            view.dispatch({
              changes: { from: end, insert: add },
              selection: { anchor: end + 2 },
              scrollIntoView: true,
            })
          else jump(view, end + 2)
          view.focus()
        } else if (
          e.key === 'Tab' ||
          e.key === 'Enter' ||
          e.key === 'ArrowDown' ||
          e.key === 'ArrowUp'
        ) {
          e.preventDefault()
          e.stopPropagation()
          let nextR = r,
            nextC = c
          if (e.key === 'Tab') {
            nextC += e.shiftKey ? -1 : 1
            if (nextC < 0) {
              nextC = grid.align.length - 1
              nextR--
            }
            if (nextC >= grid.align.length) {
              nextC = 0
              nextR++
            }
          } else nextR += e.shiftKey || e.key === 'ArrowUp' ? -1 : 1
          if (nextR < 0) return
          if (nextR >= grid.cells.length) {
            if (e.key === 'ArrowDown') return
            input.blur()
            transform(grid, 'row+', r, c)
            commit()
            paint()
          }
          focus(nextR, nextC, true)
        }
      }
      input.focus()
      if (select) input.select()
    }
    const paint = () => {
      table.replaceChildren()
      grid.cells.forEach((row, i) => {
        const tr = table.insertRow()
        row.forEach((value, j) => {
          const cell = document.createElement(i === 0 ? 'th' : 'td')
          tr.append(cell)
          if (grid.align[j] !== 'default') cell.style.textAlign = grid.align[j]
          const text = element('div', 'cell-text')
          text.innerHTML = renderInline(value, this.id) || '&nbsp;'
          cell.append(text)
          cell.onmousedown = (e) => {
            if (e.target instanceof HTMLInputElement) return
            if (e.button === 0) {
              e.preventDefault()
              focus(i, j)
            }
          }
        })
      })
      view.requestMeasure()
    }
    for (const [action, label, title] of tableActions) {
      const control = element('button', '', label)
      control.title = title
      control.onmousedown = (e) => e.preventDefault()
      control.onclick = () => {
        focused?.blur()
        if (action === 'source') {
          jump(view, this.pos + 1)
          return
        }
        const next = transform(grid, action, r, c)
        commit()
        paint()
        focus(next.r, next.c)
      }
      panel.append(control)
    }
    paint()
    return root
  }
}
export function tableWidget(id: string, pos: number, value: string) {
  const grid = readGrid(value)
  if (!grid || grid.cells.length * grid.align.length > 1500) return null
  return new TableWidget(id, pos, value, grid)
}
