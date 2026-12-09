import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { APP_NAME } from '@/components/LegalPage'
import { SignInCard } from '@/components/SignInCard'
import { getSession } from '@/lib/session'

export const metadata: Metadata = { title: APP_NAME, description: 'The internal booking platform for RAW Travel staff.', robots: { index: true, follow: true } }

/** Public home page (also the homepage Google shows on its sign-in screen): the sign-in screen itself. Signed-in staff go straight to the dashboard. */
export default async function Home() {
  if (await getSession()) redirect('/dashboard')
  return <SignInCard />
}
