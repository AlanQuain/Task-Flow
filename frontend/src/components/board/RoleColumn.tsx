import { useDroppable } from '@dnd-kit/core'
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { ChevronsLeft, ChevronsRight, Hand, Plus, UserRound } from 'lucide-react'
import { useRoles } from '../../context/RolesContext'
import type { Issue, Role } from '../../types'
import SortableIssueCard from './IssueCard'

interface Props {
  role: Role
  issues: Issue[]
  expanded: boolean
  isMine: boolean
  freshIds: Set<number>
  dragDisabled?: boolean
  canAdd?: boolean
  onToggle: (role: Role) => void
  onCardClick: (issue: Issue) => void
  onClaim: (issue: Issue) => void
  onAdd: (role: Role) => void
}

export default function RoleColumn({
  role,
  issues,
  expanded,
  isMine,
  freshIds,
  dragDisabled,
  canAdd = true,
  onToggle,
  onCardClick,
  onClaim,
  onAdd,
}: Props) {
  const { meta } = useRoles()
  const m = meta(role)
  const { setNodeRef, isOver } = useDroppable({ id: role })
  const hasFresh = issues.some((i) => freshIds.has(i.id))
  const unclaimed = issues.filter((i) => !i.assignee).length

  // ---------- 折叠态：细条 ----------
  if (!expanded) {
    return (
      <button
        ref={setNodeRef}
        onClick={() => onToggle(role)}
        title={`展开 ${m.name} 队列（${issues.length} 个议题）`}
        className={`relative flex w-12 shrink-0 flex-col items-center gap-3 self-stretch overflow-hidden rounded-2xl border py-3 transition min-h-[360px] ${
          isOver
            ? 'border-violet-500 bg-violet-500/10 ring-2 ring-violet-500/40'
            : 'border-slate-200/80 bg-white/50 hover:border-violet-400/40 hover:bg-white dark:border-slate-800 dark:bg-slate-900/40 dark:hover:bg-slate-900/70'
        }`}
      >
        <span className={`h-1 w-6 shrink-0 rounded-full bg-gradient-to-r ${m.bar}`} />
        <span className={`relative h-2.5 w-2.5 shrink-0 rounded-full ${m.dot}`}>
          {hasFresh && (
            <span className={`absolute inset-0 animate-ping rounded-full ${m.dot}`} />
          )}
        </span>
        <span
          className="text-xs font-bold tracking-widest text-slate-500 dark:text-slate-400"
          style={{ writingMode: 'vertical-rl' }}
        >
          {m.name}
        </span>
        <span
          className={`flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[11px] font-bold tabular-nums ${m.chip}`}
        >
          {issues.length}
        </span>
        {unclaimed > 0 && (
          <span
            className="flex h-5 min-w-5 animate-pulse items-center justify-center rounded-full bg-amber-500/15 px-1 text-[11px] font-bold tabular-nums text-amber-600 ring-1 ring-amber-500/30 dark:text-amber-400"
            title={`${unclaimed} 个待认领`}
          >
            {unclaimed}
          </span>
        )}
        <span className="mt-auto text-slate-300 dark:text-slate-600">
          <ChevronsRight size={14} />
        </span>
      </button>
    )
  }

  // ---------- 展开态：完整列（高度随内容自适应，不做内部滚动） ----------
  return (
    <section
      className={`flex w-[320px] shrink-0 flex-col overflow-hidden rounded-2xl border backdrop-blur transition ${
        isOver
          ? 'border-violet-500/60 ring-2 ring-violet-500/30'
          : isMine
            ? 'border-violet-400/40 dark:border-violet-500/30'
            : 'border-slate-200/80 dark:border-slate-800'
      } bg-white/60 dark:bg-slate-900/50`}
    >
      <div className={`h-1 shrink-0 bg-gradient-to-r ${m.bar}`} />
      <header className="px-3.5 pb-2.5 pt-3">
        <div className="flex items-center gap-2">
          <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${m.dot}`} />
          <h2 className="truncate text-sm font-bold tracking-wide">{m.name}</h2>
          <span
            className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums ${m.chip}`}
          >
            {issues.length}
          </span>
          <span className="flex-1" />
          {canAdd && (
            <button
              className="shrink-0 rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-violet-500 dark:hover:bg-slate-800"
              title={`在「${m.name}」队列新建议题`}
              onClick={() => onAdd(role)}
            >
              <Plus size={15} />
            </button>
          )}
          <button
            className="shrink-0 rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-violet-500 dark:hover:bg-slate-800"
            title="折叠队列"
            onClick={() => onToggle(role)}
          >
            <ChevronsLeft size={15} />
          </button>
        </div>
        {(isMine || unclaimed > 0) && (
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            {isMine && (
              <span className="inline-flex items-center gap-1 rounded-full bg-violet-500/10 px-1.5 py-0.5 text-[10px] font-bold text-violet-500 ring-1 ring-violet-500/25 dark:text-violet-300">
                <UserRound size={10} />
                我的队列
              </span>
            )}
            {unclaimed > 0 && (
              <span
                className={`inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-600 ring-1 ring-amber-500/30 dark:text-amber-400 ${
                  isMine ? 'animate-pulse' : ''
                }`}
                title={`${unclaimed} 个议题等待${m.name}成员认领`}
              >
                <Hand size={10} />
                {unclaimed} 待认领
              </span>
            )}
          </div>
        )}
      </header>

      <SortableContext items={issues.map((i) => i.id)} strategy={verticalListSortingStrategy}>
        <div
          ref={setNodeRef}
          className={`flex-1 space-y-3 px-3 pb-3 transition ${
            isOver ? 'bg-violet-500/[0.05]' : ''
          }`}
        >
          {issues.map((issue) => (
            <SortableIssueCard
              key={issue.id}
              issue={issue}
              disabled={dragDisabled}
              fresh={freshIds.has(issue.id)}
              claimable={isMine && !issue.assignee}
              onClick={onCardClick}
              onClaim={onClaim}
            />
          ))}
          {issues.length === 0 && (
            <div className="flex h-28 items-center justify-center rounded-xl border-2 border-dashed border-slate-200 text-xs text-slate-400 dark:border-slate-700/80 dark:text-slate-500">
              暂无议题，拖入卡片即可流转到{m.name}
            </div>
          )}
        </div>
      </SortableContext>
    </section>
  )
}
