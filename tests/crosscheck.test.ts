import { describe, expect, it } from 'vitest'
import { compare } from '@/lib/insightly-crosscheck'
import type { Fetched } from '@/lib/insightly'

const routes = [{ id: 'r1', name: 'Sarria', code_prefix: 'ESC1SL', active: true }]
const fx = (over: Record<string, unknown> = {}): Fetched => ({
  flat: { OPPORTUNITY_ID: 1, OPPORTUNITY_STATE: 'WON', OPPORTUNITY_FIELD_23: 'ESC1SL', OPPORTUNITY_FIELD_3: '2027-04-07T00:00:00Z', VT_reference__c: 'A1', Room_Type__c: 'Single', ...over },
  contact: { first_name: 'Lynne', last_name: 'Shortt' }, ownerEmail: null, agency: null,
})
const booking = { id: 'b', status: 'won', deposit_paid: '2026-11-10', route_id: 'r1', vt_ref: 'A1', trip_code: 'ESC1SL_2027.04.07', trip_start_date: '2027-04-07', insightly_values: {} }
const lead = { first_name: 'Lynne', surname: 'Shortt', room_type: null, insightly_values: {} }

describe('Insightly cross-check compare', () => {
  it('lists only real changes, booking fields from the lead opportunity', () => {
    const r = compare(fx({ VT_reference__c: 'A2' }), booking, lead, true, routes, [], false)
    expect(r.diffs.map((d) => d.field).sort()).toEqual(['traveller.room_type', 'vt_ref'])
    expect(r.diffs.find((d) => d.field === 'vt_ref')).toMatchObject({ app: 'A1', insightly: 'A2' })
    expect(r.hold).toBeNull()
  })
  it('holds a different trip or start date', () => {
    const r = compare(fx({ OPPORTUNITY_FIELD_3: '2027-04-09' }), booking, lead, true, routes, [], false)
    expect(r.hold).toMatch(/different trip or start date/)
  })
  it('another passenger: no booking fields, holds when their trip differs or the opportunity is closed', () => {
    const ok = compare(fx({ VT_reference__c: 'A9' }), booking, lead, false, routes, [], false)
    expect(ok.diffs.map((d) => d.field)).toEqual(['traveller.room_type'])
    expect(compare(fx({ OPPORTUNITY_FIELD_23: 'FRC1CL' }), booking, lead, false, routes, [], false).hold).toMatch(/Insightly trip is FRC1CL/)
    expect(compare(fx({ OPPORTUNITY_STATE: 'SUSPENDED' }), booking, lead, false, routes, [], false).hold).toMatch(/SUSPENDED/)
  })
  it('never lists a blank from Insightly', () => {
    const r = compare(fx({ Room_Type__c: null }), booking, { ...lead, room_type: 'double_twin' }, true, routes, [], false)
    expect(r.diffs).toEqual([])
  })
})

describe('kept fields', () => {
  it('keeps names, descriptions, dietary, VT refs and a 0 price', async () => {
    const { kept } = await import('@/lib/insightly-crosscheck')
    expect(kept({ field: 'traveller.first_name', app: 'Michael', insightly: 'Mike' })).toBe(true)
    expect(kept({ field: 'vt_ref', app: 'A1', insightly: 'A2' })).toBe(true)
    expect(kept({ field: 'price_pp', app: '6070', insightly: '0' })).toBe(true)
    expect(kept({ field: 'price_pp', app: '4725', insightly: '3955' })).toBe(false)
    expect(kept({ field: 'status', app: 'open', insightly: 'won' })).toBe(false)
  })
})
