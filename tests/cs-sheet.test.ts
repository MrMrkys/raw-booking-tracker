import { describe, expect, it } from 'vitest'
import { pairNights, period, readFilters, taskType, townKey, workPeriods } from '@/lib/cs'
import { logReport, overTime, sendReport, triageReport, workReport } from '@/lib/cs-report'
import { opportunityParts, parseCsSheets, sheetDate, suggestNames, type Sheet } from '@/lib/cs-sheet'

const d = (s: string) => new Date(`${s}Z`)
const ctx = { today: '2026-12-10', templates: [{ kind: 'recommendation' as const, town: 'Puente la Reina' }] }
const book: Sheet[] = [
  { sheet: 'Data', data: [['DATE ', 'ITINERARY ', 'OWNER', 'ROUTE', 'NOTIF TYPE', 'CLIENT RESPONSE'], [d('2026-12-09T00:00'), 'A1\n', 'Abe', 'Japan', 'Welcome letter', null],
    [d('2026-12-09T00:00'), 'A1', 'Abe', 'Japan', 'Welcome letter', null], [null, 'A2', 'Abe', '', '', ''], [null, null, null, null, null, null]] },
  { sheet: 'Triage', data: [['Date ', 'Priority', 'Assigned By ', 'Assigned to', 'VT Reference', 'Issue', 'Route', 'Date Resolved', null, '1'], [d('2026-10-05T00:00'), 3, 'Abe', 'Team', 'A1', 'Cold', 'Japan', 'Resolved'],
    ['9th October', null, null, null, 'A2', 'Wet', null, null, null, 'legend']] },
  { sheet: 'Work', data: [['Task', 'Status', 'Notes/Remarks', 'Created by', 'Created time'], ['Daily huddle', 'In progress', null, 'Abe Long', d('2026-12-10T15:27')]] },
  { sheet: 'W', data: [['Opportunity: Trip Start Date', 'Opportunity Category', 'Opportunity Name', 'VT REF', 'OWNER', 'Status'], ['01-Nov-26', 'Japan (Kumano)', 'JPK1 / 2026.11.01 / Cy Lee / Kumano / JPK1_2026.11.01', 'A3', 'Abe', 'Done | Welcome Letter'],
    ['02-Nov-26', 'Norway', 'NO1 / 2026.11.02 / Di Lee', null, null, null], ['31-Dec-26', 'Japan', 'JPK1 / 2026.12.31 / Ed Lee', null, null, null], ['03-Nov-26', 'Japan', 'JPK1 / 2026.11.03 / Flo', null, null, 'Group Booking - DO NOT SEND']] },
  { sheet: 'C', data: [['Ref', 'Internal Ref', 'Department', 'Client Surname', 'Client Name', 'Supplier Destination', 'Supplier', 'Service Date', 'Status', 'Owner', 'Notes'],
    ['X/A9', 'ESC1', 'Camino Frances', 'Lee', 'Gi', 'Puente de la Reina', 'Inn', d('2026-12-20T00:00'), 'No Raw Recommendation', null, null], ['X/A9', 'ESC1', 'Camino Frances', 'Lee', 'Gi', 'Nowhere', 'Inn', d('2026-12-21T00:00'), '', null, null],
    ['X/A9', 'ESC1', 'Camino Frances', 'Lee', 'Gi', 'Nowhere', 'Inn', d('2026-10-21T00:00'), 'DONE', 'Abe', null]] },
]

describe('CS sheet upload', () => {
  const p = parseCsSheets(book, ctx)
  it('finds the tabs by their headings, and says what it could not read', () => {
    expect(p.missing).toEqual(['Thank you'])
    expect(p.unreadable).toEqual(['Notification log, row 4: no date'])
    expect(p.names).toEqual(['Abe', 'Abe Long'])
  })
  it('gives exact repeats their own keys, the same ones every time', () => {
    const keys = p.rows.cs_log.map((r) => r.source_key)
    expect(new Set(keys).size).toBe(2)
    expect(parseCsSheets(book, ctx).rows.cs_log.map((r) => r.source_key)).toEqual(keys)
    expect(parseCsSheets(book, { ...ctx, names: { Abe: 'Abel' } }).rows.cs_log[0]).toMatchObject({ source_key: keys[0], person: 'Abel' })
  })
  it('reads statuses, dates and times', () => {
    expect(p.rows.cs_list.map((r) => r.status)).toEqual(['done', 'unrecorded', 'todo', 'skip', 'todo', 'none', 'done'])
    expect(p.rows.cs_list[0]).toMatchObject({ code: 'JPK1', client: 'Cy Lee', tour: 'Kumano', route: 'Japan', due: '2026-11-01' })
    expect(p.rows.cs_triage.map((r) => [r.raised_on, r.priority, r.resolution])).toEqual([['2026-10-05', 3, 'Resolved'], ['2026-10-09', null, null]])
    expect(p.rows.cs_work[0]).toMatchObject({ logged_at: '2026-12-10T15:27:00+08:00', status: 'in_progress', type: 'Meetings & coaching' })
  })
  it('refuses a file with none of the tabs', () => expect(parseCsSheets([{ sheet: 'x', data: [['a']] }], ctx).found).toEqual([]))
  it('reads dates only when they are real', () => {
    expect(['31-Feb-26', 'soon', '9th October', '2026-13-01'].map((v) => sheetDate(v))).toEqual([null, null, null, null])
    expect(sheetDate(46314)).toBe('2026-10-19')
    expect(sheetDate('4 Sep 2026')).toBe('2026-09-04')
  })
  it('suggests a RAW user only when one fits', () => {
    expect(suggestNames(['Zoe', 'Al', 'Mar', 'Zoë', 'Pat Long'], ['Zoe', 'Alvin', 'Mara A', 'Mara B', 'Pat Long'])).toEqual({ Zoe: 'Zoe', Al: 'Al', Mar: 'Mar', Zoë: 'Zoe', 'Pat Long': 'Pat Long' })
  })
  it('splits an opportunity name', () => expect(opportunityParts('Just a name')).toEqual({ code: null, client: 'Just a name', tour: null }))
})

describe('CS desk rules', () => {
  it('matches towns however they are spelt', () => {
    expect(townKey('Puente de la Reina')).toBe(townKey('Puente la Reina'))
    expect(townKey('St Jean Pied de Port')).toBe(townKey('Saint-Jean-Pied-de-Port'))
    expect(townKey('León')).not.toBe(townKey('Logroño'))
  })
  it('pairs back-to-back nights 1+2, 3+4', () => {
    const r = (id: string, due: string, status = 'todo', reference = 'A') => ({ id, due, status: status as 'todo', reference })
    const p = pairNights([r('1', '2027-02-28'), r('2', '2027-03-01'), r('3', '2027-03-02'), r('x', '2027-03-03', 'none'), r('9', '2027-03-01', 'todo', 'B')])
    expect([...p].map(([k, v]) => k + v.id)).toEqual(['12', '21'])
  })
  it('keeps only valid filters', () => expect(readFilters({ q: ' a ', from: '2026-02-30', person: 'X', type: ['a'] }, { q: 'text', from: 'day', person: ['Y'], type: 'text' })).toEqual({ q: 'a' }))
  it('knows the month, across a year end', () => {
    expect(period('last', '2027-01-09')).toEqual({ from: '2026-12-01', to: '2026-12-31' })
    expect(workPeriods('2027-01-01').map((p) => [p.from, p.to])).toEqual([['2027-01-01', '2027-01-01'], ['2026-12-31', '2026-12-31'], ['2026-12-26', '2027-01-01'], ['2027-01-01', '2027-01-01']])
    expect(period('month', '2028-02-09')).toEqual({ from: '2028-02-01', to: '2028-02-29' })
  })
  it('guesses the task type', () => expect([taskType('Sent Push Notification - Welcome Letter'), taskType('zzz')]).toEqual(['Push notifications', 'Other']))
})

describe('CS reports', () => {
  it('copes with nothing', () => {
    for (const r of [logReport([], 'day'), triageReport([], 'day', '2026-12-10'), workReport([], 'day'), sendReport([], 'day', '2026-12-10')]) expect(r.numbers[0].value).toBe('0')
  })
  it('fills the gaps between days, weeks and months', () => {
    const c = (by: 'day' | 'week' | 'month') => overTime('t', [['2026-11-30', 'a'], ['2027-01-04', 'a']], [{ name: 'a', tone: 'accent' }], by).rows
    expect([c('day').length, c('week').length, c('month').map((r) => r.label)]).toEqual([36, 6, ['Nov 2026', 'Dec 2026', 'Jan 2027']])
  })
  it('counts bookings once and replies', () => {
    const r = logReport([['2026-12-01', 'ITI/1/A12345', 'P', 'Japan', 'W', true], ['2026-12-01', 'A12345', 'P', 'Japan', 'W', false]], 'day')
    expect(r.numbers.map((x) => x.value)).toEqual(['2', '1', '2.0', '1', 'W'])
  })
  it('leaves Do not send out of what was to send', () => {
    const r = sendReport([['2026-12-01', 'P', 'Japan', 'done'], ['2026-12-01', null, 'Japan', 'skip'], ['2026-12-01', null, 'UK', 'todo'], ['2026-12-11', null, 'UK', 'unrecorded']], 'day', '2026-12-10')
    expect(r.numbers.map((x) => x.value + '|' + x.sub)).toEqual(['4|', '1|33% of 3 to send', '1|1 overdue', '1|1 not recorded', 'P|1 sent'])
  })
})
