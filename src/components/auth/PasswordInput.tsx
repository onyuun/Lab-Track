import { useState } from 'react'
import { fieldClass } from './AuthLayout'

type Props = {
  value: string
  onChange: (v: string) => void
  placeholder: string
  autoComplete: string
  invalid?: boolean
}

export default function PasswordInput({ value, onChange, placeholder, autoComplete, invalid }: Props) {
  const [show, setShow] = useState(false)
  return (
    <div className="relative">
      <input
        className={`${fieldClass} pr-20 ${invalid ? 'border-flag focus:border-flag' : ''}`}
        type={show ? 'text' : 'password'}
        placeholder={placeholder}
        autoComplete={autoComplete}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-label={placeholder}
        required
      />
      <button
        type="button"
        onClick={() => setShow(!show)}
        className="absolute top-1/2 right-3 -translate-y-1/2 rounded px-2 py-1 text-xs font-semibold text-slate-500 hover:text-slate-700 dark:hover:text-white"
      >
        {show ? 'Hide' : 'Show'}
      </button>
    </div>
  )
}
