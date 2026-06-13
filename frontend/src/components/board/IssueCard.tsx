import { useEffect, useRef } from 'react'
import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { CalendarDays, CheckCircle2, Hand } from 'lucide-react'
import type { Issue } from '../../types'
import { displayName, dueLabel, dueState, richTextPreview } from '../../utils'
import { Avatar, MilestoneChip, PriorityPill, ProjectChip, TagChip } from '../ui'

interface CardProps {
  issue: Issue
  overlay?: boolean
  fresh?: boolean
  /** 当前用户可直接认领（议题在我的角色队列且无负责人） */
  claimable?: boolean
  onClick?: (issue: Issue) => void
  onClaim?: (issue: Issue) => void
}

/** 纯展示卡片，列内与拖拽浮层共用 */
export function IssueCardInner({ issue, overlay, fresh, claimable, onClaim }: CardProps) {
  const due = dueState(issue)
  const closed = issue.status === 'closed'
  const unclaimed = !issue.assignee && !closed
  const preview = richTextPreview(issue.description)

  return (
    <div
      className={`group/card relative rounded-xl border bg-white p-3.5 shadow-card transition dark:bg-slate-800/90 ${
        overlay
          ? 'rotate-2 scale-[1.03] cursor-grabbing border-slate-200/90 shadow-2xl ring-2 ring-violet-500/40 dark:border-slate-700/80'
          : unclaimed
            ? 'cursor-pointer border-amber-400/60 hover:border-amber-500 hover:shadow-glow dark:border-amber-500/40'
            : 'cursor-pointer border-slate-200/90 hover:border-violet-400/50 hover:shadow-glow dark:border-slate-700/80 dark:hover:border-violet-500/40'
      } ${fresh ? 'animate-arrive ring-2 ring-violet-500/50' : ''}`}
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <PriorityPill priority={issue.priority} />
        <span className="text-[10px] font-medium tabular-nums text-slate-300 dark:text-slate-600">
          #{issue.id}
        </span>
      </div>

      <p
        className={`mb-1 text-sm font-semibold leading-snug ${
          closed ? 'text-slate-400 line-through decoration-slate-300 dark:text-slate-500' : ''
        }`}
      >
        {closed && (
          <CheckCircle2 size={14} className="mr-1 inline-block -translate-y-px text-emerald-500" />
        )}
        {issue.title}
      </p>
      {preview && (
        <p className="mb-2.5 line-clamp-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
          {preview}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-1.5">
        {issue.project && <ProjectChip project={issue.project} />}
        {issue.milestone && <MilestoneChip milestone={issue.milestone} />}
        {issue.tags.slice(0, 2).map((tag) => (
          <TagChip key={tag} tag={tag} />
        ))}
        {issue.tags.length > 2 && (
          <span className="text-[11px] text-slate-400">+{issue.tags.length - 2}</span>
        )}
        <span className="flex-1" />
        {issue.due_date && !closed && (
          <span
            className={`inline-flex items-center gap-1 text-[11px] font-medium ${
              due === 'overdue'
                ? 'text-rose-500'
                : due === 'today'
                  ? 'text-amber-500'
                  : 'text-slate-400 dark:text-slate-500'
            }`}
          >
            <CalendarDays size={12} />
            {dueLabel(issue)}
          </span>
        )}
      </div>

      <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5 dark:border-slate-700/60">
        {issue.assignee ? (
          <span className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            <Avatar user={issue.assignee} size="sm" />
            {displayName(issue.assignee)}
          </span>
        ) : closed ? (
          <span className="text-[11px] text-slate-400">无负责人</span>
        ) : (
          <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/15 px-2 py-1 text-[11px] font-bold text-amber-600 ring-1 ring-amber-500/30 dark:text-amber-400">
            <Hand size={12} className="animate-pulse" />
            待认领
          </span>
        )}
        {claimable && !overlay ? (
          <button
            className="rounded-lg bg-amber-500 px-2.5 py-1 text-[11px] font-bold text-white shadow-md shadow-amber-500/30 transition hover:brightness-110 active:scale-95"
            title="认领这个议题，成为负责人"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation()
              onClaim?.(issue)
            }}
          >
            立即认领
          </button>
        ) : (
          <span className="text-[11px] text-slate-300 dark:text-slate-600">
            由 {displayName(issue.creator)} 创建
          </span>
        )}
      </div>
    </div>
  )
}

interface SortableProps extends CardProps {
  disabled?: boolean
}

export default function SortableIssueCard({
  issue,
  disabled,
  fresh,
  claimable,
  onClick,
  onClaim,
}: SortableProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: issue.id,
    disabled,
  })
  // 拖拽结束后浏览器仍会派发 click，标记避免误开详情
  const wasDragged = useRef(false)
  useEffect(() => {
    if (isDragging) wasDragged.current = true
  }, [isDragging])

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      {...attributes}
      {...listeners}
      className={isDragging ? 'opacity-40' : ''}
      onClick={() => {
        if (wasDragged.current) {
          wasDragged.current = false
          return
        }
        onClick?.(issue)
      }}
    >
      <IssueCardInner issue={issue} fresh={fresh} claimable={claimable} onClaim={onClaim} />
    </div>
  )
}
