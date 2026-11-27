import type { Metadata } from 'next'
import { APP_NAME } from '@/components/LegalPage'
import { SignInCard } from '@/components/SignInCard'

export const metadata: Metadata = { title: `Sign in · ${APP_NAME}` }

export default async function Login({ searchParams }: { searchParams: Promise<{ error?: string; alt?: string }> }) {
  const { error, alt } = await searchParams
  return <SignInCard error={error} alt={alt} />
}
