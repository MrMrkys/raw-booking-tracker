import { CircleHelp } from 'lucide-react'
import Link from 'next/link'

/** A small "?" next to a page title that opens the matching part of the Help page. */
export function HelpLink({ topic, label }: { topic: string; label: string }) {
  return (
    <Link href={`/help#${topic}`} aria-label={`Help: ${label}`} data-tip={`Help: ${label}`} className="icon-btn !size-8 align-middle">
      <CircleHelp size={17} aria-hidden />
    </Link>
  )
}
