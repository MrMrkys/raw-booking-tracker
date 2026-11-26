import Link from 'next/link'
import { ThemeToggle } from '@/components/ThemeToggle'

export const LEGAL_UPDATED = '27 November 2026'
// Confirm these two before relying on the pages: the mailbox that receives privacy requests and the law that governs the terms.
export const PRIVACY_CONTACT = 'privacy@rawtravel.com'
export const GOVERNING_LAW = 'Australia'

/** Shared shell for the public privacy policy and terms of service. No sign-in needed to read them. */
export function LegalPage({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <main className="min-h-screen px-4 py-10">
      <div className="fixed top-3 right-3"><ThemeToggle /></div>
      <article className="card raised mx-auto w-full max-w-3xl p-8 md:p-10 legal">
        <p className="text-xs text-muted tracking-wide uppercase">RAW Travel · Booking tracker</p>
        <h1 className="text-2xl font-semibold mt-1">{title}</h1>
        <p className="text-sm text-muted mt-1">Last updated {LEGAL_UPDATED}</p>
        <div className="mt-6 grid gap-6 leading-relaxed">{children}</div>
        <nav aria-label="Legal" className="mt-10 pt-5 border-t border-line flex flex-wrap gap-x-5 gap-y-2 text-sm">
          <Link href="/privacy" className="underline">Privacy Policy</Link>
          <Link href="/terms" className="underline">Terms of Service</Link>
          <Link href="/login" className="underline">Sign in</Link>
        </nav>
      </article>
    </main>
  )
}

export function Section({ h, children }: { h: string; children: React.ReactNode }) {
  return <section className="grid gap-2"><h2 className="text-lg font-semibold">{h}</h2>{children}</section>
}
export function List({ items }: { items: React.ReactNode[] }) {
  return <ul className="list-disc pl-5 grid gap-1.5">{items.map((x, i) => <li key={i}>{x}</li>)}</ul>
}
