import MarkdownIt from 'markdown-it'
import katex from 'katex'
import hljs from 'highlight.js/lib/common'
import DOMPurify from 'dompurify'
import { mediaUrl, inlineEnd, unmark } from './markdown'

export function formula(tex: string, display: boolean) {
  try {
    return katex.renderToString(tex.trim(), {
      displayMode: display,
      trust: false,
      strict: 'ignore',
      throwOnError: false,
      maxExpand: 700,
      maxSize: 30,
      output: 'htmlAndMathml',
      errorColor: '#c26150',
    })
  } catch {
    return '<code>' + escapeHtml(tex) + '</code>'
  }
}
const md = new MarkdownIt({
  html: false,
  breaks: true,
  linkify: true,
  typographer: false,
  highlight(code, lang) {
    return lang && hljs.getLanguage(lang)
      ? hljs.highlight(code, { language: lang, ignoreIllegals: true }).value
      : ''
  },
})
export const escapeHtml = md.utils.escapeHtml
md.inline.ruler.before('escape', 'lilt-inline', (state, silent) => {
  const marker = state.src[state.pos] === '$' ? '$' : state.src.startsWith('==', state.pos) ? '==' : ''
  if (!marker) return false
  const end = inlineEnd(state.src, state.pos, marker)
  if (end < 0 || end > state.posMax) return false
  if (!silent) {
    const token = state.push(marker === '$' ? 'math_inline' : 'highlight_inline', '', 0)
    token.content = state.src.slice(state.pos + marker.length, end - marker.length)
  }
  state.pos = end
  return true
})
md.block.ruler.before('fence', 'pine_toc', (state, start, _end, silent) => {
  const line = state.src.slice(state.bMarks[start], state.eMarks[start]).trimEnd()
  if (!/^\[toc\]$/i.test(line)) return false
  if (silent) return true
  const token = state.push('pine_toc', 'nav', 0)
  token.map = [start, start + 1]
  state.line = start + 1
  return true
})
md.renderer.rules.pine_toc = (tokens) => {
  const items = tokens.flatMap((t, i) =>
    t.type === 'heading_open'
      ? [
          {
            level: Number(t.tag[1]),
            label: unmark(tokens[i + 1]?.content || ''),
            id: String(t.attrGet('id') || ''),
          },
        ]
      : [],
  )
  const base = items.reduce((n, row) => Math.min(n, row.level), 6)
  const links = items
    .map(
      (h) =>
        '<a href="#' +
        escapeHtml(h.id) +
        '" style="margin-left:' +
        (h.level - base) * 1.25 +
        'em">' +
        escapeHtml(h.label) +
        '</a>',
    )
    .join('')
  return '<nav class="toc"><strong>目录</strong>' + links + '</nav>'
}
md.block.ruler.before(
  'fence',
  'math_block',
  (state, start, end, silent) => {
    const line = (n: number) =>
      state.src.slice(state.bMarks[n] + state.tShift[n], state.eMarks[n]).trim()
    if (!line(start).startsWith('$$')) return false
    let last = start
    if (line(start) === '$$' || !line(start).endsWith('$$')) {
      do {
        last++
      } while (last < end && !line(last).endsWith('$$'))
    }
    if (last >= end) return false
    if (silent) return true
    const token = state.push('math_block', 'math', 0)
    token.content = state
      .getLines(start, last + 1, 0, false)
      .trim()
      .slice(2, -2)
    token.map = [start, last + 1]
    state.line = last + 1
    return true
  },
  { alt: ['paragraph'] },
)
md.renderer.rules.math_inline = (tokens, i) => formula(tokens[i].content, false)
md.renderer.rules.math_block = (tokens, i) =>
  '<div class="math-block">' + formula(tokens[i].content, true) + '</div>'
md.renderer.rules.highlight_inline = (tokens, i) => '<mark>' + escapeHtml(tokens[i].content) + '</mark>'
md.renderer.rules.image = (tokens, i, _, env) => {
  const tok = tokens[i]
  const raw = String(tok.attrGet('src') || '')
  const src = mediaUrl(String(env?.id || ''), raw)
  const alt = escapeHtml(tok.content)
  return src
    ? `<img src="${escapeHtml(src)}" alt="${alt}" />`
    : `<span>［图片 · ${alt || '未加载'}］</span>`
}
md.core.ruler.after('inline', 'task-items', (state) => {
  const tokens = state.tokens
  const used = new Set<string>()
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i]
    if (
      t.type === 'inline' &&
      tokens[i - 2]?.type === 'list_item_open' &&
      t.children?.[0]?.type === 'text'
    ) {
      const label = t.children[0]
      if (/^\[[ xX]\] /.test(label.content)) {
        const checked = label.content[1] !== ' '
        tokens[i - 2].attrJoin('class', 'task')
        label.content = (checked ? '☑  ' : '☐  ') + label.content.slice(4)
      }
    }
    if (t.type === 'heading_open' && tokens[i + 1]) {
      const slug =
        unmark(tokens[i + 1].content)
          .toLowerCase()
          .replace(/\s/g, '-')
          .replace(/[^\p{L}\p{N}_-]/gu, '') || 'heading'
      let id = slug,
        n = 1
      while (used.has(id)) id = slug + '-' + n++
      used.add(id)
      t.attrSet('id', id)
    }
  }
})
// Raw Markdown HTML is always escaped. Only renderer-generated tags survive.
function clean(html: string) {
  return DOMPurify.sanitize(html, {
    USE_PROFILES: { html: true, mathMl: true, svg: true },
    FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'embed', 'foreignObject', 'form'],
    ADD_URI_SAFE_ATTR: [],
    ALLOWED_URI_REGEXP:
      /^(?:(?:https?|mailto):|openlilt:\/\/app\/media\/|[^a-z]|[a-z+.-]+(?:[^a-z+.\-:]|$))/i,
  })
}
export const renderInline = (value: string, id: string) => clean(md.renderInline(value, { id }))
export const renderPage = (value: string, id: string) => clean(md.render(value, { id }))

export async function standalone(title: string, article: HTMLElement) {
  const clone = article.cloneNode(true) as HTMLElement
  await Promise.all(
    Array.from(clone.querySelectorAll('img')).map(async (img) => {
      if (!img.src.startsWith('openlilt://app/media/')) return
      try {
        const res = await fetch(img.src)
        if (!res.ok) throw new Error()
        const data = await res.blob()
        img.src = await new Promise<string>((ok, no) => {
          const r = new FileReader()
          r.onerror = no
          r.onload = () => ok(String(r.result))
          r.readAsDataURL(data)
        })
      } catch {
        img.replaceWith(document.createTextNode('［图片不可用 · ' + img.alt + '］'))
      }
    }),
  )
  const style = await fetch('reader.css').then((r) => r.text())
  return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; font-src data:; base-uri 'none'">
<title>${escapeHtml(title)}</title><style>${style}</style></head>
<body><article class="reader">${clone.innerHTML}</article></body></html>`
}
