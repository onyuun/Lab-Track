// A person's photo, or their first initial on a soft blue circle.
export default function Avatar({ url, name, className = 'h-9 w-9 text-sm' }: { url?: string | null; name: string; className?: string }) {
  if (url) return <img src={url} alt="" className={`shrink-0 rounded-full object-cover ${className}`} />
  return (
    <span className={`flex shrink-0 items-center justify-center rounded-full bg-brand-soft font-semibold text-brand uppercase dark:bg-slate-600 dark:text-white ${className}`}>
      {(name.trim() || '?').charAt(0)}
    </span>
  )
}
