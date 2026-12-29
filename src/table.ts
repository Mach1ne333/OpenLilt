export type Align = 'left' | 'right' | 'center' | 'default'
export type Grid = { cells: string[][]; align: Align[] }
export function splitCells(line: string) {
  const columns: string[] = []
  let cell = ''
  line = line.trim()
  if (line.startsWith('|')) line = line.slice(1)
  for (let i = 0; i < line.length; i++) {
    if (line[i] === '\\' && line[i + 1] === '|') {
      cell += '|'
      i++
      continue
    }
    if (line[i] === '\\' && line[i + 1] === '\\') {
      cell += '\\\\'
      i++
      continue
    }
    if (line[i] === '|') {
      columns.push(cell.trim())
      cell = ''
    } else cell += line[i]
  }
  if (cell || !line.endsWith('|')) columns.push(cell.trim())
  return columns
}
export function readGrid(text: string): Grid | null {
  const [head, divider, ...body] = text.trim().split('\n').map(splitCells)
  if (
    !head?.length ||
    !divider ||
    divider.length !== head.length ||
    divider.some((s) => !/^:?-+:?$/.test(s))
  )
    return null
  if (body.some((row) => row.length > head.length)) return null
  const align: Align[] = divider.map((cell) =>
    cell.startsWith(':')
      ? cell.endsWith(':')
        ? 'center'
        : 'left'
      : cell.endsWith(':')
        ? 'right'
        : 'default',
  )
  return { cells: [head, ...body].map((row) => head.map((_, i) => row[i] ?? '')), align }
}
export function writeGrid(grid: Grid) {
  const row = (cells: string[]) =>
    '| ' + cells.map((cell) => cell.replace(/\r?\n/g, ' ').replace(/\|/g, '\\|')).join(' | ') + ' |'
  const { cells, align } = grid
  return [
    row(cells[0]),
    row(align.map((a) => ({ left: ':---', right: '---:', center: ':---:', default: '---' })[a])),
    ...cells.slice(1).map(row),
  ].join('\n')
}
export function newGrid(rows = 3, columns = 3): Grid {
  return {
    cells: Array.from({ length: rows }, (_, r) =>
      Array.from({ length: columns }, (_, c) => (r === 0 ? '列 ' + (c + 1) : '')),
    ),
    align: Array(columns).fill('default'),
  }
}
export type TableOp = 'row+' | 'row-' | 'col+' | 'col-' | 'left' | 'right' | 'center'
export function transform(grid: Grid, op: TableOp, r: number, c: number) {
  let { cells, align } = grid
  if (op === 'row+') {
    cells.splice(
      ++r,
      0,
      align.map(() => ''),
    )
  }
  if (op === 'row-' && cells.length > 1) cells.splice(r, 1)
  if (op === 'col+') {
    align.splice(++c, 0, 'default')
    for (const row of cells) row.splice(c, 0, '')
  }
  if (op === 'col-' && align.length > 1) {
    align.splice(c, 1)
    for (const row of cells) row.splice(c, 1)
  }
  if (op === 'left' || op === 'right' || op === 'center') align[c] = op
  return { r: Math.min(r, cells.length - 1), c: Math.min(c, align.length - 1) }
}
