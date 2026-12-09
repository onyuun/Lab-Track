// Soft blue shapes drifting slowly behind the page. Purely decorative.
export default function Backdrop({ strong = false }: { strong?: boolean }) {
  const o = strong ? 'opacity-70 dark:opacity-25' : 'opacity-40 dark:opacity-15'
  return (
    <div aria-hidden className="no-print pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <div className={`absolute -top-32 -left-24 h-[28rem] w-[28rem] rounded-full bg-brand-pastel blur-3xl animate-float-a ${o}`} />
      <div className={`absolute top-1/3 -right-32 h-[32rem] w-[32rem] rounded-full bg-sky-200 blur-3xl animate-float-b ${o}`} />
      <div className={`absolute -bottom-40 left-1/3 h-[26rem] w-[26rem] rounded-full bg-indigo-200 blur-3xl animate-float-c ${o}`} />
    </div>
  )
}
