import { redirect } from 'next/navigation'

/** New booking now lives inside the Bookings page. */
export default function NewBooking() { redirect('/bookings') }
