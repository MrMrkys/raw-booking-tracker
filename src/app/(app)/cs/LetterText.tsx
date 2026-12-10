import { CopyButton } from '@/components/CopyButton'

/** Text with its [placeholders] marked. */
const Marked = ({ text }: { text: string }) => text.split(/(\[[^\]]+\])/).map((s, n) => (n % 2 ? <mark key={n} className="rounded-sm bg-warn-soft px-0.5 text-warn">{s}</mark> : s))

/** A letter's subject lines and its message, each with its own Copy. */
export function LetterText({ subjects, body }: { subjects: string[]; body: string }) {
  return (
    <>
      {subjects.length > 0 && (
        <div className="grid gap-2">
          <p className="label">{subjects.length > 1 ? 'Pick one' : 'Subject'}</p>
          {subjects.map((s, n) => (
            <div key={n} className="flex flex-wrap items-center justify-between gap-2">
              <p className="min-w-0 break-words"><Marked text={s} /></p>
              <CopyButton text={s} label={subjects.length > 1 ? `Copy subject ${n + 1}` : 'Copy subject'} />
            </div>
          ))}
        </div>
      )}
      <div className="grid gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2"><p className="label">Message</p><CopyButton text={body} label="Copy message" /></div>
        <p className="whitespace-pre-wrap break-words"><Marked text={body} /></p>
      </div>
    </>
  )
}
