// Imports the CS tracker spreadsheets from a folder into the database. See HANDOFF.md, "Importing the CS tracker".
//   npm run cs:import                          every .xlsx in ../booking-tracker/CS Tracker
//   npm run cs:import -- --preview             shows what would change, saves nothing
//   npm run cs:import -- "/another/folder"
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { basename, join } from 'node:path'
import { fileURLToPath } from 'node:url'

// The app's own files import each other without ".ts", which Node needs spelled out.
registerHooks({ resolve: (spec, ctx, next) => next(spec.startsWith('.') && ctx.parentURL?.includes('/src/lib/') && !ctx.parentURL.includes('/node_modules/') ? `${spec}.ts` : spec, ctx) })
const { importSheet } = await import('../src/lib/cs-import.ts')
const { serviceClient } = await import('../src/lib/supabase/service.ts')

const stop = (msg) => { console.error(msg); process.exit(1) }
const args = process.argv.slice(2), save = !args.includes('--preview')
const folder = args.find((a) => !a.startsWith('--')) ?? fileURLToPath(new URL('../../booking-tracker/CS Tracker', import.meta.url))

let files = [], sb
try { files = readdirSync(folder).filter((f) => /\.xlsx$/i.test(f) && !/^[~.]/.test(f)).map((f) => join(folder, f)) } catch { stop(`Could not open the folder: ${folder}`) }
if (!files.length) stop(`No .xlsx files in ${folder}`)
files.sort((a, b) => statSync(a).mtimeMs - statSync(b).mtimeMs) // oldest first, so the newest copy has the last word
try { sb = serviceClient() } catch { stop('Put the database address and service key in .env.import first. See HANDOFF.md') }

const LABEL = { cs_list: 'Welcome, Thank you and Camino', cs_log: 'Notification log', cs_triage: 'Triage', cs_work: 'Daily productivity' }
console.log(`Database: ${new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).host}`)
for (const file of files) {
  console.log(`\n${basename(file)}`)
  const r = await importSheet(sb, readFileSync(file), save)
  if ('error' in r) { console.error(r.error); process.exitCode = 1; continue }
  console.table(Object.fromEntries(Object.entries(r.counts).map(([k, c]) => [LABEL[k], c])))
  for (const [from, to] of Object.entries(r.names)) if (from !== to) console.log(`"${from}" is saved as "${to}"`)
  if (r.missing.length) console.log(`Tabs not found: ${r.missing.join(', ')}`)
  if (r.unreadable.length) console.log(`Left out:\n  ${r.unreadable.join('\n  ')}`)
  console.log(save ? 'Saved' : 'Preview only, nothing was saved')
}
