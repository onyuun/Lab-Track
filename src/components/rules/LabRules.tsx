import { useState } from 'react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../auth/AuthProvider'
import { LAB_RULES, LAB_RULES_VERSION } from '../../lib/labRules'
import { primaryButton } from '../Modal'

export function RulesList() {
  return (
    <ol className="space-y-3">
      {LAB_RULES.map((r, i) => (
        <li key={r.title} className="flex gap-3">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-soft font-display text-sm font-bold text-brand dark:bg-brand/20">
            {i + 1}
          </span>
          <div>
            <p className="font-semibold text-slate-800 dark:text-white">{r.title}</p>
            <p className="text-sm text-slate-600 dark:text-slate-300">{r.body}</p>
          </div>
        </li>
      ))}
    </ol>
  )
}

// Shown to a group leader who hasn't agreed yet. Agreeing once covers every later request.
export default function LabRulesAgreement() {
  const { refreshProfile } = useAuth()
  const [ticked, setTicked] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function agree() {
    setBusy(true)
    setError('')
    const { error } = await supabase.rpc('agree_lab_rules', { p_version: LAB_RULES_VERSION })
    if (error) {
      setError(error.message)
      setBusy(false)
      return
    }
    await refreshProfile()
  }

  return (
    <section className="rounded-2xl border-2 border-brand bg-white p-6 shadow-sm dark:bg-card-dark">
      <h2 className="font-display text-lg font-semibold text-slate-800 dark:text-white">Lab rules</h2>
      <p className="mb-5 text-sm text-slate-500">Before your group's first request, read the rules and agree to them. You only do this once.</p>
      <RulesList />
      <label className="mt-6 flex cursor-pointer items-start gap-3 rounded-xl bg-slate-50 p-4 text-sm dark:bg-slate-700/40">
        <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-brand" checked={ticked} onChange={(e) => setTicked(e.target.checked)} />
        <span>I've read the lab rules. I understand that, as group leader, missing or damaged items can be charged to my school account.</span>
      </label>
      {error && <p className="mt-3 text-sm text-flag">{error}</p>}
      <div className="mt-4 flex justify-end">
        <button onClick={agree} disabled={!ticked || busy} className={primaryButton}>
          {busy ? 'Saving…' : 'I agree'}
        </button>
      </div>
    </section>
  )
}
