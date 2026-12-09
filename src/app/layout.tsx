import type { Metadata } from 'next'
import { GeistMono } from 'geist/font/mono'
import '@fontsource-variable/source-sans-3'
import './globals.css'
import { APP_NAME } from '@/components/LegalPage'

export const metadata: Metadata = { title: APP_NAME, description: 'The internal booking platform for RAW Travel staff.', robots: { index: false, follow: false } }

// Sets the saved light/dark choice before first paint so the page never flashes the wrong theme.
const THEME_SCRIPT = "try{var t=localStorage.getItem('theme');if(t==='light'||t==='dark')document.documentElement.dataset.theme=t}catch(e){}"

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-AU" className={GeistMono.variable} suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} /></head>
      <body className="font-sans">{children}</body>
    </html>
  )
}
