import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { APP_NAME, LegalPage } from '@/components/LegalPage'
import { getSession } from '@/lib/session'

export const metadata: Metadata = { title: APP_NAME, description: 'The internal booking tracker for RAW Travel staff.', robots: { index: true, follow: true } }

/** Public home page (also the homepage Google shows on its sign-in screen). Signed-in staff go straight to the dashboard. */
export default async function Home() {
  if (await getSession()) redirect('/dashboard')
  return (
    <LegalPage title={APP_NAME} home>
      <p>The {APP_NAME} is RAW Travel&rsquo;s internal system for managing client travel bookings, such as walking trips on the Camino de Santiago. Staff use it to keep one record of each booking, its travellers and checklist, and to see what needs doing before each trip.</p>
      <p>It is a private tool for RAW Travel staff and people RAW Travel has invited. Staff sign in with their company Google account. Clients do not use it and cannot sign in.</p>
      <p>Read how the Tracker handles personal information in the <Link href="/privacy" className="underline">Privacy Policy</Link>, and the rules for using it in the <Link href="/terms" className="underline">Terms of Service</Link>.</p>
      <p><Link href="/login" className="btn btn-primary">Staff sign in</Link></p>
    </LegalPage>
  )
}
