import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { useLive } from '../../lib/live'
import { useAuth } from '../../auth/AuthProvider'
import Avatar from '../Avatar'
import { formatWhen } from '../../lib/types'

type Post = { id: string; body: string; created_at: string; profiles: { full_name: string | null; avatar_url: string | null } | null }

const MAX = 1000
const DAY = 86400000

function ago(iso: string) {
  const s = (Date.now() - new Date(iso).getTime()) / 1000
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.floor(s / 60)} min ago`
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`
  return formatWhen(iso)
}

const Megaphone = () => (
  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M3 11v2a1 1 0 0 0 1 1h2l5 4V6L6 10H4a1 1 0 0 0-1 1z" />
    <path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" />
  </svg>
)

// Short notes from the teacher to the whole class. Students get a notification.
export default function Announcements({ classId, canPost }: { classId: string; canPost: boolean }) {
  const { profile } = useAuth()
  const [posts, setPosts] = useState<Post[] | null>(null)
  const [limit, setLimit] = useState(1)
  const [total, setTotal] = useState(0)
  const [text, setText] = useState('')
  const [focused, setFocused] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [confirming, setConfirming] = useState<string | null>(null)

  const load = useCallback(async () => {
    const [{ data }, { count }] = await Promise.all([
      supabase
        .from('announcements')
        .select('id, body, created_at, profiles(full_name, avatar_url)')
        .eq('class_id', classId)
        .order('created_at', { ascending: false })
        .limit(limit),
      supabase.from('announcements').select('id', { count: 'exact', head: true }).eq('class_id', classId),
    ])
    setTotal(count ?? 0)
    setPosts((data as unknown as Post[]) ?? [])
  }, [classId, limit])

  useEffect(() => {
    load()
  }, [load])
  useLive(load, 30000)

  async function post() {
    setBusy(true)
    setError('')
    const { error } = await supabase.from('announcements').insert({ class_id: classId, body: text.trim() })
    setBusy(false)
    if (error) return setError(error.message)
    setText('')
    setFocused(false)
    load()
  }

  async function remove(id: string) {
    await supabase.from('announcements').delete().eq('id', id)
    setConfirming(null)
    load()
  }

  if (!canPost && posts?.length === 0) return null
  const open = focused || !!text

  return (
    <section className="overflow-hidden rounded-2xl bg-white shadow-sm dark:bg-card-dark">
      <div className="flex items-center gap-3 border-b border-slate-100 px-6 py-4 dark:border-slate-700">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-soft text-brand dark:bg-brand/20 dark:text-brand-pastel">
          <Megaphone />
        </span>
        <h2 className="font-display text-lg font-semibold text-slate-800 dark:text-white">Announcements</h2>
      </div>

      {canPost && (
        <div className="border-b border-slate-100 px-6 py-4 dark:border-slate-700">
          <div className="flex gap-3">
            <Avatar url={profile?.avatar_url} name={profile?.full_name ?? ''} />
            <div className="min-w-0 flex-1">
              <textarea
                rows={open ? 3 : 1}
                maxLength={MAX}
                className="w-full resize-none rounded-2xl bg-slate-100 px-4 py-2.5 text-sm outline-none transition-all focus:bg-white focus:ring-2 focus:ring-link dark:bg-slate-700 dark:focus:bg-slate-700"
                placeholder="Post something to your class…"
                value={text}
                onFocus={() => setFocused(true)}
                onBlur={() => setFocused(false)}
                onChange={(e) => setText(e.target.value)}
              />
              {open && (
                <div className="mt-2 flex items-center justify-between gap-3">
                  <p className="text-xs text-slate-400">
                    Students get notified · {text.length}/{MAX}
                  </p>
                  <button
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={post}
                    disabled={busy || !text.trim()}
                    className="rounded-full bg-brand px-5 py-1.5 text-sm font-semibold text-white hover:bg-brand-dark disabled:opacity-40"
                  >
                    {busy ? 'Posting…' : 'Post'}
                  </button>
                </div>
              )}
              {error && <p className="mt-2 text-sm text-flag">{error}</p>}
            </div>
          </div>
        </div>
      )}

      <div className="px-6 py-4">
        {posts === null ? (
          <div className="h-16 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-700" />
        ) : posts.length === 0 ? (
          <p className="py-2 text-center text-sm text-slate-400">No announcements yet.</p>
        ) : (
          <ul className="max-h-96 space-y-3 overflow-y-auto pr-1">
            {posts.map((p, i) => {
              const name = p.profiles?.full_name || 'Teacher'
              const fresh = i === 0 && Date.now() - new Date(p.created_at).getTime() < DAY
              return (
                <li
                  key={p.id}
                  className={`rounded-xl border-l-4 p-4 ${fresh ? 'border-brand bg-brand-soft/60 dark:bg-brand/10' : 'border-slate-200 bg-slate-50 dark:border-slate-600 dark:bg-slate-700/40'}`}
                >
                  <div className="flex items-center gap-3">
                    <Avatar url={p.profiles?.avatar_url} name={name} className="h-8 w-8 text-xs" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-slate-800 dark:text-white">{name}</p>
                      <p className="text-xs text-slate-500" title={formatWhen(p.created_at)}>
                        {ago(p.created_at)}
                      </p>
                    </div>
                    {fresh && <span className="rounded-full bg-brand px-2 py-0.5 text-[11px] font-bold text-white">NEW</span>}
                    {canPost &&
                      (confirming === p.id ? (
                        <span className="flex items-center gap-2 text-xs">
                          <button onClick={() => remove(p.id)} className="font-semibold text-flag hover:underline">
                            Delete
                          </button>
                          <button onClick={() => setConfirming(null)} className="text-slate-500 hover:underline">
                            Cancel
                          </button>
                        </span>
                      ) : (
                        <button
                          onClick={() => setConfirming(p.id)}
                          aria-label="Delete announcement"
                          className="rounded-full p-1.5 text-slate-400 hover:bg-red-50 hover:text-flag dark:hover:bg-slate-600"
                        >
                          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
                            <path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" />
                          </svg>
                        </button>
                      ))}
                  </div>
                  <p className="mt-2 break-words whitespace-pre-line text-slate-700 dark:text-slate-200">{p.body}</p>
                </li>
              )
            })}
          </ul>
        )}
        {total > 1 && (
          <div className="mt-3 flex flex-wrap gap-2">
            {posts && posts.length < total && (
              <button onClick={() => setLimit(limit === 1 ? 6 : limit + 10)} className="btn-soft">
                {limit === 1 ? `See older (${total - 1})` : 'Show more'}
              </button>
            )}
            {limit > 1 && (
              <button onClick={() => setLimit(1)} className="btn-soft">
                Show less
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  )
}
