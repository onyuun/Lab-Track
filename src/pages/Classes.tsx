import { useState } from 'react'

export default function Classes() {
  const [joining, setJoining] = useState(false)
  const [code, setCode] = useState('')

  return (
    <div className="mx-auto max-w-6xl">
      <h2 className="mb-6 font-display text-lg font-semibold text-slate-500">Active Classes</h2>

      <div className="grid gap-5 md:grid-cols-2">
        <button
          onClick={() => setJoining(true)}
          className="flex h-28 items-center justify-center rounded-2xl border-4 border-dashed border-slate-300 font-display text-xl font-semibold text-slate-400 hover:border-slate-400 hover:text-slate-500 dark:border-slate-600"
        >
          + Join class
        </button>
      </div>

      {joining && (
        <div className="fixed inset-0 z-20 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-2xl rounded-2xl bg-white shadow-xl dark:bg-card-dark">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-600">
              <span className="font-semibold text-link">Join Class</span>
              <button
                onClick={() => setJoining(false)}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-flag text-xl text-white"
                aria-label="Close"
              >
                ×
              </button>
            </div>
            <div className="px-6 py-8 md:px-10">
              <p className="font-display text-2xl font-bold text-slate-800 md:text-3xl dark:text-white">
                Enter the class code given to you by your teacher.
              </p>
              <input
                className="mt-6 w-full rounded-lg border-b-2 border-slate-300 bg-slate-100 px-4 py-3 outline-none focus:border-link dark:bg-slate-700"
                placeholder="Class Code"
                value={code}
                onChange={(e) => setCode(e.target.value)}
              />
              <p className="mt-3 text-sm text-slate-400">Joining classes is the next feature to build.</p>
              <div className="mt-8 flex justify-end">
                <button disabled className="rounded-full bg-brand px-12 py-3 font-semibold text-white opacity-60">
                  Join class
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
