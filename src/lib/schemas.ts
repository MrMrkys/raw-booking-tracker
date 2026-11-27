import { z } from 'zod'
import { DATE_FIELDS } from './domain'
import { parseMargin, parseMoney } from './numbers'

const blank = (v: unknown) => (typeof v === 'string' && v.trim() === '' ? null : v)
const str = z.preprocess(blank, z.string().trim().max(2000).nullable())
const date = z.preprocess(blank, z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a valid date').nullable())
const uuid = z.preprocess(blank, z.string().uuid().nullable())
const money = z.preprocess(blank, z.string().nullable()).transform((v, ctx) => {
  if (v == null) return null
  const p = parseMoney(v)
  if (p.value == null) { ctx.addIssue({ code: 'custom', message: 'Enter an amount of 0 or more' }); return z.NEVER }
  return p.value
})
const margin = z.preprocess(blank, z.string().nullable()).transform((v, ctx) => {
  if (v == null) return null
  const n = Number(v.replace('%', ''))
  if (!Number.isFinite(n) || n < -100 || n > 100) { ctx.addIssue({ code: 'custom', message: 'Margin must be a percentage between -100 and 100' }); return z.NEVER }
  return n
})

const insightly = z.preprocess(blank, z.string().trim().max(500).nullable().refine((v) => {
  if (v == null) return true
  try { const u = new URL(v); return u.protocol === 'https:' && /(^|\.)insightly\.com$/i.test(u.hostname) } catch { return false }
}, 'The Insightly link must be an https address on insightly.com'))

export const bookingSchema = z.object({
  route_id: z.string().uuid('Choose a route'),
  vt_ref: str,
  extra_vt_refs: z.preprocess(blank, z.string().nullable()).transform((v) => (v ? v.split(/[,\s]+/).filter(Boolean) : [])),
  trip_code: str,
  insightly_url: insightly,
  trip_description: str,
  trip_start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Trip start date is required'),
  sales_agent_id: z.string().uuid('Choose a sales agent'),
  ops_owner_id: uuid,
  travel_agent_name: str,
  special_requests: str,
  client_expectations: str,
  may_contact: z.enum(['yes', 'no', 'unrecorded']).default('unrecorded'),
  cs_followup: str,
  same_hotels_as: str,
  pax_count: z.preprocess(blank, z.coerce.number().int('PAX count must be a whole number').min(1, 'PAX count must be 1 or more').max(99).nullable()),
  date_entered_in_group: date,
  price_pp: money, discount_pp: money,
  margin_before_dis: margin, margin_after_dis: margin, margin_at_confirmation: margin, margin_at_booked: margin,
  ...Object.fromEntries(DATE_FIELDS.map((k) => [k, date])),
} as Record<string, z.ZodTypeAny>)

export type BookingInput = Record<string, unknown> & { vt_ref: string | null; trip_start_date: string }

export function readForm(fd: FormData, keys: string[]) {
  return Object.fromEntries(keys.map((k) => [k, fd.get(k) ?? undefined]))
}
export const bookingKeys = Object.keys(bookingSchema.shape)

export const travellerSchema = z.object({
  first_name: z.string().trim().min(1, 'First name is required').max(200),
  surname: z.string().trim().min(1, 'Surname is required').max(200),
  room_type: z.preprocess(blank, z.enum(['single', 'double_twin']).nullable()),
  dietary_medical: str,
  bike_height: str,
})
export const noteSchema = z.object({
  category: z.enum(['general', 'sales', 'ops', 'cs', 'finance', 'on_trail']).default('general'),
  body: z.string().trim().min(1, 'Write something first').max(5000),
})
