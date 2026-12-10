/**
 * FR-102: daily backups and a tested restore.
 * A backup is every row of every public table as JSON. `restoreSql` turns one back into a single transaction that
 * replaces all app data; tests/db.test.ts proves the round trip on a database built from the migrations.
 */

/** Every table in the public schema, parents before children (the restore inserts in this order). A test fails if a migration adds a table that is not listed here. */
export const BACKUP_TABLES = [
  'app_users', 'role_permissions', 'routes', 'group_trips', 'import_batches', 'bookings', 'travellers', 'checklist_items',
  'notes', 'log_entries', 'addons', 'change_history', 'audit_events', 'complaints', 'bulletins', 'bulletin_lines', 'tasks',
  'user_invites', 'lead_times', 'addon_options', 'insightly_sync_state', 'insightly_crosscheck', 'cs_messages', 'cs_templates',
  'cs_list', 'cs_log', 'cs_triage', 'cs_work',
] as const
export type BackupTable = (typeof BACKUP_TABLES)[number]

/** Stable order for paging. Tables not listed are ordered by id. */
export const BACKUP_ORDER: Partial<Record<BackupTable, string[]>> = {
  role_permissions: ['role', 'permission'], checklist_items: ['booking_id', 'item'], user_invites: ['email'], lead_times: ['item'], insightly_sync_state: ['id'], insightly_crosscheck: ['traveller_id'],
}

/** Computed by the database, so never written back. */
const GENERATED: Partial<Record<BackupTable, string[]>> = { bookings: ['net_price_pp'], cs_triage: ['open'], cs_work: ['open'] }
/** Tables whose id comes from a sequence, which must be moved past the restored ids. */
const IDENTITY: Partial<Record<BackupTable, string>> = { change_history: 'id', audit_events: 'id' }

export const BACKUP_VERSION = 1
export type Backup = { version: number; taken_at: string; tables: Record<string, Record<string, unknown>[]> }

/** Reads every table through `read(table, from, to)`, which returns one page of rows (Supabase caps a page at 1,000). */
export async function takeBackup(read: (table: string, from: number, to: number) => Promise<Record<string, unknown>[]>, now = new Date()): Promise<Backup> {
  const tables: Backup['tables'] = {}
  for (const t of BACKUP_TABLES) {
    const rows: Record<string, unknown>[] = []
    for (let from = 0; ; from += 1000) {
      const page = await read(t, from, from + 999)
      rows.push(...page)
      if (page.length < 1000) break
    }
    tables[t] = rows
  }
  return { version: BACKUP_VERSION, taken_at: now.toISOString(), tables }
}

const ident = (s: string) => {
  if (!/^[a-z_][a-z0-9_]*$/.test(s)) throw new Error(`Unexpected column name in backup: ${s}`)
  return s
}

/** One transaction that empties every app table and loads the backup. Run by the table owner (the SQL Editor's postgres role). */
export function restoreSql(b: Backup): string {
  if (b.version !== BACKUP_VERSION) throw new Error(`Backup version ${b.version} is not supported`)
  const out = [
    `-- Restore of the backup taken ${b.taken_at}. Replaces ALL app data. Run in Supabase > SQL Editor.`,
    'begin;',
    // Pause the app's own triggers (history, audit, checklists, timestamps) so the copy goes back exactly as it was.
    // Foreign keys stay on, which is why BACKUP_TABLES lists parents before children.
    ...BACKUP_TABLES.map((t) => `alter table public.${t} disable trigger user;`),
    `truncate ${BACKUP_TABLES.map((t) => `public.${t}`).join(', ')};`,
  ]
  for (const t of BACKUP_TABLES) {
    const rows = b.tables[t] ?? []
    if (rows.length === 0) continue
    const skip = new Set(GENERATED[t] ?? [])
    const cols = [...new Set(rows.flatMap((r) => Object.keys(r)))].filter((c) => !skip.has(c)).map(ident)
    const json = JSON.stringify(rows)
    let tag = 'bk'
    while (json.includes('$' + tag + '$')) tag += 'x'
    const q = '$' + tag + '$'
    const list = cols.join(', ')
    out.push(`insert into public.${t} (${list}) overriding system value select ${list} from jsonb_populate_recordset(null::public.${t}, ${q}${json}${q}::jsonb);`)
  }
  for (const [t, col] of Object.entries(IDENTITY)) {
    out.push(`select setval(pg_get_serial_sequence('public.${t}', '${col}'), coalesce((select max(${col}) from public.${t}), 0) + 1, false);`)
  }
  out.push(...BACKUP_TABLES.map((t) => `alter table public.${t} enable trigger user;`), 'commit;', '')
  return out.join('\n')
}

/** Daily files are kept this many days. */
export const BACKUP_KEEP_DAYS = 30
export const backupName = (d: Date) => `${d.toISOString().slice(0, 10)}.json.gz`
/** Names older than the retention window, given today's date. */
export function expiredBackups(names: string[], now: Date, keep = BACKUP_KEEP_DAYS): string[] {
  const cutoff = new Date(now.getTime() - keep * 86_400_000).toISOString().slice(0, 10)
  return names.filter((n) => /^\d{4}-\d{2}-\d{2}\.json\.gz$/.test(n) && n.slice(0, 10) < cutoff)
}
