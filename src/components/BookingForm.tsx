'use client'
import { ActionForm, type FormResult } from '@/components/ActionForm'
import { validateDates } from '@/lib/dates'

/** The booking form (new booking, and the Booking details / Special requests tabs). Date rules are checked before sending. */
export function BookingForm({ action, canOverride, className, children }: {
  action: (fd: FormData) => Promise<FormResult>
  canOverride: boolean
  className?: string
  children: React.ReactNode
}) {
  const precheck = (fd: FormData): FormResult => {
    const v = Object.fromEntries([...fd.entries()].map(([k, x]) => [k, typeof x === 'string' && x.trim() ? x.trim() : null])) as Record<string, string | null>
    const errors = validateDates(v)
    if (!errors.length) return
    if (canOverride && String(fd.get('override_reason') ?? '').trim()) return
    return { error: errors.join('. ') + (canOverride ? '. As an admin you can enter a reason to override.' : '.'), field: canOverride ? 'override_reason' : undefined, tab: 'booking' }
  }
  return <ActionForm action={action} precheck={precheck} className={className}>{children}</ActionForm>
}
