import { isCurrent } from './domain'

/** FR-052: which person field a bulk reassign changes. */
export const REASSIGN_FIELDS = { sales_agent_id: 'Sales agent', ops_owner_id: 'Ops owner' } as const
export type ReassignField = keyof typeof REASSIGN_FIELDS
export const isReassignField = (v: unknown): v is ReassignField => typeof v === 'string' && v in REASSIGN_FIELDS

/** "upcoming": Open or WON bookings whose trip has not started yet. "current": every Open or WON booking. "all": every booking. */
export const REASSIGN_SCOPES = { upcoming: 'Open or WON, trip not started', current: 'All Open or WON', all: 'Every booking, including past and closed' } as const
export type ReassignScope = keyof typeof REASSIGN_SCOPES
export const isReassignScope = (v: unknown): v is ReassignScope => typeof v === 'string' && v in REASSIGN_SCOPES

type Row = { id: string; status: string; trip_start_date: string; sales_agent_id: string | null; ops_owner_id: string | null }

/** The bookings a bulk reassign would move from `from` (null means "no Ops owner yet"). Pure, so it is unit-tested. */
export function reassignCandidates<T extends Row>(rows: T[], field: ReassignField, from: string | null, scope: ReassignScope, today: string): T[] {
  return rows
    .filter((b) => (b[field] ?? null) === from)
    .filter((b) => scope === 'all' || (isCurrent(b.status) && (scope === 'current' || b.trip_start_date >= today)))
    .sort((a, b) => a.trip_start_date.localeCompare(b.trip_start_date))
}
