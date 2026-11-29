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
// kind: 'task' items are Not done / Done / Not applicable; 'supplier' items use the supplier states (FR-025, FR-026).
export const CHECKLIST = [
  { key: 'docs_ready', label: 'Docs ready', lead: 60, kind: 'task' },
  { key: 'app_created', label: 'App created', lead: 60, kind: 'task' },
  { key: 'hotel_reservation', label: 'Hotel reservation', lead: 45, kind: 'supplier' },
  { key: 'transfers_booked', label: 'Transfers', lead: 45, kind: 'supplier' },
  { key: 'bags_booked', label: 'Bags', lead: 45, kind: 'supplier' },
] as const
export type ChecklistKey = (typeof CHECKLIST)[number]['key']

export const CHECKLIST_STATUS = { not_done: 'Not done', done: 'Done', not_applicable: 'Not applicable' } as const
export const SUPPLIER_STATUS = {
  pending_confirmation: 'Pending confirmation', almost_complete: 'Almost complete', complete: 'Complete', cancelled: 'Cancelled', not_applicable: 'Not applicable',
} as const
export type ChecklistStatus = keyof typeof CHECKLIST_STATUS | keyof typeof SUPPLIER_STATUS
export const statusesFor = (kind: 'task' | 'supplier') => (kind === 'supplier' ? SUPPLIER_STATUS : CHECKLIST_STATUS) as Record<string, string>
export const defaultStatus = (kind: 'task' | 'supplier'): ChecklistStatus => (kind === 'supplier' ? 'pending_confirmation' : 'not_done')
/** FR-023, FR-028: a task item is open while Not done; a supplier item is open until Complete (or Not applicable). */
export const isOpenItem = (kind: 'task' | 'supplier', status: string) =>
  kind === 'supplier' ? status !== 'complete' && status !== 'not_applicable' : status === 'not_done'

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

/** FR-024: every item with a lead time. Admins can change the days in Admin > Settings; these are the defaults (A6). */
export const LEAD_ITEMS: { key: string; label: string; lead: number }[] = [
  ...CHECKLIST.map((c) => ({ key: c.key, label: c.label, lead: c.lead })),
  ...MILESTONES.filter((m) => 'lead' in m).map((m) => ({ key: m.key, label: m.label, lead: (m as { lead: number }).lead })),
]
export type Leads = Partial<Record<string, number>>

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
  // Temporary while the Insightly sync is checked (owner, 29 Nov 2026): bookings it created, newest first, any status.
  { key: 'insightly', label: 'New from Insightly' },
] as const
export type ViewKey = (typeof VIEWS)[number]['key']
