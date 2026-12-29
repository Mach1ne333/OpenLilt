import type { Grid } from './table.ts'
export function parseTSV(input: string): Grid | null {
  if (!input.includes('\t') || !input.includes('\n') || input.length > 300000) return null
  const cells = input
    .replace(/\r\n?/g, '\n')
    .replace(/\n$/, '')
    .split('\n')
    .map((line) => line.split('\t'))
  const n = cells[0].length
  if (n < 2 || cells.length < 2 || n * cells.length > 1500 || !cells.every((row) => row.length === n))
    return null
  // Indented snippets are much more likely to be source code than tables.
  if (cells.every((row) => !row[0].trim())) return null
  return { cells, align: Array(n).fill('default') }
}
