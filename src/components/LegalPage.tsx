import Link from 'next/link'
import logo from '@/assets/raw-travel-logo.webp'
import { ThemeToggle } from '@/components/ThemeToggle'

export const LEGAL_UPDATED = '27 November 2026'
export const APP_NAME = 'RAW Booking Tracker'
export const GOVERNING_LAW = 'Australia'

/** The RAW Travel logo, drawn as a mask so it takes the brand colour (navy in light mode, white in dark; see .brand-logo). */
export function BrandLogo({ className = '' }: { className?: string }) {
  return <span role="img" aria-label="RAW Travel" className={`brand-logo ${className}`} style={{ '--logo': `url(${logo.src})` } as React.CSSProperties} />
}

/** Shared shell for the privacy policy and terms of service. No sign-in needed to read them. */
export function LegalPage({ title, current, children }: { title: string; current: '/privacy' | '/terms'; children: React.ReactNode }) {
  const links = [['/', 'Sign in'], ['/privacy', 'Privacy Policy'], ['/terms', 'Terms of Service']] as const
  return (
    <main className="min-h-screen px-4 py-10">
      <article className="card raised mx-auto w-full max-w-3xl p-6 sm:p-8 md:p-10 legal">
        <Link href="/" aria-label="RAW Travel, back to sign in" className="inline-block"><BrandLogo /></Link>
        <h1 className="text-2xl font-semibold mt-6">{title}</h1>
        <p className="text-sm text-muted mt-1">{APP_NAME} · Last updated {LEGAL_UPDATED}</p>
        <div className="mt-6 grid gap-6 leading-relaxed max-w-[68ch]">{children}</div>
        <footer className="mt-10 pt-5 border-t border-line flex flex-wrap items-center justify-between gap-4 text-sm">
          <nav aria-label="Site" className="flex flex-wrap gap-x-5 gap-y-2">
            {links.map(([href, label]) => (
              <Link key={href} href={href} aria-current={href === current ? 'page' : undefined} className={`inline-flex min-h-6 items-center ${href === current ? 'font-semibold no-underline' : 'underline'}`}>{label}</Link>
            ))}
          </nav>
          <ThemeToggle />
        </footer>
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
