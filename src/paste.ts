import DOMPurify from 'dompurify'
import Turndown from 'turndown'
import { writeGrid } from './table'
import { parseTSV } from './tsv'

const service = new Turndown({
  headingStyle: 'atx',
  codeBlockStyle: 'fenced',
  bulletListMarker: '-',
  emDelimiter: '*',
  hr: '---',
})
service.addRule('strike', {
  filter: (node) => /^(?:S|DEL|STRIKE)$/.test(node.nodeName),
  replacement: (s) => '~~' + s + '~~',
})
service.addRule('mark', { filter: ['mark'], replacement: (s) => '==' + s + '==' })
service.addRule('table', {
  filter: 'table',
  replacement(_, node) {
    const table = node as HTMLTableElement
    const cells = Array.from(table.rows, (row) =>
      Array.from(row.cells, (cell) => cell.textContent?.replace(/\s+/g, ' ').trim() || ''),
    )
    if (!cells.length || !cells[0].length) return ''
    const columns = Math.max(...cells.map((r) => r.length))
    for (const row of cells) while (row.length < columns) row.push('')
    return '\n\n' + writeGrid({ cells, align: Array(columns).fill('default') }) + '\n\n'
  },
})
const allowed = [
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'b',
  'strong',
  'i',
  'em',
  'a',
  'code',
  'pre',
  'span',
  'p',
  'br',
  'table',
  'thead',
  'tbody',
  'tfoot',
  'tr',
  'td',
  'th',
  'ul',
  'ol',
  'li',
  'blockquote',
  'mark',
  's',
  'del',
  'strike',
  'hr',
  'div',
]
// Prefer structured tables to spreadsheet screenshots. Leave source code,
// plain Markdown and unsupported HTML to CodeMirror's text paste handler.
export function pasteAsMarkdown(data: DataTransfer) {
  const html = data.getData('text/html')
  const plain = data.getData('text/plain')
  if (
    html &&
    html.length < 2_000_000 &&
    /<(?:h[1-6]|b|i|strong|em|a|table|pre|code|blockquote|ul|ol|s|del|mark|strike)(?:\s|>)/i.test(html)
  ) {
    const clean = DOMPurify.sanitize(html, {
      ALLOWED_TAGS: allowed,
      ALLOWED_ATTR: ['href', 'title', 'start', 'class'],
      RETURN_DOM_FRAGMENT: true,
    })
    if (!clean) return null
    for (const el of clean.querySelectorAll('a'))
      if (!/^(?:https?:\/\/|#|mailto:)/i.test(el.getAttribute('href') || '')) el.removeAttribute('href')
    const converted = service.turndown(clean)
    if (converted)
      return {
        value: converted,
        block: !!clean.querySelector('table,ul,ol,pre,blockquote,h1,h2,h3,h4,h5,h6'),
      }
  }
  const grid = parseTSV(plain)
  return grid ? { value: writeGrid(grid), block: true } : null
}
