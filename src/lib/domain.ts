export const ALLOWED_DOMAIN = 'rawtravel.com'

export const ROLES = ['sales_agent', 'operations', 'cs', 'finance', 'admin'] as const
export type Role = (typeof ROLES)[number]
export const ROLE_LABEL: Record<Role, string> = {
  sales_agent: 'Sales agent',
  operations: 'Operations',
  cs: 'CS team (customer service)',
  finance: 'Finance',
  admin: 'Admin',
}

// lead = days before trip start when a missing item starts to count as due (spec A6 defaults; 0 = always due).
export const CHECKLIST = [
  { key: 'docs_ready', label: 'Docs ready', lead: 60 },
  { key: 'app_created', label: 'App created', lead: 60 },
  { key: 'transfers_booked', label: 'Transfers booked', lead: 45 },
  { key: 'bags_booked', label: 'Bags booked', lead: 45 },
] as const
export type ChecklistKey = (typeof CHECKLIST)[number]['key']

export const CHECKLIST_STATUS = { not_done: 'Not done', done: 'Done', not_applicable: 'Not applicable' } as const

// Milestones in trail order. `lead` is set only for those that count as outstanding when missing.
export const MILESTONES = [
  { key: 'date_booked', label: 'Booked' },
  { key: 'welcome_letter_sent', label: 'Welcome letter sent', lead: 0 },
  { key: 'deposit_paid', label: 'Deposit paid', lead: 0 },
  { key: 'paid_in_full', label: 'Paid in full', lead: 90 },
  { key: 'pack_mailed', label: 'Pack mailed', lead: 60 },
  { key: 'app_pdf_sent', label: 'App and PDF sent', lead: 60 },
] as const
export type MilestoneKey = (typeof MILESTONES)[number]['key']

export const OTHER_DATES = [
  { key: 'accommodation_requested', label: 'Accommodation requested' },
  { key: 'date_leaving_aus', label: 'Leaving Australia (if early)' },
] as const

export const DATE_FIELDS = [...MILESTONES, ...OTHER_DATES].map((d) => d.key)
export const DATE_LABEL: Record<string, string> = Object.fromEntries(
  [...MILESTONES, ...OTHER_DATES, { key: 'trip_start_date', label: 'Trip start' }].map((d) => [d.key, d.label]),
)

// FR-014: statuses follow the Insightly Current State. WON is used only once the deposit is paid.
export const STATUS_LABEL = { open: 'Open', won: 'WON', lost: 'LOST', abandoned: 'Abandoned', suspended: 'Suspended' } as const
export type BookingStatus = keyof typeof STATUS_LABEL
/** Open and WON bookings are current; LOST, Abandoned and Suspended drop out of the default lists and counts. */
export const isCurrent = (status: string) => status === 'open' || status === 'won'
/** Moving to these needs a reason, kept as a note. */
export const STATUS_NEEDS_REASON: readonly BookingStatus[] = ['lost', 'abandoned', 'suspended']
export const NOTE_CATEGORY = {
  general: 'General', sales: 'Sales', ops: 'Ops', cs: 'CS', finance: 'Finance', on_trail: 'On trail',
} as const
export const CS_TYPE = {
  insurance_address: 'Insurance, address and contact details', addon_followup: 'Add-on follow-up', other: 'Other',
} as const
export const ROOM_LABEL = { single: 'Single', double_twin: 'Double or twin' } as const
export const CONTACT_LABEL = { yes: 'May be contacted', no: 'Do not contact', unrecorded: 'Not recorded' } as const

export const VIEWS = [
  { key: 'mine', label: 'My bookings' },
  { key: 'attention', label: 'Needs attention' },
  { key: 'next30', label: 'Departing in 30 days' },
  { key: 'awaiting', label: 'Awaiting payment' },
  { key: 'all', label: 'All open and WON' },
] as const
export type ViewKey = (typeof VIEWS)[number]['key']
