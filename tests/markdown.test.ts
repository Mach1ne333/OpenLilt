import test from 'node:test'
import assert from 'node:assert/strict'
import { parser, GFM } from '@lezer/markdown'
import { inlineEnd, liveSyntax, activeHeading, countWords, unmark } from '../src/markdown.ts'
import { readGrid, writeGrid, splitCells, transform, newGrid } from '../src/table.ts'
const markdown = parser.configure([GFM, liveSyntax])
test('GFM with KaTeX and inline highlighting, code stays literal', () => {
  const text =
    '## One\n\n==标记== and $v = 2$.\n\n$$\ny^2\n$$\n\n- [ ] item\n\n```js\nlet s="$x$"\n```\n'
  const tree = markdown.parse(text).toString()
  for (const name of ['ATXHeading2', 'Formula', 'DisplayFormula', 'FencedCode', 'Marker', 'TaskMarker'])
    assert.match(tree, new RegExp(name))
  assert.equal(tree.match(/Formula/g)?.length, 2)
  assert.equal(inlineEnd('$12 and $35', 0, '$'), -1)
  assert.equal(inlineEnd('$x\\$y$', 0, '$'), 6)
  assert.equal(inlineEnd('==value==', 0, '=='), 9)
  assert.equal(inlineEnd('$x\ny$', 0, '$'), -1)
})
test('pipe tables preserve alignments, missing cells, inline Markdown and literal pipes', () => {
  const grid = readGrid(
    '| 名称 | 数值 | 备注 |\n| :--- | ---: | :---: |\n| **A** | 10 | x\\|y |\n| B | 20 |',
  )!
  assert.deepEqual(grid.align, ['left', 'right', 'center'])
  assert.equal(grid.cells[1][2], 'x|y')
  assert.equal(grid.cells[2][2], '')
  assert.deepEqual(readGrid(writeGrid(grid)), grid)
  assert.deepEqual(splitCells('  a | b  '), ['a', 'b'])
  assert.equal(readGrid('a|b\ninvalid\n1|2'), null)
  assert.equal(readGrid('a|b\n--|--\n1|2|3'), null)
})
test('table commands keep one header and at least one column', () => {
  const g = newGrid(1, 1)
  transform(g, 'row-', 0, 0)
  transform(g, 'col-', 0, 0)
  assert.deepEqual(g, newGrid(1, 1))
  transform(g, 'col+', 0, 0)
  transform(g, 'center', 0, 1)
  transform(g, 'row+', 0, 1)
  g.cells[1][1] = '甲|乙'
  assert.deepEqual(readGrid(writeGrid(g)), g)
  assert.deepEqual(transform(g, 'row-', 1, 1), { r: 0, c: 1 })
  assert.deepEqual(transform(g, 'col-', 0, 1), { r: 0, c: 0 })
})
test('mixed Chinese and Latin word counts and heading navigation', () => {
  assert.equal(countWords('山川 Docker image 3.14'), 6)
  assert.equal(countWords('![alt](image.png) 示例'), 3)
  assert.equal(unmark('**Data** [链接](a.md) `v2`'), 'Data 链接 v2')
  const headings = [0, 8, 19].map((pos) => ({ pos, level: 1, line: 1, title: '标题' }))
  assert.deepEqual(
    [-1, 0, 7, 8, 22].map((p) => activeHeading(headings, p)),
    [-1, 0, 0, 1, 2],
  )
})
