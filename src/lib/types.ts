import type { ChecklistStatus } from './domain'

export type Traveller = {
  id: string
  booking_id: string
  first_name: string
  surname: string
  is_lead: boolean
  room_type: 'single' | 'double_twin' | null
  dietary_medical: string | null
  bike_height: string | null
  position: number
  insightly_values?: Record<string, unknown>
  insightly_id?: number | null
}

export type ChecklistRow = {
  item: string
  status: ChecklistStatus
  note: string | null
  updated_at: string
  updated_by: string | null
}

export type Addon = {
  id: string
  name: string
  state: 'requested' | 'confirmed'
  requested_on: string | null
  confirmed_on: string | null
  note: string | null
}

export type Booking = {
  id: string
  vt_ref: string | null
  extra_vt_refs: string[]
  route_id: string
  trip_code: string | null
  insightly_url: string | null
  opportunity_name?: string | null
  insightly_values?: Record<string, unknown>
  insightly_id: number | null
  destination: string
  source: 'manual' | 'import' | 'insightly'
  created_at?: string
  needs_review: boolean
  trip_description: string | null
  trip_start_date: string
  trip_end_date: string | null
  pax_count: number | null
  status: 'open' | 'won' | 'lost' | 'abandoned' | 'suspended'
  sales_agent_id: string | null
  ops_owner_id: string | null
  travel_agent_name: string | null
  special_requests: string | null
  client_expectations: string | null
  may_contact: 'yes' | 'no' | 'unrecorded'
  cs_followup: string | null
  date_booked: string | null
  welcome_letter_sent: string | null
  deposit_paid: string | null
  paid_in_full: string | null
  pack_mailed: string | null
  app_pdf_sent: string | null
  date_leaving_aus: string | null
  accommodation_requested: string | null
  price_pp: number | null
  discount_pp: number | null
  net_price_pp: number | null
  margin_before_dis: number | null
  margin_after_dis: number | null
  margin_at_confirmation: number | null
  margin_at_booked: number | null
  group_trip_id: string | null
  date_entered_in_group: string | null
  same_hotels_as: string | null
  legacy: Record<string, string>
  updated_at: string
  travellers: Traveller[]
  checklist_items: ChecklistRow[]
  addons: Addon[]
}

export type StaffUser = {
  id: string
  email: string
  display_name: string
  initials: string | null
  role: string | null
  active: boolean
  destinations: string[]
}
