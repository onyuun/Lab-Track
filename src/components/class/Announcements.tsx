import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { useLive } from '../../lib/live'
import { formatWhen } from '../../lib/types'

type Post = { id: string; body: string; created_at: string }

// Short notes from the teacher to the whole class. Students get a notification.
export default function Announcements({ classId, canPost }: { classId: string; canPost: boolean }) {
  const [posts, setPosts] = useState<Post[] | null>(null)
  const [limit, setLimit] = useState(3)
  const [more, setMore] = useState(false)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    const { data } = await supabase
      .from('announcements')
      .select('id, body, created_at')
      .eq('class_id', classId)
      .order('created_at', { ascending: false })
      .limit(limit + 1)
    const list = (data as Post[]) ?? []
    setMore(list.length > limit)
    setPosts(list.slice(0, limit))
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
    load()
  }

  async function remove(id: string) {
    if (!confirm('Delete this announcement?')) return
    await supabase.from('announcements').delete().eq('id', id)
    load()
  }

  if (!canPost && posts?.length === 0) return null

  return (
    <section className="rounded-2xl bg-white p-6 shadow-sm dark:bg-card-dark">
      <h2 className="mb-3 font-display text-lg font-semibold text-slate-800 dark:text-white">Announcements</h2>
      {canPost && (
        <div className="mb-4">
          <textarea
            rows={2}
            maxLength={1000}
            className="w-full rounded-xl bg-slate-100 px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-link dark:bg-slate-700"
            placeholder="e.g. Bring your own jumper wires next lab."
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <div className="mt-2 flex items-center justify-between gap-3">
            <p className="text-xs text-slate-400">Every student in the class gets a notification.</p>
            <button onClick={post} disabled={busy || !text.trim()} className="rounded-full bg-brand px-5 py-2 text-sm font-semibold text-white disabled:opacity-40">
              {busy ? 'Posting…' : 'Post'}
            </button>
          </div>
          {error && <p className="mt-2 text-sm text-flag">{error}</p>}
        </div>
      )}
      {posts === null ? (
        <div className="h-12 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-700" />
      ) : posts.length === 0 ? (
        <p className="text-sm text-slate-400">Nothing posted yet.</p>
      ) : (
        <ul className="max-h-80 divide-y divide-slate-100 overflow-y-auto pr-1 dark:divide-slate-700">
          {posts.map((p) => (
            <li key={p.id} className="py-3">
              <p className="whitespace-pre-line">{p.body}</p>
              <p className="mt-1 text-xs text-slate-400">
                {formatWhen(p.created_at)}
                {canPost && (
                  <button onClick={() => remove(p.id)} className="ml-3 hover:text-flag">
                    Delete
                  </button>
                )}
              </p>
            </li>
          ))}
        </ul>
      )}
      {more && (
        <button onClick={() => setLimit(limit + 10)} className="btn-soft mt-2">
          Show older
        </button>
      )}
    </section>
  )
}
