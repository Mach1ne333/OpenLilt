import type { MarkdownConfig } from '@lezer/markdown'
import type { Text } from '@codemirror/state'

export type Heading = { level: number; title: string; pos: number; line: number }
export function unmark(text: string) {
  return text
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/([*~`]|==|__)/g, '')
    .replace(/\s+#+$/, '')
    .trim()
}
export function countWords(text: string) {
  const cleaned = text.replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/^\s*```\S*/gm, '')
  return (
    cleaned.match(
      /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]|(?:(?![\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}])[\p{L}\p{N}_])+/gu,
    )?.length || 0
  )
}
export function mediaUrl(id: string, raw: string) {
  if (/^data:image\/(?:png|gif|jpeg|avif|webp|bmp);base64,/i.test(raw)) return raw
  if (/^[a-z][a-z\d+.-]*:|^[\\/]/i.test(raw)) return ''
  let path = raw.split('#')[0].split('?')[0]
  try {
    path = decodeURIComponent(path)
  } catch {
    /* literal percent */
  }
  return 'openlilt://app/media/' + encodeURIComponent(id) + '?path=' + encodeURIComponent(path)
}
// Inline parsing is shared by CodeMirror and the export renderer. Dollar math
// follows common Markdown rules so "$12 and $35" stays ordinary text.
export function inlineEnd(text: string, at: number, marker: string) {
  const start = at + marker.length
  if (!text[start] || /\s/.test(text[start]) || text.startsWith(marker, start)) return -1
  for (let i = start; i < text.length; i++) {
    if (text[i] === '\n') return -1
    if (text[i] === '\\') {
      i++
      continue
    }
    if (text.startsWith(marker, i)) {
      if (/\s/.test(text[i - 1]) || (marker === '$' && /\d/.test(text[i + 1] || ''))) return -1
      return i + marker.length
    }
  }
  return -1
}
export const liveSyntax: MarkdownConfig = {
  defineNodes: [
    'Formula',
    'Marker',
    { name: 'DisplayFormula', block: true },
    { name: 'Contents', block: true },
  ],
  parseInline: [
    {
      name: 'InlineExtras',
      parse(cx, next, pos) {
        const marker = next === 36 ? '$' : next === 61 && cx.char(pos + 1) === 61 ? '==' : ''
        if (!marker) return -1
        const end = inlineEnd(cx.text, pos - cx.offset, marker)
        if (end === -1) return -1
        return cx.addElement(cx.elt(marker === '$' ? 'Formula' : 'Marker', pos, cx.offset + end))
      },
    },
  ],
  parseBlock: [
    {
      name: 'Contents',
      parse(cx, line) {
        if (!/^\[toc\]\s*$/i.test(line.text) || cx.depth > 1) return false
        const start = cx.lineStart,
          end = start + line.text.length
        cx.nextLine()
        cx.addElement(cx.elt('Contents', start, end))
        return true
      },
    },
    {
      name: 'DisplayFormula',
      parse(cx, line) {
        if (!/^\s{0,3}\$\$/.test(line.text)) return false
        const start = cx.lineStart
        const first = line.text.trim()
        let end = start + line.text.length
        if (first.length > 2 && first.endsWith('$$')) {
          cx.nextLine()
        } else {
          while (cx.nextLine()) {
            end = cx.lineStart + line.text.length
            if (line.text.trim().endsWith('$$')) {
              cx.nextLine()
              break
            }
          }
        }
        cx.addElement(cx.elt('DisplayFormula', start, end))
        return true
      },
      endLeaf(_, line) {
        return /^\s{0,3}\$\$/.test(line.text)
      },
    },
  ],
}
export function headingAt(doc: Text, from: number, level: number): Heading {
  const line = doc.lineAt(from)
  return {
    pos: from,
    line: line.number,
    level,
    title: unmark(line.text.replace(/^ {0,3}#{1,6}(?:\s+|$)/, '')) || '无标题',
  }
}
export function activeHeading(headings: Heading[], pos: number) {
  let lo = 0,
    hi = headings.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (headings[mid].pos <= pos) lo = mid + 1
    else hi = mid
  }
  return lo - 1
}
