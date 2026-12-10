import { useBackTo } from '../lib/back'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { createPortal } from 'react-dom'
import { supabase } from '../lib/supabase'
import { formatWhen } from '../lib/types'
import { BellIcon } from './Icons'
import { announceUpdate } from '../lib/live'

type Note = {
  id: string
  title: string
  body: string
  link: string
  read_at: string | null
  created_at: string
}

// The bell: newest notifications and the unread count. New ones arrive instantly (Realtime, with a
// 20-second check as backup), pop up as a toast, and tell open pages to reload.
export default function NotificationBell({ userId }: { userId: string }) {
  const backState = useBackTo('previous page')
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [notes, setNotes] = useState<Note[]>([])
  const [unread, setUnread] = useState(0)
  const [limit, setLimit] = useState(20)
  const box = useRef<HTMLDivElement>(null)
  const [toast, setToast] = useState<Note | null>(null)
  const newest = useRef<string | null | undefined>(undefined) // undefined = first load, no toast

  const load = useCallback(async () => {
    if (!userId) return
    const [{ data }, { count }] = await Promise.all([
      supabase
        .from('notifications')
        .select('id, title, body, link, read_at, created_at')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(limit),
      supabase.from('notifications').select('id', { count: 'exact', head: true }).eq('user_id', userId).is('read_at', null),
    ])
    const list = (data as Note[]) ?? []
    setNotes(list)
    setUnread(count ?? 0)
    const top = list[0] ?? null
    if (newest.current !== undefined && top && top.id !== newest.current && !top.read_at) {
      setToast(top)
      announceUpdate()
    }
    newest.current = top?.id ?? null
  }, [userId, limit])

  useEffect(() => {
    load()
    const t = setInterval(() => {
      if (document.visibilityState === 'visible') load()
    }, 20000)
    return () => clearInterval(t)
  }, [load])

  // Instant: Supabase Realtime tells us when a notification for this person is added.
  const loadRef = useRef(load)
  loadRef.current = load
  useEffect(() => {
    if (!userId) return
    const ch = supabase
      .channel(`notes-${userId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${userId}` }, () => loadRef.current())
      .subscribe()
    return () => {
      supabase.removeChannel(ch)
    }
  }, [userId])

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), 8000)
    return () => clearTimeout(t)
  }, [toast])

  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [open])

  async function markAll() {
    await supabase.from('notifications').update({ read_at: new Date().toISOString() }).eq('user_id', userId).is('read_at', null)
    load()
  }

  async function openNote(n: Note) {
    setOpen(false)
    if (!n.read_at) {
      await supabase.from('notifications').update({ read_at: new Date().toISOString() }).eq('id', n.id)
      load()
    }
    if (n.link) navigate(n.link, { state: backState })
  }

  return (
    <div className="relative flex" ref={box}>
      <button
        onClick={() => {
          setOpen(!open)
          if (!open) load()
        }}
        className="relative flex h-9 w-9 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-700 dark:hover:text-white"
        aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'}
      >
        <BellIcon />
        {unread > 0 && (
          <span className="absolute -top-0.5 -right-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-flag px-1 text-[11px] font-bold text-white">
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </button>
      {toast &&
        !open &&
        createPortal(
          <div
            role="status"
            className="fixed inset-x-3 bottom-4 z-50 flex animate-rise items-start gap-3 rounded-2xl border-l-4 border-brand bg-white p-4 shadow-2xl sm:inset-x-auto sm:right-6 sm:bottom-6 sm:w-96 dark:bg-card-dark"
          >
            <span className="mt-0.5 text-brand">
              <BellIcon />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-slate-800 dark:text-white">{toast.title}</p>
              {toast.body && <p className="mt-0.5 line-clamp-3 text-sm text-slate-600 dark:text-slate-300">{toast.body}</p>}
              <div className="mt-2 flex gap-2">
                {toast.link && (
                  <button
                    onClick={() => (openNote(toast), setToast(null))}
                    className="rounded-full bg-brand px-4 py-1.5 text-sm font-semibold text-white hover:bg-brand-dark"
                  >
                    Open
                  </button>
                )}
                <button onClick={() => setToast(null)} className="btn-soft">
                  Dismiss
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
      {open && (
        <div className="fixed inset-x-3 top-16 z-20 max-h-[70vh] overflow-y-auto rounded-2xl bg-white shadow-xl sm:absolute sm:inset-x-auto sm:top-full sm:right-0 sm:mt-3 sm:w-96 dark:bg-card-dark">
          <div className="sticky top-0 flex items-center justify-between border-b border-slate-100 bg-white px-4 py-3 dark:border-slate-700 dark:bg-card-dark">
            <p className="font-display font-semibold text-slate-800 dark:text-white">Notifications</p>
            {unread > 0 && (
              <button onClick={markAll} className="btn-soft">
                Mark all as read
              </button>
            )}
          </div>
          {notes.length === 0 ? (
            <p className="p-6 text-center text-sm text-slate-400">Nothing yet. Updates on requests, reports and grades show up here.</p>
          ) : (
            <ul>
              {notes.map((n) => (
                <li key={n.id}>
                  <button
                    onClick={() => openNote(n)}
                    className={`flex w-full gap-3 px-4 py-3 text-left hover:bg-slate-50 dark:hover:bg-slate-700 ${n.read_at ? '' : 'bg-sky-50/60 dark:bg-slate-700/40'}`}
                  >
                    <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.read_at ? 'bg-transparent' : 'bg-link'}`} />
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-slate-800 dark:text-white">{n.title}</span>
                      {n.body && <span className="block text-sm text-slate-500">{n.body}</span>}
                      <span className="block text-xs text-slate-400">{formatWhen(n.created_at)}</span>
                    </span>
                  </button>
                </li>
              ))}
              {notes.length >= limit && (
                <li className="p-3 text-center">
                  <button onClick={() => setLimit(limit + 20)} className="btn-soft">
                    Show older
                  </button>
                </li>
              )}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}
