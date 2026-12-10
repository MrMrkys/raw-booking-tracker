import type { SupabaseClient } from '@supabase/supabase-js'
import readXlsxFile from 'read-excel-file/node'
import type { CsTemplate } from './cs'
import { parseCsSheets, suggestNames, type Sheet } from './cs-sheet'
import { manilaToday } from './issues'

export type UploadResult = { error: string } | { saved: boolean; counts: Record<string, { total: number; new: number; changed: number; kept: number }>; missing: string[]; unreadable: string[]; names: Record<string, string>; users: string[] }

/** Reads the CS team's spreadsheet into the database, for the upload page and for `npm run cs:import`. Without "save" it only reports what would change. */
export async function importSheet(sb: Pick<SupabaseClient, 'from' | 'rpc'>, file: Buffer, save: boolean, given: Record<string, string> = {}): Promise<UploadResult> {
  let sheets: Sheet[]
  try { sheets = (await readXlsxFile(file)) as unknown as Sheet[] } catch { return { error: 'That file could not be read. In Google Sheets, choose File, Download, Microsoft Excel (.xlsx)' } }
  const [t, u] = await Promise.all([sb.from('cs_templates').select('kind,town').eq('active', true), sb.from('app_users').select('display_name').eq('active', true).order('display_name')])
  if (t.error || u.error) return { error: 'Could not load the letters or the staff names. Try again' }
  const users = [...new Set(u.data.map((x) => x.display_name as string).filter(Boolean))]
  const ctx = { today: manilaToday(), templates: t.data as Pick<CsTemplate, 'kind' | 'town'>[] }
  const first = parseCsSheets(sheets, ctx)
  if (!first.found.length) return { error: 'None of the tracker’s tabs were found in that file' }
  const names = { ...suggestNames(first.names, users), ...Object.fromEntries(Object.entries(given).filter(([k, v]) => first.names.includes(k) && typeof v === 'string' && v)) }
  const { rows, missing, unreadable } = parseCsSheets(sheets, { ...ctx, names })
  const { data, error } = await sb.rpc('cs_upload', { p_rows: rows, p_save: save })
  if (error) return { error: `Nothing was saved. ${error.message}` }
  const counts = Object.fromEntries(Object.entries(rows).map(([k, v]) => [k, { total: v.length, ...data[k] }]))
  return { saved: save, counts, missing, unreadable, names, users }
}
