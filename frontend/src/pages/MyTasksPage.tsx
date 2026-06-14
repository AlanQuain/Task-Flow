import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  ArrowLeftRight,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Inbox,
  PenSquare,
  Users,
} from 'lucide-react'
import { api } from '../api'
import { useAuth } from '../context/AuthContext'
import { useProjectScope } from '../context/ProjectScopeContext'
import { useCanComplete, useRoles } from '../context/RolesContext'
import { useToast } from '../context/ToastContext'
import IssueDetail from '../components/IssueDetail'
import IssueModal from '../components/IssueModal'
import TransferDialog from '../components/TransferDialog'
import ConfirmDialog from '../components/ConfirmDialog'
import { Avatar, MilestoneChip, PriorityPill, RoleChip } from '../components/ui'
import { PRIORITY_META, type Issue, type Role } from '../types'
import { displayName, dueLabel, dueState, isOverdue, timeAgo } from '../utils'
import { canTransferIssue } from '../utils/issuePermissions'

type Tab = 'assigned' | 'created' | 'participated'

const TABS: { key: Tab; label: string; icon: React.ReactNode; empty: string }[] = [
  { key: 'assigned', label: '指派给我', icon: <Inbox size={15} />, empty: '暂时没有指派给你的议题，去团队看板认领一个吧' },
  { key: 'created', label: '我创建的', icon: <PenSquare size={15} />, empty: '你还没有创建过议题' },
  { key: 'participated', label: '我参与的', icon: <Users size={15} />, empty: '参与流转或评论过的议题会出现在这里' },
]

function sortIssues(list: Issue[]): Issue[] {
  return [...list].sort((a, b) => {
    if (a.status !== b.status) return a.status === 'open' ? -1 : 1
    const pr = PRIORITY_META[a.priority].rank - PRIORITY_META[b.priority].rank
    if (pr !== 0) return pr
    const ad = a.due_date ? new Date(a.due_date).getTime() : Infinity
    const bd = b.due_date ? new Date(b.due_date).getTime() : Infinity
    return ad - bd
  })
}

export default function MyTasksPage() {
  const { user } = useAuth()
  const { scopeId } = useProjectScope()
  const { toast } = useToast()
  const canComplete = useCanComplete()
  const { roles } = useRoles()
  const [tab, setTab] = useState<Tab>('assigned')
  const [lists, setLists] = useState<Record<Tab, Issue[] | null>>({
    assigned: null,
    created: null,
    participated: null,
  })
  const [detailId, setDetailId] = useState<number | null>(null)
  const [editIssue, setEditIssue] = useState<Issue | null>(null)
  const [transferIssue, setTransferIssue] = useState<Issue | null>(null)
  const [completeIssue, setCompleteIssue] = useState<Issue | null>(null)

  const load = useCallback(async () => {
    try {
      const [assigned, created, participated] = await Promise.all([
        api.listIssues({ status: 'open', assignee_me: true }),
        api.listIssues({ status: 'all', creator_me: true }),
        api.listIssues({ status: 'all', participated: true }),
      ])
      // 全局项目范围过滤
      const scoped = (xs: Issue[]) =>
        scopeId === null ? xs : xs.filter((i) => i.project?.id === scopeId)
      setLists({
        assigned: sortIssues(scoped(assigned)),
        created: sortIssues(scoped(created)),
        participated: sortIssues(scoped(participated)),
      })
    } catch (err) {
      toast('error', err instanceof Error ? err.message : '加载任务失败')
    }
  }, [toast, scopeId])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    const onIncoming = () => load()
    window.addEventListener('taskflow:incoming', onIncoming)
    return () => window.removeEventListener('taskflow:incoming', onIncoming)
  }, [load])

  const current = lists[tab]
  const assignedOpen = lists.assigned ?? []
  const headerStats = useMemo(
    () => ({
      total: assignedOpen.length,
      dueToday: assignedOpen.filter((i) => dueState(i) === 'today').length,
      overdue: assignedOpen.filter(isOverdue).length,
    }),
    [assignedOpen]
  )

  return (
    <div className="animate-fade-up">
      <div className="mb-5 flex flex-wrap items-end gap-3">
        <div className="mr-auto">
          <h1 className="text-2xl font-bold tracking-tight">我的任务</h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            安排给你的议题，处理完就流转给下一个环节
          </p>
        </div>
        <div className="flex gap-2.5 text-xs font-medium">
          <span className="rounded-xl border border-slate-200 bg-white/70 px-3 py-2 dark:border-slate-700 dark:bg-slate-800/50">
            待处理 <b className="ml-1 text-violet-500">{headerStats.total}</b>
          </span>
          <span className="rounded-xl border border-slate-200 bg-white/70 px-3 py-2 dark:border-slate-700 dark:bg-slate-800/50">
            今日到期 <b className={`ml-1 ${headerStats.dueToday ? 'text-amber-500' : ''}`}>{headerStats.dueToday}</b>
          </span>
          <span className="rounded-xl border border-slate-200 bg-white/70 px-3 py-2 dark:border-slate-700 dark:bg-slate-800/50">
            已逾期 <b className={`ml-1 ${headerStats.overdue ? 'text-rose-500' : ''}`}>{headerStats.overdue}</b>
          </span>
        </div>
      </div>

      {/* 标签页 */}
      <div className="mb-4 flex gap-1.5 rounded-2xl border border-slate-200/80 bg-white/60 p-1.5 backdrop-blur dark:border-slate-800 dark:bg-slate-900/50 sm:w-fit">
        {TABS.map((t) => {
          const count = lists[t.key]?.length
          return (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-medium transition ${
                tab === t.key
                  ? 'bg-gradient-to-r from-violet-600/15 to-indigo-600/15 text-violet-600 ring-1 ring-violet-500/25 dark:text-violet-300'
                  : 'text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800/70'
              }`}
            >
              {t.icon}
              {t.label}
              {count !== undefined && count !== null && (
                <span className="rounded-full bg-slate-500/10 px-1.5 text-[11px] font-bold tabular-nums">
                  {count}
                </span>
              )}
            </button>
          )
        })}
      </div>

      {/* 列表 */}
      {current === null ? (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-20 animate-pulse rounded-2xl bg-white/60 dark:bg-slate-900/50" />
          ))}
        </div>
      ) : current.length === 0 ? (
        <div className="card flex flex-col items-center gap-3 py-16 text-slate-400">
          <ClipboardList size={28} className="opacity-40" />
          <p className="text-sm">{TABS.find((t) => t.key === tab)?.empty}</p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {current.map((issue) => {
            const closed = issue.status === 'closed'
            const due = dueState(issue)
            return (
              <div
                key={issue.id}
                onClick={() => setDetailId(issue.id)}
                className="card group flex cursor-pointer flex-wrap items-center gap-3 px-4 py-3.5 transition hover:border-violet-400/50 hover:shadow-glow dark:hover:border-violet-500/40"
              >
                <PriorityPill priority={issue.priority} />
                <div className="min-w-0 flex-1 basis-56">
                  <p
                    className={`truncate text-sm font-semibold ${
                      closed ? 'text-slate-400 line-through' : ''
                    }`}
                  >
                    {closed && (
                      <CheckCircle2 size={13} className="mr-1 inline -translate-y-px text-emerald-500" />
                    )}
                    {issue.title}
                    <span className="ml-2 text-[11px] font-normal tabular-nums text-slate-300 dark:text-slate-600">
                      #{issue.id}
                    </span>
                  </p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-400">
                    <span>由 {displayName(issue.creator)} 创建 · {timeAgo(issue.created_at)}</span>
                    {issue.tags.slice(0, 3).map((t) => (
                      <span key={t} className="text-violet-500/80">
                        {t.includes('::') ? t : `#${t}`}
                      </span>
                    ))}
                  </p>
                </div>

                {issue.milestone && <MilestoneChip milestone={issue.milestone} />}
                <RoleChip role={issue.current_role} size="sm" />

                {issue.due_date && !closed && (
                  <span
                    className={`inline-flex items-center gap-1 text-xs font-medium ${
                      due === 'overdue'
                        ? 'text-rose-500'
                        : due === 'today'
                          ? 'text-amber-500'
                          : 'text-slate-400'
                    }`}
                  >
                    <CalendarDays size={13} />
                    {dueLabel(issue)}
                  </span>
                )}

                {issue.assignee && (
                  <span className="hidden items-center gap-1.5 text-xs text-slate-400 sm:inline-flex">
                    <Avatar user={issue.assignee} size="sm" />
                    {issue.assignee.id === user?.id ? '我' : displayName(issue.assignee)}
                  </span>
                )}

                {!closed && (
                  <span className="flex gap-1.5 opacity-0 transition group-hover:opacity-100">
                    {canTransferIssue(user, roles, issue) && (
                      <button
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-400 transition hover:border-violet-400 hover:text-violet-500 dark:border-slate-700"
                        title="流转给下一个环节"
                        onClick={(e) => {
                          e.stopPropagation()
                          setTransferIssue(issue)
                        }}
                      >
                        <ArrowLeftRight size={14} />
                      </button>
                    )}
                    {canComplete && (
                      <button
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-400 transition hover:border-emerald-400 hover:text-emerald-500 dark:border-slate-700"
                        title="验收完结议题"
                        onClick={(e) => {
                          e.stopPropagation()
                          setCompleteIssue(issue)
                        }}
                      >
                        <CheckCircle2 size={14} />
                      </button>
                    )}
                  </span>
                )}
              </div>
            )
          })}
        </div>
      )}

      {/* 弹窗们 */}
      {detailId !== null && (
        <IssueDetail
          issueId={detailId}
          onClose={() => setDetailId(null)}
          onChanged={load}
          onEdit={(issue) => {
            setDetailId(null)
            setEditIssue(issue)
          }}
        />
      )}
      {editIssue && (
        <IssueModal
          issue={editIssue}
          defaultRole={editIssue.current_role as Role}
          existingTags={[]}
          onClose={() => setEditIssue(null)}
          onSaved={load}
        />
      )}
      {transferIssue && (
        <TransferDialog
          issue={transferIssue}
          onClose={() => setTransferIssue(null)}
          onDone={load}
        />
      )}
      {completeIssue && (
        <ConfirmDialog
          icon={<CheckCircle2 size={20} />}
          iconCls="bg-emerald-500/10 text-emerald-500 ring-1 ring-emerald-500/20"
          title="验收并完结这个议题？"
          message={`确认「${completeIssue.title}」已通过验收。完结后所有参与者都会收到提醒。`}
          confirmText="验收完结"
          confirmCls="bg-emerald-600 shadow-emerald-600/25"
          onConfirm={async () => {
            try {
              await api.completeIssue(completeIssue.id)
              toast('success', '议题已验收完结 🎉')
              load()
            } catch (err) {
              toast('error', err instanceof Error ? err.message : '操作失败')
              throw err
            }
          }}
          onClose={() => setCompleteIssue(null)}
        />
      )}
    </div>
  )
}
