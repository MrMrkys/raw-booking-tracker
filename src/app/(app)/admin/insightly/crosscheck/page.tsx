import { redirect } from 'next/navigation'

/** The cross-check now lives on the Insightly page (card toggle); this keeps the old address working. */
export default async function CrossCheckRedirect({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const { show } = await searchParams
  redirect(`/admin/insightly?view=crosscheck${show ? `&show=${encodeURIComponent(show)}` : ''}`)
}
