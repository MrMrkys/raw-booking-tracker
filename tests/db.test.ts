import { PGlite } from '@electric-sql/pglite'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { matchRoute } from '@/lib/routes'
import { BACKUP_ORDER, BACKUP_TABLES, backupName, expiredBackups, restoreSql, takeBackup } from '@/lib/backup'

// Supabase provides auth.users, auth.uid() and the roles; this stub stands in for them.
const STUB = `
  create schema auth;
  create table auth.users (id uuid primary key default gen_random_uuid(), email text, raw_user_meta_data jsonb default '{}');
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create role anon; create role authenticated; create role service_role;
  grant usage on schema auth, public to anon, authenticated;
  -- Supabase grants new tables and functions to these roles by default; the migrations then revoke what must not be open.
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant execute on functions to anon, authenticated;
`

const EVERY_TEAM = ['camino', 'uk', 'au', 'nz', 'alps', 'it', 'jp']
let db: PGlite
const ids: Record<string, string> = {}

async function as<T>(who: string, fn: () => Promise<T>): Promise<T> {
  await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${ids[who]}', false)`)
  try { return await fn() } finally { await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false)`) }
}

async function addUser(key: string, email: string, role: string | null) {
  const r = await db.query<{ id: string }>(`insert into auth.users (email) values ($1) returning id`, [email])
  ids[key] = r.rows[0].id
  await db.query(`update app_users set destinations = $1 where id = $2`, [EVERY_TEAM, ids[key]])
  if (role) await db.query(`update app_users set role = $1 where id = $2`, [role, ids[key]])
}

beforeAll(async () => {
  db = new PGlite()
  await db.exec(STUB)
  const dir = 'supabase/migrations'
  for (const f of readdirSync(dir).sort()) await db.exec(readFileSync(`${dir}/${f}`, 'utf8'))
  await addUser('admin', 'boss@rawtravel.com', 'admin')
  await addUser('sales', 'sam@rawtravel.com', 'sales_agent')
  await addUser('norole', 'new@rawtravel.com', null)
})

const newBooking = async (vt: string | null, extra = '') => {
  const route = (await db.query<{ id: string }>(`select id from routes limit 1`)).rows[0].id
  return db.query<{ id: string }>(
    `insert into bookings (vt_ref, route_id, trip_start_date, sales_agent_id, price_pp, discount_pp ${extra ? ',' + extra.split('=')[0] : ''})
     values ($1, $2, '2027-04-17', $3, 8350, 100 ${extra ? ',' + extra.split('=')[1] : ''}) returning id`,
    [vt, route, ids.sales])
}

describe('sign-in rules (FR-001..FR-003)', () => {
  it('rejects accounts outside rawtravel.com at the database', async () => {
    await expect(db.query(`insert into auth.users (email) values ('x@gmail.com')`)).rejects.toThrow(/rawtravel\.com/)
    await expect(db.query(`insert into auth.users (email) values ('x@rawtravel.com.evil.io')`)).rejects.toThrow()
  })

  it('creates a role-less staff row that sees no booking data', async () => {
    const row = (await db.query<{ role: string | null }>(`select role from app_users where id = $1`, [ids.norole])).rows[0]
    expect(row.role).toBeNull()
    await newBooking('A1')
    const seen = await as('norole', () => db.query(`select 1 from bookings`))
    expect(seen.rows).toHaveLength(0)
    const own = await as('norole', () => db.query(`select 1 from app_users where id = auth.uid()`))
    expect(own.rows).toHaveLength(1)
  })

  it('ends access when a user is disabled', async () => {
    await addUser('temp', 'temp@rawtravel.com', 'sales_agent')
    expect((await as('temp', () => db.query(`select 1 from bookings`))).rows.length).toBeGreaterThan(0)
    await db.query(`update app_users set active = false where id = $1`, [ids.temp])
    expect((await as('temp', () => db.query(`select 1 from bookings`))).rows).toHaveLength(0)
  })
})

describe('adding users before first sign-in', () => {
  it('applies the invited role and name on first sign-in, once', async () => {
    await as('admin', () => db.query(`insert into user_invites (email, display_name, role, initials) values ('ann@rawtravel.com', 'Ann Cruz', 'cs', 'AC')`))
    await db.query(`insert into auth.users (email) values ('Ann@rawtravel.com')`)
    const row = (await db.query<{ role: string; display_name: string; initials: string }>(`select role, display_name, initials from app_users where email = 'ann@rawtravel.com'`)).rows[0]
    expect(row).toEqual({ role: 'cs', display_name: 'Ann Cruz', initials: 'AC' })
    expect((await db.query(`select 1 from user_invites where email = 'ann@rawtravel.com'`)).rows).toHaveLength(0)
  })

  it('lets an admin-added Gmail address sign in with its role, and refuses other Gmail addresses', async () => {
    await as('admin', () => db.query(`insert into user_invites (email, display_name, role) values ('boss@gmail.com', 'Boss', 'admin')`))
    await db.query(`insert into auth.users (email) values ('boss@gmail.com')`)
    expect((await db.query<{ external: boolean; role: string }>(`select external, role from app_users where email = 'boss@gmail.com'`)).rows[0]).toEqual({ external: true, role: 'admin' })
    await expect(db.query(`insert into auth.users (email) values ('stranger@gmail.com')`)).rejects.toThrow(/may sign in/)
  })

  it('lets an admin delete a user with no records, but not themselves, the last admin or someone with records', async () => {
    await db.query(`insert into auth.users (email) values ('leaver@rawtravel.com')`)
    const id = (await db.query<{ id: string }>(`select id from app_users where email = 'leaver@rawtravel.com'`)).rows[0].id
    await as('admin', () => db.query(`select delete_user('${id}')`))
    expect((await db.query(`select 1 from app_users where id = '${id}'`)).rows).toHaveLength(0)
    await expect(as('sales', () => db.query(`select delete_user((select id from app_users where email = 'boss@rawtravel.com'))`))).rejects.toThrow(/Not allowed/)
    await expect(as('admin', () => db.query(`select delete_user('${ids.admin}')`))).rejects.toThrow(/own account/)
  })

  it('lets only admins add users', async () => {
    await expect(as('sales', () => db.query(`insert into user_invites (email, display_name, role) values ('bo@rawtravel.com', 'Bo', 'admin')`))).rejects.toThrow()
  })
})

describe('bookings (FR-010, FR-011, FR-020, FR-031)', () => {
  it('creates five checklist items, supplier items as Pending confirmation, and calculates net price', async () => {
    const { id } = (await newBooking('A100')).rows[0]
    const items = await db.query<{ item: string; status: string }>(`select item, status from checklist_items where booking_id = $1 order by item`, [id])
    expect(items.rows.map((r) => [r.item, r.status])).toEqual([
      ['docs_ready', 'not_done'], ['app_created', 'not_done'], ['hotel_reservation', 'pending_confirmation'],
      ['transfers_booked', 'pending_confirmation'], ['bags_booked', 'pending_confirmation'],
    ])
    await expect(db.query(`update checklist_items set status = 'done' where booking_id = $1 and item = 'hotel_reservation'`, [id])).rejects.toThrow()
    await expect(db.query(`update checklist_items set status = 'complete' where booking_id = $1 and item = 'docs_ready'`, [id])).rejects.toThrow()
    await db.query(`update checklist_items set status = 'almost_complete' where booking_id = $1 and item = 'hotel_reservation'`, [id])
    const b = (await db.query<{ net_price_pp: string }>(`select net_price_pp from bookings where id = $1`, [id])).rows[0]
    expect(Number(b.net_price_pp)).toBe(8250)
    await expect(db.query(`update bookings set net_price_pp = 1 where id = $1`, [id])).rejects.toThrow()
  })

  it('keeps VT references unique ignoring case and spaces, but allows many empty ones', async () => {
    await newBooking('A200')
    await expect(newBooking(' a200 ')).rejects.toThrow(/duplicate key/)
    await newBooking(null)
    await newBooking(null)
  })

  it('rejects out-of-range margins', async () => {
    await expect(newBooking('A300', 'margin_after_dis=145')).rejects.toThrow()
  })
})

describe('change history and audit (FR-034, FR-100, FR-101)', () => {
  it('records field, old value, new value and person for every change', async () => {
    const { id } = (await newBooking('A400')).rows[0]
    await as('sales', () => db.query(`update bookings set discount_pp = 250 where id = $1`, [id]))
    const h = await db.query<Record<string, string>>(
      `select field, old_value, new_value, changed_by from change_history
       where booking_id = $1 and field = 'discount_pp'`, [id])
    expect(h.rows).toEqual([{ field: 'discount_pp', old_value: '100.00', new_value: '250.00', changed_by: ids.sales }])
  })

  it('keeps the previous sales agent when an admin bulk-reassigns (FR-052)', async () => {
    const a = (await newBooking('A401')).rows[0].id
    const b = (await newBooking('A402')).rows[0].id
    const moved = await as('admin', () => db.query(`update bookings set sales_agent_id = $1 where id = any($2) and sales_agent_id = $3 returning id`, [ids.admin, [a, b], ids.sales]))
    expect(moved.rows).toHaveLength(2)
    const h = await db.query<Record<string, string>>(`select old_value, new_value from change_history where booking_id = any($1) and field = 'sales_agent_id'`, [[a, b]])
    expect(h.rows).toEqual([{ old_value: ids.sales, new_value: ids.admin }, { old_value: ids.sales, new_value: ids.admin }])
  })

  it('cannot be edited or erased by staff', async () => {
    await expect(as('admin', () => db.query(`delete from change_history`))).rejects.toThrow(/permission denied/)
    await expect(as('admin', () => db.query(`update audit_events set event_type = 'x'`))).rejects.toThrow(/permission denied/)
  })

  it('logs role changes, readable only by admins', async () => {
    await db.query(`update app_users set role = 'finance' where id = $1`, [ids.sales])
    await db.query(`update app_users set role = 'sales_agent' where id = $1`, [ids.sales])
    expect((await as('admin', () => db.query(`select 1 from audit_events
      where event_type = 'user_change' and detail ->> 'user' = 'sam@rawtravel.com' and detail ->> 'role_to' in ('finance', 'sales_agent')`))).rows.length).toBeGreaterThanOrEqual(2)
    expect((await as('sales', () => db.query(`select 1 from audit_events`))).rows).toHaveLength(0)
  })

  it('log_event ignores users without a role', async () => {
    await as('norole', () => db.query(`select log_event('export', '{}')`))
    await as('sales', () => db.query(`select log_event('export', '{"rows":3}')`))
    const n = await db.query<{ n: number }>(`select count(*)::int n from audit_events where event_type = 'export'`)
    expect(n.rows[0].n).toBe(1)
  })
})

describe('settings: lead times and add-on list (FR-024, FR-064)', () => {
  it('everyone on staff reads them, only admins change them, and every change is audited', async () => {
    await as('admin', () => db.query(`insert into lead_times (item, days) values ('docs_ready', 30)`))
    await as('admin', () => db.query(`insert into addon_options (name) values ('Extra night in Santiago')`))
    expect((await as('sales', () => db.query(`select days from lead_times where item = 'docs_ready'`))).rows).toEqual([{ days: 30 }])
    expect((await as('sales', () => db.query(`select 1 from addon_options`))).rows.length).toBeGreaterThanOrEqual(1)
    await expect(as('sales', () => db.query(`insert into lead_times (item, days) values ('app_created', 10)`))).rejects.toThrow()
    expect((await as('sales', () => db.query(`update addon_options set active = false returning id`))).rows).toHaveLength(0)
    expect((await as('norole', () => db.query(`select 1 from lead_times`))).rows).toHaveLength(0)
    await expect(as('admin', () => db.query(`insert into lead_times (item, days) values ('pack_mailed', 400)`))).rejects.toThrow()
    await expect(as('admin', () => db.query(`insert into addon_options (name) values (' extra NIGHT in santiago ')`))).rejects.toThrow()
    const audit = await db.query(`select 1 from audit_events where event_type = 'settings_change' and actor_id = $1`, [ids.admin])
    expect(audit.rows).toHaveLength(2)
  })
  it('keeps the PAX count within 1 to 99', async () => {
    const { id } = (await newBooking(null)).rows[0]
    await db.query(`update bookings set pax_count = 4 where id = $1`, [id])
    await expect(db.query(`update bookings set pax_count = 0 where id = $1`, [id])).rejects.toThrow()
  })
})

describe('notes and deletion (FR-016, FR-040)', () => {
  it('notes are append-only and must carry the author', async () => {
    const { id } = (await newBooking('A500')).rows[0]
    await as('sales', () => db.query(`insert into notes (booking_id, body) values ($1, 'Client prefers early start')`, [id]))
    await expect(as('sales', () => db.query(`update notes set body = 'x'`))).rejects.toThrow(/permission denied/)
    await expect(as('admin', () => db.query(`delete from notes`))).rejects.toThrow(/permission denied/)
    await expect(as('sales', () => db.query(
      `insert into notes (booking_id, body, author_id) values ($1, 'forged', $2)`, [id, ids.admin]))).rejects.toThrow(/row-level security/)
  })

  it('only admins delete bookings, and the deletion stays in history', async () => {
    const { id } = (await newBooking('A600')).rows[0]
    const mine = await as('sales', () => db.query(`delete from bookings where id = $1 returning id`, [id]))
    expect(mine.rows).toHaveLength(0)
    const admin = await as('admin', () => db.query(`delete from bookings where id = $1 returning id`, [id]))
    expect(admin.rows).toHaveLength(1)
    const h = await db.query(`select 1 from change_history where booking_id = $1 and action = 'delete' and table_name = 'bookings'`, [id])
    expect(h.rows).toHaveLength(1)
  })
})

describe('destinations come from the route', () => {
  const routeId = async (name: string) => (await db.query<{ id: string }>(`select id from routes where name = $1`, [name])).rows[0].id

  it('seeds the owner prefix mapping (2026-12-08), longest prefix wins', async () => {
    await db.query(`update routes set code_prefix = 'FRC' where name = 'Le Puy'`)
    const routes = (await db.query<{ name: string; code_prefix: string | null; destination: string }>(`select name, code_prefix, destination from routes`)).rows
    const to = (code: string) => { const r = matchRoute(code, routes); return r && `${r.name}/${r.destination}` }
    expect(to('UKW113')).toBe('United Kingdom/uk')
    expect(to('AUC105')).toBe('Australia/au')
    expect(to('NZS1AQ')).toBe('New Zealand/nz')
    expect(to('ITV1LT')).toBe('Italy/it')
    expect(to('ITP1FW')).toBe('Italy/it')
    expect(to('ITD2CT')).toBe('Dolomites/alps')
    expect(to('NOS110')).toBe('St Olavs Way/alps')
    expect(to('NOL210')).toBe('NOL/alps')
    expect(to('SLO108')).toBe('Slovenia/alps')
    expect(to('JPK1KK')).toBe('Japan/jp')
    expect(to('POM107')).toBe('Madeira Island (Portugal)/camino')
    expect(to('FRC140')).toBe('Le Puy/camino')
  })

  it('a booking takes its route destination, and moves when the route changes', async () => {
    const { id } = (await db.query<{ id: string }>(
      `insert into bookings (vt_ref, route_id, trip_start_date, sales_agent_id) values ('D1', $1, '2027-05-01', $2) returning id`,
      [await routeId('United Kingdom'), ids.sales])).rows[0]
    const dest = async () => (await db.query<{ destination: string }>(`select destination from bookings where id = $1`, [id])).rows[0].destination
    expect(await dest()).toBe('uk')
    await db.query(`update bookings set route_id = $1 where id = $2`, [await routeId('Dolomites'), id])
    expect(await dest()).toBe('alps')
    await db.query(`update bookings set destination = 'nz' where id = $1`, [id])   // no route change: left alone
    expect(await dest()).toBe('nz')
  })

  it('accepts Italy and Japan as destinations', async () => {
    await expect(db.query(`insert into bulletins (title, destination) values ('Japan notes', 'jp')`)).resolves.toBeTruthy()
    await expect(db.query(`insert into bulletins (title, destination) values ('Italy notes', 'it')`)).resolves.toBeTruthy()
    await expect(db.query(`insert into bulletins (title, destination) values ('Nope', 'xx')`)).rejects.toThrow(/check/)
  })

  const ukBookingWithIssue = async (vt: string) => {
    const { id } = (await db.query<{ id: string }>(
      `insert into bookings (vt_ref, route_id, trip_start_date, sales_agent_id) values ($1, $2, '2027-05-01', $3) returning id`,
      [vt, await routeId('United Kingdom'), ids.sales])).rows[0]
    const { cid } = (await db.query<{ cid: string }>(
      `insert into complaints (booking_id, client_name, contact_date, channel, summary, handled_by) values ($1,'Pat Lee','2027-04-01','phone','Late pickup','German') returning id as cid`, [id])).rows[0]
    const where = async () => (await db.query<{ b: string; c: string }>(
      `select b.destination b, c.destination c from bookings b join complaints c on c.booking_id = b.id where c.id = $1`, [cid])).rows[0]
    return { id, where }
  }

  it("a booking's client issues move with it when its route changes", async () => {
    const { id, where } = await ukBookingWithIssue('D2')
    expect(await where()).toEqual({ b: 'uk', c: 'uk' })
    await db.query(`update bookings set route_id = $1 where id = $2`, [await routeId('Dolomites'), id])
    expect(await where()).toEqual({ b: 'alps', c: 'alps' })
  })

  it("refiling a route under another destination moves its bookings and their issues", async () => {
    const { where } = await ukBookingWithIssue('D3')
    await db.query(`update routes set destination = 'it' where name = 'United Kingdom'`)
    expect(await where()).toEqual({ b: 'it', c: 'it' })
    await db.query(`update routes set destination = 'uk' where name = 'United Kingdom'`)
    expect(await where()).toEqual({ b: 'uk', c: 'uk' })
  })
})

describe('complaints, bulletin, tasks', () => {
  it('staff log issues with a named handler, destination comes from the booking, anyone may delete (audited)', async () => {
    const { id } = (await newBooking('C700')).rows[0]
    await db.query(`update bookings set destination = 'uk' where id = $1`, [id])
    const ins = await as('sales', () => db.query<{ id: string; destination: string }>(
      `insert into complaints (booking_id, client_name, contact_date, channel, summary, handled_by, destination) values ($1,'Pat Lee','2027-04-01','phone','Late pickup','German','camino') returning id, destination`, [id]))
    expect(ins.rows[0].destination).toBe('uk')   // copied from the booking, whatever the form says
    const cid = ins.rows[0].id
    await expect(as('sales', () => db.query(`update complaints set handled_by = 'Bob' where id = $1`, [cid]))).rejects.toThrow(/check/)
    expect((await as('norole', () => db.query(`select 1 from complaints`))).rows).toHaveLength(0)
    await expect(as('sales', () => db.query(`update complaints set resolved_date = '2027-03-01' where id = $1`, [cid]))).rejects.toThrow(/check/)
    expect((await as('sales', () => db.query(`delete from complaints where id = $1 returning id`, [cid]))).rows).toHaveLength(1)
    expect((await db.query(`select 1 from audit_events where event_type = 'complaint_delete'`)).rows).toHaveLength(1)
  })
  it('anyone on staff edits the bulletin, and edits are audited', async () => {
    const r = await as('sales', () => db.query<{ id: string }>(`insert into bulletin_lines (bulletin_id,start_date,end_date,place,message,kind) select id,'2027-08-01','2027-08-02','Leon','Fiesta','avoid' from bulletins limit 1 returning id`))
    await as('sales', () => db.query(`update bulletin_lines set message = 'Big fiesta' where id = $1`, [r.rows[0].id]))
    const a = await db.query<{ event_type: string }>(`select event_type from audit_events where event_type like 'bulletin_%' order by id`)
    expect(a.rows.map((x) => x.event_type)).toEqual(expect.arrayContaining(['bulletin_insert', 'bulletin_update']))
    await expect(as('sales', () => db.query(`insert into bulletin_lines (bulletin_id,start_date,end_date,place,message) select id,'2027-08-05','2027-08-01','x','y' from bulletins limit 1`))).rejects.toThrow(/check/)
  })
  it('tasks: only the assigner or an admin deletes', async () => {
    const t = await as('sales', () => db.query<{ id: string }>(`insert into tasks (priority,assigned_by,assigned_to,task,due_date) values (1,$1,$2,'Call hotel','2027-01-05') returning id`, [ids.sales, ids.admin]))
    expect((await as('admin', () => db.query(`update tasks set status = 'done' where id = $1 returning id`, [t.rows[0].id]))).rows).toHaveLength(1)
    expect((await as('sales', () => db.query(`delete from tasks where id = $1 returning id`, [t.rows[0].id]))).rows).toHaveLength(1)
  })
})

describe('teams and tagged notes (0025)', () => {
  const team = (who: string, d: string[]) => db.query(`update app_users set destinations = $1 where id = $2`, [d, ids[who]])
  const addTask = (dest: string, to: string) => as('sales', () => db.query<{ id: string }>(
    `insert into tasks (assigned_by,assigned_to,task,due_date,destination) values ($1,$2,'Call hotel','2027-01-05',$3) returning id`, [ids.sales, ids[to], dest]))
  const tag = (booking: string, who: string, people: string[]) => as(who, () => db.query<{ d: string }>(
    `select add_tagged_note($1,'ops','Chase the hotel',$2::uuid[],'2027-01-05') d`, [booking, people]))
  const count = async (table: 'notes' | 'tasks', booking: string) =>
    (await db.query(`select 1 from ${table} where booking_id = $1`, [booking])).rows.length
  const ukBooking = async (vt: string) => {
    const { id } = (await newBooking(vt)).rows[0]
    await db.query(`update bookings set destination = 'uk' where id = $1`, [id])
    return id
  }
  afterEach(async () => { await team('admin', EVERY_TEAM); await team('sales', EVERY_TEAM) })

  it('only a destination\'s team can be assigned its tasks', async () => {
    await team('admin', ['camino'])
    await expect(addTask('uk', 'admin')).rejects.toThrow(/team/)
    const { id } = (await addTask('camino', 'admin')).rows[0]
    await team('admin', ['uk'])   // left the Camino team: can still finish the task, cannot be given it again
    expect((await as('sales', () => db.query(`update tasks set status = 'done', assigned_to = assigned_to where id = $1 returning id`, [id]))).rows).toHaveLength(1)
    await as('sales', () => db.query(`update tasks set assigned_to = $1 where id = $2`, [ids.sales, id]))
    await expect(as('sales', () => db.query(`update tasks set assigned_to = $1 where id = $2`, [ids.admin, id]))).rejects.toThrow(/team/)
  })

  it('a tagged note saves with a task per person, or not at all', async () => {
    const b = await ukBooking('T900')
    expect((await tag(b, 'sales', [ids.admin, ids.sales, ids.sales])).rows[0].d).toBe('uk')
    expect((await db.query<{ body: string }>(`select body from notes where booking_id = $1`, [b])).rows[0].body).toMatch(/^Chase the hotel\n\n@.+, due 5 Jan 2027$/)
    const t = await db.query<{ task: string; destination: string; assigned_by: string }>(`select task, destination, assigned_by from tasks where booking_id = $1`, [b])
    expect(t.rows).toHaveLength(2)
    expect(t.rows[0]).toEqual({ task: 'Chase the hotel', destination: 'uk', assigned_by: ids.sales })
    await team('admin', ['camino'])
    await expect(tag(b, 'sales', [ids.sales, ids.admin])).rejects.toThrow(/team/)
    await expect(tag(b, 'norole', [ids.sales])).rejects.toThrow()
    expect([await count('notes', b), await count('tasks', b)]).toEqual([1, 2])
  })

  it('tasks follow their booking, and outlive it', async () => {
    const b = await ukBooking('T901')
    await tag(b, 'sales', [ids.admin])
    const { id } = (await db.query<{ id: string }>(`select id from tasks where booking_id = $1`, [b])).rows[0]
    const task = async () => (await db.query(`select destination, booking_id from tasks where id = $1`, [id])).rows[0]
    await db.query(`update bookings set destination = 'it' where id = $1`, [b])
    expect(await task()).toEqual({ destination: 'it', booking_id: b })
    await db.query(`delete from bookings where id = $1`, [b])
    expect(await task()).toEqual({ destination: 'it', booking_id: null })
  })
})

describe('status, supplier-state and settings migrations (0015 to 0017)', () => {
  it('maps deposit paid to WON, others to Open, cancelled to LOST, and keeps the old status as legacy data', async () => {
    const old = new PGlite()
    await old.exec(STUB)
    const dir = 'supabase/migrations'
    const files = readdirSync(dir).sort()
    const cut = files.findIndex((f) => f.startsWith('0015_'))
    for (const f of files.slice(0, cut)) await old.exec(readFileSync(`${dir}/${f}`, 'utf8'))
    const u = (await old.query<{ id: string }>(`insert into auth.users (email) values ('m@rawtravel.com') returning id`)).rows[0].id
    const r = (await old.query<{ id: string }>(`select id from routes limit 1`)).rows[0].id
    const add = (vt: string, status: string, deposit: string | null) => old.query(
      `insert into bookings (vt_ref, route_id, trip_start_date, sales_agent_id, status, deposit_paid) values ($1, $2, '2027-04-17', $3, $4, $5)`, [vt, r, u, status, deposit])
    await add('M1', 'active', '2026-10-01'); await add('M2', 'active', null); await add('M3', 'completed', '2026-01-01'); await add('M4', 'cancelled', '2026-10-01')
    await old.query(`update checklist_items set status = 'done' where item in ('transfers_booked', 'docs_ready') and booking_id = (select id from bookings where vt_ref = 'M1')`)
    await old.query(`update checklist_items set status = 'not_applicable' where item = 'bags_booked' and booking_id = (select id from bookings where vt_ref = 'M1')`)
    await old.query(`insert into addons (booking_id, name) select id, n from bookings, unnest(array['Bike hire', ' bike hire ', 'Extra night']) n where vt_ref = 'M1'`)
    for (const f of files.slice(cut)) await old.exec(readFileSync(`${dir}/${f}`, 'utf8'))
    const rows = (await old.query<{ vt_ref: string; status: string; legacy: Record<string, string> }>(`select vt_ref, status, legacy from bookings order by vt_ref`)).rows
    expect(rows.map((x) => [x.vt_ref, x.status, x.legacy['Status before 27 Nov 2026']])).toEqual([
      ['M1', 'won', 'Active'], ['M2', 'open', 'Active'], ['M3', 'won', 'Completed'], ['M4', 'lost', 'Cancelled'],
    ])
    const hist = await old.query(`select 1 from change_history where field = 'status' and old_value = 'active' and new_value = 'won'`)
    expect(hist.rows).toHaveLength(1)
    expect((await old.query<{ d: string }>(`select column_default as d from information_schema.columns where table_name = 'bookings' and column_name = 'status'`)).rows[0].d).toMatch(/open/)
    // 0016: Transfers and Bags convert to supplier states, Hotel reservation is added to every booking.
    const items = (await old.query<{ item: string; status: string }>(
      `select item, status from checklist_items where booking_id = (select id from bookings where vt_ref = 'M1') order by item`)).rows
    expect(items.map((x) => [x.item, x.status])).toEqual([
      ['docs_ready', 'done'], ['app_created', 'not_done'], ['hotel_reservation', 'pending_confirmation'],
      ['transfers_booked', 'complete'], ['bags_booked', 'not_applicable'],
    ])
    expect((await old.query(`select 1 from checklist_items where item = 'hotel_reservation'`)).rows).toHaveLength(4)
    // 0017: the add-on list starts from the names already in use, once each.
    expect((await old.query<{ name: string }>(`select name from addon_options order by name`)).rows.map((x) => x.name)).toEqual(['Bike hire', 'Extra night'])
    await old.close()
  })
})

describe('CS desk (0026)', () => {
  beforeAll(async () => { await addUser('cs1', 'cs1@rawtravel.com', 'cs') })

  // A WON booking 17 to 24 April 2027 with Ann and Bo Lee.
  const wonBooking = async () => {
    const { id } = (await newBooking(null)).rows[0]
    await db.query(`update bookings set status = 'won', trip_end_date = '2027-04-24' where id = $1`, [id])
    const t: Record<string, string> = {}
    for (const n of ['Ann', 'Bo']) {
      t[n] = (await db.query<{ id: string }>(`insert into travellers (booking_id, first_name, surname, is_lead) values ($1, $2, 'Lee', $3) returning id`, [id, n, n === 'Ann'])).rows[0].id
    }
    return { id, t }
  }
  const due = (id: string, to: string) => as('cs1', async () =>
    (await db.query<{ kind: string; first_name: string }>(`select * from cs_due($1) where booking_id = $2 order by due, first_name`, [to, id])).rows)
  const send = (who: string, b: { id: string; t: Record<string, string> }, kind = 'welcome', by = who, state = 'sent', reason: string | null = null) =>
    as(who, () => db.query(
      `insert into cs_messages (kind, state, reason, booking_id, traveller_id, client_name, message_date, done_by) values ($1, $2, $3, $4, $5, 'Ann Lee', '2027-04-17', $6)`,
      [kind, state, reason, b.id, b.t.Ann, ids[by]]))

  it('lists one welcome per traveller by trip start and one thank you by trip end', async () => {
    const b = await wonBooking()
    expect(await due(b.id, '2027-04-16')).toHaveLength(0)
    expect((await due(b.id, '2027-04-17')).map((r) => r.kind)).toEqual(['welcome', 'welcome'])
    expect(await due(b.id, '2027-04-24')).toHaveLength(4)
  })

  it('does not list a traveller with no name', async () => {
    const b = await wonBooking()
    await db.query(`insert into travellers (booking_id, first_name, surname, is_lead) values ($1, ' ', '', false)`, [b.id])
    expect(await due(b.id, '2027-04-17')).toHaveLength(2)
  })

  it('a message leaves the list once sent, and stays off when the trip moves', async () => {
    const b = await wonBooking()
    await send('cs1', b)
    await db.query(`update bookings set trip_start_date = '2027-04-18' where id = $1`, [b.id])
    expect((await due(b.id, '2027-04-18')).map((r) => r.first_name)).toEqual(['Bo'])
  })

  it('refuses a second message of the same kind for one traveller', async () => {
    const b = await wonBooking()
    await send('cs1', b)
    await expect(send('cs1', b)).rejects.toThrow(/unique/)
  })

  it('a skip needs a reason', async () => {
    const b = await wonBooking()
    await expect(send('cs1', b, 'welcome', 'cs1', 'skipped')).rejects.toThrow(/check/)
    await send('cs1', b, 'welcome', 'cs1', 'skipped', 'Booked by phone')
  })

  it('only WON bookings are due, and what was sent stays on record', async () => {
    const b = await wonBooking()
    await send('cs1', b)
    await db.query(`update bookings set status = 'lost' where id = $1`, [b.id])
    expect(await due(b.id, '2027-12-31')).toHaveLength(0)
    const n = (await db.query<{ n: number }>(`select count(*)::int n from cs_messages where booking_id = $1`, [b.id])).rows[0].n
    expect(n).toBe(1)
  })

  it('a sent record outlives its booking', async () => {
    const b = await wonBooking()
    await send('cs1', b)
    await as('admin', () => db.query(`delete from bookings where id = $1`, [b.id]))
    const row = (await db.query(`select client_name, booking_id, traveller_id from cs_messages where done_by = $1 order by done_at desc limit 1`, [ids.cs1])).rows[0]
    expect(row).toMatchObject({ client_name: 'Ann Lee', booking_id: null, traveller_id: null })
  })

  it('CS and admin write, sales only reads, nobody signs for someone else', async () => {
    const b = await wonBooking()
    await expect(send('sales', b)).rejects.toThrow(/row-level security/)
    await expect(send('cs1', b, 'welcome', 'admin')).rejects.toThrow(/row-level security/)
    await send('cs1', b)
    expect((await as('sales', () => db.query(`select 1 from cs_messages where booking_id = $1`, [b.id]))).rows).toHaveLength(1)
    // Only the reply can be edited.
    await expect(as('cs1', () => db.query(`update cs_messages set done_by = $1 where booking_id = $2`, [ids.admin, b.id]))).rejects.toThrow(/permission denied/)
    await as('cs1', () => db.query(`update cs_messages set reply = 'Thanks!' where booking_id = $1`, [b.id]))
  })

  it('nobody can fake when a message was sent', async () => {
    const b = await wonBooking()
    const at = (when: string) => as('cs1', () => db.query(
      `insert into cs_messages (kind, state, booking_id, traveller_id, client_name, message_date, done_at) values ('welcome', 'sent', $1, $2, 'Ann Lee', '2027-04-17', $3)`, [b.id, b.t.Ann, when]))
    await expect(at('2020-01-01T00:00:00Z')).rejects.toThrow(/row-level security/)
    await send('cs1', b)
  })

  it('only admins change templates', async () => {
    const ins = (who: string) => as(who, () => db.query(`insert into cs_templates (kind, name, body) values ('welcome', 'Default', 'Hello')`))
    await expect(ins('cs1')).rejects.toThrow(/row-level security/)
    await ins('admin')
  })

  // The seed holds contact details, so it is not in git: this runs only where the file is.
  it.skipIf(!existsSync('supabase/seeds/cs_templates.sql'))('the seed loads the 56 letters once', async () => {
    const seed = readFileSync('supabase/seeds/cs_templates.sql', 'utf8')
    await db.query(`delete from cs_templates`)
    for (let run = 0; run < 2; run++) {
      await db.exec(seed)
      expect((await db.query(`select kind, count(*)::int n from cs_templates group by kind order by kind`)).rows).toEqual([
        { kind: 'other', n: 3 }, { kind: 'recommendation', n: 44 }, { kind: 'thanks', n: 1 }, { kind: 'welcome', n: 8 },
      ])
    }
  })

  it('someone who has sent messages cannot be deleted', async () => {
    const b = await wonBooking()
    await send('cs1', b)
    await expect(as('admin', () => db.query(`select delete_user($1)`, [ids.cs1]))).rejects.toThrow(/HAS_RECORDS/)
  })

  it('every change to a message is audited', async () => {
    const b = await wonBooking()
    await send('cs1', b)
    await as('cs1', () => db.query(`update cs_messages set reply = 'Hi' where booking_id = $1`, [b.id]))
    await as('cs1', () => db.query(`delete from cs_messages where booking_id = $1`, [b.id]))
    const r = await db.query<{ event_type: string }>(`select event_type from audit_events where event_type like 'cs_message_%'`)
    expect(r.rows.map((x) => x.event_type)).toEqual(expect.arrayContaining(['cs_message_insert', 'cs_message_update', 'cs_message_delete']))
  })
})

describe('backups and restore (FR-102)', () => {
  const snapshot = async () => {
    const out: Record<string, string> = {}
    for (const t of BACKUP_TABLES) {
      out[t] = (await db.query<{ h: string | null }>(`select md5(string_agg(x::text, '|' order by x::text)) as h from public.${t} x`)).rows[0].h ?? 'empty'
    }
    return out
  }
  // Reads pages the way PostgREST returns them: one JSON value per row.
  const read = async (t: string, from: number, to: number) => {
    const order = (BACKUP_ORDER[t as keyof typeof BACKUP_ORDER] ?? ['id']).join(', ')
    const r = await db.query<{ j: Record<string, unknown>[] }>(`select coalesce(json_agg(x), '[]') as j from (select * from public.${t} order by ${order} offset ${from} limit ${to - from + 1}) x`)
    return r.rows[0].j
  }

  it('backs up every table in the database', async () => {
    const r = await db.query<{ table_name: string }>(`select table_name from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE'`)
    expect(r.rows.map((x) => x.table_name).sort()).toEqual([...BACKUP_TABLES].sort())
  })

  it('restores the exact data after bookings are deleted and edited, and new ids still work', async () => {
    const { id } = (await newBooking('A900')).rows[0]
    await db.query(`insert into travellers (booking_id, first_name, surname, is_lead) values ($1, 'Ana', 'O''Brien $bk$', true)`, [id])
    await db.query(`update bookings set extra_vt_refs = '{A901,A902}', legacy = '{"note": "kept"}' where id = $1`, [id])
    const before = await snapshot()
    const backup = await takeBackup(read)
    expect(backup.tables.bookings.length).toBeGreaterThan(1)

    await db.query(`delete from bookings`)
    await db.query(`update app_users set display_name = 'changed'`)
    expect((await snapshot()).bookings).toBe('empty')

    await db.exec(restoreSql(JSON.parse(JSON.stringify(backup))))
    expect(await snapshot()).toEqual(before)
    // Sequences moved past the restored rows, and triggers are back on.
    await as('sales', () => db.query(`update bookings set discount_pp = 1 where id = $1`, [id]))
    expect((await db.query(`select 1 from change_history where booking_id = $1 and field = 'discount_pp' and new_value = '1.00'`, [id])).rows).toHaveLength(1)
  })

  it('keeps 30 days of daily files', () => {
    const now = new Date('2026-12-31T16:00:00Z')
    expect(backupName(now)).toBe('2026-12-31.json.gz')
    expect(expiredBackups(['2026-11-30.json.gz', '2026-12-01.json.gz', '2026-12-31.json.gz', 'notes.txt'], now)).toEqual(['2026-11-30.json.gz'])
  })
})

describe('Insightly sync (spec 004)', () => {
  const apply = (id: string, patch: object, lead: object = {}) =>
    db.query<{ c: string[] }>(`select apply_insightly_update($1, $2::jsonb, $3::jsonb) as c`, [id, JSON.stringify(patch), JSON.stringify(lead)]).then((r) => r.rows[0].c)
  const hist = (id: string, field: string) =>
    db.query<{ source: string; new_value: string }>(`select source, new_value from change_history where booking_id = $1 and field = $2 order by id`, [id, field]).then((r) => r.rows)
  const val = (id: string, col: string) => db.query<Record<string, unknown>>(`select ${col}::text as v from bookings where id = $1`, [id]).then((r) => r.rows[0].v)

  it('writes Insightly fields, logs them with source insightly, and staff edits with source app', async () => {
    const { id } = (await newBooking('S100')).rows[0]
    await db.query(`insert into travellers (booking_id, first_name, surname, is_lead) values ($1, 'Ann', 'Lee', true)`, [id])
    expect((await apply(id, { special_requests: 'Quiet rooms', trip_start_date: '2027-05-01' }, { dietary_medical: 'Dietary: Vegan' })).sort()).toEqual(['lead.dietary_medical', 'special_requests', 'trip_start_date'])
    expect(await hist(id, 'special_requests')).toEqual([{ source: 'insightly', new_value: 'Quiet rooms' }])
    expect((await db.query(`select dietary_medical from travellers where booking_id = $1`, [id])).rows[0]).toEqual({ dietary_medical: 'Dietary: Vegan' })
    await as('sales', () => db.query(`update bookings set travel_agent_name = 'Flight Centre' where id = $1`, [id]))
    expect(await hist(id, 'travel_agent_name')).toEqual([{ source: 'app', new_value: 'Flight Centre' }])
    expect(await hist(id, 'insightly_values')).toEqual([])
  })

  it('changes nothing when the same values arrive again', async () => {
    const { id } = (await newBooking('S101')).rows[0]
    await apply(id, { special_requests: 'A', price_pp: 1200 })
    const before = (await db.query(`select count(*)::int n from change_history where booking_id = $1`, [id])).rows[0]
    expect(await apply(id, { special_requests: 'A', price_pp: 1200 })).toEqual([])
    expect((await db.query(`select count(*)::int n from change_history where booking_id = $1`, [id])).rows[0]).toEqual(before)
  })

  it('keeps an admin edit until Insightly itself changes that field (FR-009a)', async () => {
    const { id } = (await newBooking('S102')).rows[0]
    await apply(id, { special_requests: 'From Insightly' })
    await as('admin', () => db.query(`update bookings set special_requests = 'Fixed by admin' where id = $1`, [id]))
    expect(await apply(id, { special_requests: 'From Insightly' })).toEqual([])
    expect(await val(id, 'special_requests')).toBe('Fixed by admin')
    expect(await apply(id, { special_requests: 'Changed in Insightly' })).toEqual(['special_requests'])
    expect(await val(id, 'special_requests')).toBe('Changed in Insightly')
  })

  it('fills the deposit date only when blank, and refuses fields Insightly does not own', async () => {
    const { id } = (await newBooking('S103')).rows[0]
    await apply(id, { deposit_paid: '2026-11-01' })
    expect(await val(id, 'deposit_paid')).toBe('2026-11-01')
    await apply(id, { deposit_paid: '2026-11-20' })
    expect(await val(id, 'deposit_paid')).toBe('2026-11-01')
    await expect(apply(id, { margin_after_dis: 10 })).rejects.toThrow(/not owned by Insightly/)
    await expect(apply(id, {}, { is_lead: false })).rejects.toThrow(/not owned by Insightly/)
  })

  it('syncs trip_end_date like other owned fields', async () => {
    const { id } = (await newBooking('S105')).rows[0]
    expect(await apply(id, { trip_end_date: '2027-04-09' })).toContain('trip_end_date')
    expect(await val(id, 'trip_end_date')).toBe('2027-04-09')
    expect(await apply(id, { trip_end_date: '2027-04-09' })).toEqual([]) // unchanged
  })

  it('cannot be called by signed-in users', async () => {
    const { id } = (await newBooking('S104')).rows[0]
    await expect(as('admin', () => apply(id, { special_requests: 'x' }))).rejects.toThrow(/permission denied/)
  })
})

describe('One booking per group of passengers (0020)', () => {
  const applyT = (id: string, patch: object) =>
    db.query<{ c: string[] }>(`select apply_insightly_traveller($1, $2::jsonb) as c`, [id, JSON.stringify(patch)]).then((r) => r.rows[0].c)

  it("applies a passenger's own fields to their traveller, remembers their opportunity state, and refuses other fields", async () => {
    const { id } = (await newBooking('S200')).rows[0]
    const t = (await db.query<{ id: string }>(`insert into travellers (booking_id, first_name, surname, is_lead, insightly_id) values ($1, 'Tracy', 'Green', false, 45755730) returning id`, [id])).rows[0].id
    expect((await applyT(t, { dietary_medical: 'Dietary: Vegan', status: 'open' })).sort()).toEqual(['dietary_medical', 'status'])
    expect(await applyT(t, { dietary_medical: 'Dietary: Vegan', status: 'open' })).toEqual([])
    expect(await applyT(t, { status: 'lost' })).toEqual(['status'])
    const row = (await db.query<{ d: string; v: Record<string, unknown> }>(`select dietary_medical d, insightly_values v from travellers where id = $1`, [t])).rows[0]
    expect(row).toEqual({ d: 'Dietary: Vegan', v: { dietary_medical: 'Dietary: Vegan', status: 'lost' } })
    await expect(applyT(t, { is_lead: true })).rejects.toThrow(/not owned/)
  })

  it('keeps each opportunity number on one traveller only, and signed-in users cannot call the function', async () => {
    const { id } = (await newBooking('S201')).rows[0]
    await db.query(`insert into travellers (booking_id, first_name, surname, is_lead, insightly_id) values ($1, 'A', 'B', true, 1001)`, [id])
    await expect(db.query(`insert into travellers (booking_id, first_name, surname, is_lead, insightly_id) values ($1, 'C', 'D', false, 1001)`, [id])).rejects.toThrow()
    const t = (await db.query<{ id: string }>(`select id from travellers where insightly_id = 1001`)).rows[0].id
    await expect(as('admin', () => applyT(t, { surname: 'X' }))).rejects.toThrow(/permission denied/)
  })
})

describe('access rules', () => {
  it('evaluate can() once per statement, never per row', async () => {
    const r = await db.query<{ name: string; expr: string }>(
      `select tablename || '.' || policyname as name, coalesce(qual, '') || ' ' || coalesce(with_check, '') as expr from pg_policies where schemaname = 'public'`)
    expect(r.rows.length).toBeGreaterThan(40)
    const bare = r.rows.filter((p) => /can\(/i.test(p.expr.replace(/SELECT can\(/gi, '')))
    expect(bare.map((p) => p.name)).toEqual([])
  })
})

describe('CS desk rebuild (0027)', () => {
  const list = async (over: Record<string, unknown> = {}) => {
    const r = { kind: 'welcome', due: '2026-12-20', client: 'Ann Example', code: 'JPK1', route: 'Japan', reference: 'A1', town: null, supplier: null, status: 'todo', ...over }
    return (await db.query<{ id: string }>(`insert into cs_list (${Object.keys(r).join()}) values (${Object.keys(r).map((_, i) => `$${i + 1}`).join()}) returning id`, Object.values(r))).rows[0].id
  }
  const set = (who: string, id: string, status: string) => as(who, () => db.query(`update cs_list set status = $1 where id = $2`, [status, id]))
  const made = async (id: string, col = 'list_id') => Promise.all(['cs_work', 'cs_log'].map(async (t) => (await db.query(`select 1 from ${t} where ${col} = $1`, [id])).rows.length))
  const upload = (who: string, rows: unknown, save = true) => as(who, async () => (await db.query<{ r: Record<string, { new: number; changed: number; kept: number }> }>(`select cs_upload($1::jsonb, $2) r`, [JSON.stringify(rows), save])).rows[0].r)

  it('done on a sheet row logs it, and undo takes it back', async () => {
    for (const [kind, n] of [['welcome', [1, 1]], ['thanks', [1, 0]], ['camino', [1, 1]]] as const) {
      const id = await list({ kind })
      await set('cs1', id, 'done')
      expect((await db.query(`select edited_at is not null edited from cs_list where id = $1`, [id])).rows).toEqual([{ edited: true }]) // runs before any upload, when the upload setting is unset
      expect(await made(id)).toEqual(n)
      await set('cs1', id, 'todo')
      expect(await made(id)).toEqual([0, 0])
    }
  })

  it('done on a Camino night makes its repeat a duplicate, and undo puts it back', async () => {
    const night = { kind: 'camino', reference: 'A77', town: 'Sarria', supplier: 'Inn' }
    const [a, b, other] = [await list(night), await list({ ...night, town: 'SARRIA' }), await list({ ...night, due: '2026-12-21' })]
    const st = async (id: string) => (await db.query<{ status: string }>(`select status from cs_list where id = $1`, [id])).rows[0].status
    await set('cs1', a, 'done')
    expect([await st(b), await st(other)]).toEqual(['duplicate', 'todo'])
    await set('cs1', a, 'todo')
    expect(await st(b)).toBe('todo')
  })

  it('a RAW send logs itself, its reply reaches the booking, and putting it back removes both', async () => {
    const { id } = (await newBooking('A9001')).rows[0]
    await db.query(`update bookings set status = 'won', trip_end_date = '2027-04-24', destination = 'jp' where id = $1`, [id])
    const t = (await db.query<{ id: string }>(`insert into travellers (booking_id, first_name, surname, is_lead) values ($1, 'Cy', 'Lee', true) returning id`, [id])).rows[0].id
    const m = (await as('cs1', () => db.query<{ id: string }>(`insert into cs_messages (kind, state, booking_id, traveller_id, client_name, destination, message_date) values ('welcome', 'sent', $1, $2, 'Cy Lee', 'jp', '2027-04-17') returning id`, [id, t]))).rows[0].id
    expect(await made(m, 'message_id')).toEqual([1, 1])
    expect((await db.query(`select reference, route, type from cs_log where message_id = $1`, [m])).rows).toEqual([{ reference: 'A9001', route: 'Japan', type: 'Welcome letter' }])
    await as('cs1', () => db.query(`update cs_log set response = 'Thanks' where message_id = $1`, [m]))
    expect((await db.query(`select reply from cs_messages where id = $1`, [m])).rows).toEqual([{ reply: 'Thanks' }])
    expect((await as('cs1', () => db.query(`select kind, status from cs_daily() where booking_id = $1 order by kind`, [id]))).rows).toEqual([{ kind: 'thanks', status: 'todo' }, { kind: 'welcome', status: 'done' }])
    await as('cs1', () => db.query(`delete from cs_messages where id = $1`, [m]))
    expect(await made(m, 'message_id')).toEqual([0, 0])
  })

  it('an upload can be repeated, updates untouched rows, and leaves rows edited in RAW alone', async () => {
    const row = (k: string, reply: string | null) => ({ source_key: k, sent_on: '2026-10-01', reference: k, person: 'P', route: 'Japan', type: 'Welcome letter', response: reply })
    const file = (reply: string | null) => ({ cs_log: [row('u1', reply), row('u2', reply)], cs_list: [{ source_key: 'u3', kind: 'welcome', due: '2026-10-01', client: 'C', status: reply ? 'done' : 'todo' }] })
    expect((await upload('admin', file(null), false)).cs_log).toEqual({ new: 2, changed: 0, kept: 0 })
    expect((await db.query(`select 1 from cs_log where source_key = 'u1'`)).rows).toHaveLength(0) // a preview saves nothing
    const audits = async () => (await db.query<{ n: number }>(`select count(*)::int n from audit_events where event_type like 'cs\\_%'`)).rows[0].n
    const before = await audits()
    await upload('admin', file(null))
    expect(await audits()).toBe(before + 1)
    expect((await upload('admin', file(null))).cs_log).toEqual({ new: 0, changed: 0, kept: 0 })
    await as('cs1', () => db.query(`update cs_log set response = 'Mine' where source_key = 'u1'`))
    expect((await upload('admin', file('Theirs'))).cs_log).toEqual({ new: 0, changed: 1, kept: 1 })
    expect((await db.query(`select response from cs_log where source_key in ('u1', 'u2') order by source_key`)).rows).toEqual([{ response: 'Mine' }, { response: 'Theirs' }])
    expect((await db.query(`select 1 from cs_work where list_id = (select id from cs_list where source_key = 'u3')`)).rows).toHaveLength(0) // a status from the sheet is not a new send
  })

  it('only CS and admins see it, only admins upload, nobody deletes or forges a link', async () => {
    for (const t of ['cs_list', 'cs_log', 'cs_triage', 'cs_work']) {
      expect((await as('sales', () => db.query(`select 1 from ${t}`))).rows).toHaveLength(0)
      await expect(as('cs1', () => db.query(`delete from ${t}`))).rejects.toThrow(/permission denied/)
      await expect(as('cs1', () => db.query(`update ${t} set source_key = 'x'`))).rejects.toThrow(/permission denied/)
    }
    await expect(upload('cs1', {})).rejects.toThrow(/permission/)
    await expect(as('sales', () => db.query(`insert into cs_work (person, task) values ('S', 'T')`))).rejects.toThrow(/row-level security/)
    await as('cs1', () => db.query(`insert into cs_work (person, task) values ('C', 'T')`))
    await as('cs1', () => db.query(`insert into cs_triage (raised_on, reference, issue) values ('2026-12-01', 'A1', 'Cold room')`))
  })

  it('a triage issue is open until someone resolves it, whatever its notes say', async () => {
    const id = (await as('cs1', () => db.query<{ id: string }>(`insert into cs_triage (raised_on, reference, issue, resolution) values ('2026-12-01', 'T1', 'Cold room', 'Waiting for the hotel') returning id`))).rows[0].id
    const now = async () => (await db.query<{ open: boolean; resolved_by: string | null; dated: boolean; resolution: string }>(`select open, resolved_by, resolved_on is not null dated, resolution from cs_triage where id = $1`, [id])).rows[0]
    expect(await now()).toMatchObject({ open: true, resolved_by: null, dated: false })
    await as('cs1', () => db.query(`update cs_triage set open = false where id = $1`, [id]))
    const closed = await now()
    expect(closed).toMatchObject({ open: false, dated: true, resolution: 'Waiting for the hotel' })
    expect(closed.resolved_by).toBeTruthy()
    await as('cs1', () => db.query(`update cs_triage set resolution = null where id = $1`, [id]))
    expect(await now()).toMatchObject({ open: false, resolved_by: closed.resolved_by })
    await as('cs1', () => db.query(`update cs_triage set open = true where id = $1`, [id]))
    expect(await now()).toMatchObject({ open: true, resolved_by: null, dated: false })
    await expect(as('cs1', () => db.query(`update cs_triage set resolved_by = 'Forged' where id = $1`, [id]))).rejects.toThrow(/permission denied/)
    const row = (k: string, resolution: string | null) => ({ raised_on: '2026-12-01', reference: k, issue: 'X', resolution, source_key: k })
    await upload('admin', { cs_triage: [row('t:a', null), row('t:b', 'Refunded')] })
    const sheet = async () => (await db.query(`select source_key k, open from cs_triage where source_key like 't:%' order by 1`)).rows
    expect(await sheet()).toEqual([{ k: 't:a', open: true }, { k: 't:b', open: false }])
    await as('cs1', () => db.query(`update cs_triage set open = true where source_key = 't:b'`))
    await upload('admin', { cs_triage: [row('t:a', 'Fixed'), row('t:b', 'Refunded again')] })
    expect(await sheet()).toEqual([{ k: 't:a', open: false }, { k: 't:b', open: true }]) // reopened in RAW stays open
  })

  it('the folder import can upload with the service key', async () => {
    await db.exec('set role service_role')
    try { await db.query(`select cs_upload($1::jsonb, true)`, [JSON.stringify({ cs_log: [{ sent_on: '2026-12-01', reference: 'FOLDER', source_key: 'folder:0' }] })]) } finally { await db.exec('reset role') }
    expect((await db.query(`select 1 from cs_log where source_key = 'folder:0'`)).rows).toHaveLength(1)
  })

  it('counts, routes and reports add up, past 1,000 rows', async () => {
    await db.query(`insert into cs_work (person, task, source_key) select 'Bulk', 'T', 'bulk' || g from generate_series(1, 1200) g`)
    const one = async <T,>(sql: string) => (await as('cs1', () => db.query<{ r: T }>(sql))).rows[0].r
    expect((await one<unknown[][]>(`select cs_report('work', null, null) r`)).filter((r) => r[2] === 'Bulk')).toHaveLength(1200)
    expect(await one(`select cs_report('log', '1999-01-01', '1999-01-02') r`)).toEqual([])
    await list({ due: '2030-01-04' }); await list({ due: '2030-01-03' }); await list({ due: '2030-01-03', status: 'unrecorded' })
    const was = (await one<{ daily: { welcome: { today: number } } }>(`select cs_counts('2030-01-04', '2030-01-06') r`)).daily.welcome.today
    expect(was).toBe(1)
    expect((await as('cs1', () => db.query(`select route, n::int from cs_routes('welcome', '2030-01-03', '2030-01-04', 'todo')`))).rows).toEqual([{ route: 'Japan', n: 2 }])
    expect((await one<{ work_person: [string, number, number][] }>(`select cs_options() r`)).work_person[0]).toEqual(['Bulk', 1200, 0])
  })
})
