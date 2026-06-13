import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ArrowLeftRight,
  AtSign,
  Bell,
  CheckCheck,
  CheckCircle2,
  Hand,
  MessageSquare,
  UserRound,
  UserCheck,
} from 'lucide-react'
import { useNotifications } from '../context/NotificationContext'
import { timeAgo } from '../utils'

const TYPE_ICON: Record<string, { icon: React.ReactNode; cls: string }> = {
  incoming: { icon: <ArrowLeftRight size={14} />, cls: 'bg-sky-500/10 text-sky-500' },
  assigned: { icon: <UserRound size={14} />, cls: 'bg-violet-500/10 text-violet-500' },
  claimed: { icon: <Hand size={14} />, cls: 'bg-amber-500/10 text-amber-500' },
  completed: { icon: <CheckCircle2 size={14} />, cls: 'bg-emerald-500/10 text-emerald-500' },
  commented: { icon: <MessageSquare size={14} />, cls: 'bg-indigo-500/10 text-indigo-500' },
  mentioned: { icon: <AtSign size={14} />, cls: 'bg-violet-500/10 text-violet-500' },
  reopened: { icon: <ArrowLeftRight size={14} />, cls: 'bg-rose-500/10 text-rose-500' },
  approval: { icon: <UserCheck size={14} />, cls: 'bg-amber-500/10 text-amber-500' },
}

function isApprovalNotice(type: string, issueId: number | null, message: string) {
  return type === 'approval' || (!issueId && message.includes('申请加入'))
}

export default function NotificationBell({ onOpenSettings }: { onOpenSettings?: () => void }) {
  const { items, unread, markRead } = useNotifications()
  const [open, setOpen] = useState(false)
  const wrapRef = useRef<HTMLDivElement>(null)
  const navigate = useNavigate()

  useEffect(() => {
    function onDown(e: MouseEvent) {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [])

  async function handleClick(n: { id: number; issue_id: number | null; read: boolean; type: string; message: string }) {
    if (!n.read) await markRead([n.id]).catch(() => {})
    if (n.issue_id) {
      setOpen(false)
      navigate(`/?issue=${n.issue_id}`)
    } else if (isApprovalNotice(n.type, n.issue_id, n.message) && onOpenSettings) {
      setOpen(false)
      onOpenSettings()
    }
  }

  return (
    <div className="relative" ref={wrapRef}>
      <button
        className="icon-btn relative"
        title="消息提醒"
        onClick={() => setOpen((o) => !o)}
      >
        <Bell size={17} />
        {unread > 0 && (
          <span className="absolute -right-1.5 -top-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white shadow-md shadow-rose-500/40">
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-12 z-50 w-[22.5rem] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl animate-pop dark:border-slate-700 dark:bg-slate-900">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 dark:border-slate-800">
            <p className="text-sm font-bold">
              消息提醒
              {unread > 0 && <span className="ml-2 text-xs font-medium text-rose-500">{unread} 条未读</span>}
            </p>
            {unread > 0 && (
              <button
                className="inline-flex items-center gap-1 text-xs font-medium text-slate-400 transition hover:text-violet-500"
                onClick={() => markRead(null)}
              >
                <CheckCheck size={13} />
                全部已读
              </button>
            )}
          </div>
          <div className="max-h-[24rem] overflow-y-auto">
            {items.length === 0 && (
              <div className="flex flex-col items-center gap-2 py-10 text-slate-400">
                <Bell size={22} className="opacity-40" />
                <p className="text-xs">暂无消息，协作动态会出现在这里</p>
              </div>
            )}
            {items.map((n) => {
              const meta = TYPE_ICON[n.type] ?? TYPE_ICON.incoming
              return (
                <button
                  key={n.id}
                  onClick={() => handleClick(n)}
                  className={`flex w-full items-start gap-3 border-b border-slate-50 px-4 py-3 text-left transition last:border-0 hover:bg-slate-50 dark:border-slate-800/60 dark:hover:bg-slate-800/50 ${
                    n.read ? 'opacity-60' : ''
                  }`}
                >
                  <span
                    className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${meta.cls}`}
                  >
                    {meta.icon}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13px] leading-snug">{n.message}</span>
                    <span className="mt-0.5 block text-[11px] text-slate-400">
                      {timeAgo(n.created_at)}
                    </span>
                  </span>
                  {!n.read && (
                    <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-rose-500" />
                  )}
                </button>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
