const STEPS = ['Account', 'About you', 'Verify', 'Done']

export default function Stepper({ step }: { step: number }) {
  return (
    <ol className="mb-10 flex items-start" aria-label={`Step ${step} of ${STEPS.length}`}>
      {STEPS.map((label, i) => {
        const n = i + 1
        const done = n < step
        const current = n === step
        return (
          <li key={label} className={`flex items-start ${n < STEPS.length ? 'flex-1' : ''}`}>
            <div className="flex flex-col items-center gap-1">
              <span
                className={`flex h-10 w-10 items-center justify-center rounded-full border-2 font-display text-sm font-bold ${
                  done
                    ? 'border-brand bg-brand text-white'
                    : current
                      ? 'border-brand bg-white text-brand ring-4 ring-green-100 dark:bg-page-dark dark:ring-green-900'
                      : 'border-slate-200 text-slate-400 dark:border-slate-600'
                }`}
                aria-current={current ? 'step' : undefined}
              >
                {done ? '✓' : n}
              </span>
              <span className={`text-xs ${current ? 'font-semibold text-slate-700 dark:text-white' : 'text-slate-400'}`}>{label}</span>
            </div>
            {n < STEPS.length && <div className={`mt-5 h-0.5 flex-1 ${done ? 'bg-brand' : 'bg-slate-200 dark:bg-slate-600'}`} />}
          </li>
        )
      })}
    </ol>
  )
}
