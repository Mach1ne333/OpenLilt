import { WidgetType, EditorView } from '@codemirror/view'
import type { Heading } from './markdown'
export class Toc extends WidgetType {
  constructor(
    readonly start: number,
    readonly headings: Heading[],
  ) {
    super()
  }
  eq(other: Toc) {
    return (
      other.start === this.start &&
      other.headings.length === this.headings.length &&
      this.headings.every(
        (h, i) =>
          h.title === other.headings[i].title &&
          h.level === other.headings[i].level &&
          h.pos === other.headings[i].pos,
      )
    )
  }
  get estimatedHeight() {
    return 40 + 26 * this.headings.length
  }
  toDOM(view: EditorView) {
    const box = document.createElement('nav')
    box.className = 'doc-toc'
    box.ariaLabel = '文档目录'
    const button = (label: string, pos: number, indent: number) => {
      const link = document.createElement('button')
      link.textContent = label
      link.style.marginLeft = indent + 'em'
      link.onclick = () => {
        view.dispatch({
          selection: { anchor: pos },
          effects: EditorView.scrollIntoView(pos, { y: 'start', yMargin: 28 }),
        })
        view.focus()
      }
      box.append(link)
      return link
    }
    const edit = button('目录', this.start + 1, 0)
    edit.title = '编辑目录标记'
    if (!this.headings.length) edit.textContent = '目录 · 添加标题后自动生成'
    const min = this.headings.reduce((n, h) => Math.min(n, h.level), 6)
    for (const h of this.headings) button(h.title, h.pos, (h.level - min) * 1.2)
    return box
  }
}
