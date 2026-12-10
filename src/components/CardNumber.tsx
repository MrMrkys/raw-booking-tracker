/** A card's number and the words that say what it counts: beside it, or underneath when they do not fit. Orange only for a warning. */
export function CardNumber({ n, text, warn }: { n: number; text: string; warn?: boolean }) {
  return (
    <span className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
      <span className="text-2xl font-bold tabular-nums leading-none">{n.toLocaleString('en-AU')}</span>
      <span className={`text-xs ${warn ? 'text-warn' : 'text-muted'}`}>{text}</span>
    </span>
  )
}
