import readXlsxFile from 'read-excel-file/node'
import type { Cell } from './parse'

export type Sheet = { sheet: string; data: Cell[][] }

/** RFC 4180 CSV: quoted fields, doubled quotes, newlines inside quotes. */
export function parseCsv(src: string): string[][] {
  const rows: string[][] = []
  let row: string[] = [], field = '', quoted = false
  for (let i = 0; i < src.length; i++) {
    const c = src[i]
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') { field += '"'; i++ }
      else if (c === '"') quoted = false
      else field += c
    } else if (c === '"') quoted = true
    else if (c === ',') { row.push(field); field = '' }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i++
      row.push(field); rows.push(row); row = []; field = ''
    } else field += c
  }
  if (field || row.length) { row.push(field); rows.push(row) }
  return rows
}

export async function readFileSheets(name: string, bytes: Buffer): Promise<Sheet[]> {
  if (/\.csv$/i.test(name)) return [{ sheet: 'CSV', data: parseCsv(bytes.toString('utf8').replace(/^﻿/, '')) }]
  return (await readXlsxFile(bytes)) as unknown as Sheet[]
}

const HEADER = /^(vt reference|vt app ref|client surname|surname)$/i

/** The booking tabs have a header row near the top; other tabs (hotel lists, payments) do not. */
export function findHeaderRow(grid: Cell[][]): number {
  const i = grid.slice(0, 6).findIndex((r) => r.some((c) => typeof c === 'string' && HEADER.test(c.trim())))
  return i
}
