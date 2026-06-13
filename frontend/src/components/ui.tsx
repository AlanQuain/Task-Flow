import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Flag } from 'lucide-react'
import { useRoles } from '../context/RolesContext'
import {
  FALLBACK_SCOPE_STYLE,
  PRIORITY_META,
  SCOPE_STYLES,
  COLOR_THEMES,
  type MilestoneBrief,
  type Priority,
  type ProjectBrief,
  type Role,
  type UserBrief,
} from '../types'
import { displayName } from '../utils'

export function Avatar({ user, size = 'md' }: { user: UserBrief; size?: 'sm' | 'md' }) {
  const { meta } = useRoles()
  const m = meta(user.role)
  const cls = size === 'sm' ? 'h-5 w-5 text-[10px] rounded-md' : 'h-7 w-7 text-xs rounded-lg'
  const name = displayName(user)
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center bg-gradient-to-br font-bold text-white ${m.avatar} ${cls}`}
      title={`${name} · ${m.name}`}
    >
      {name.slice(0, 1)}
    </span>
  )
}

export function RoleChip({ role, size = 'md' }: { role: Role; size?: 'sm' | 'md' }) {
  const { meta } = useRoles()
  const m = meta(role)
  const cls = size === 'sm' ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-0.5 text-[11px]'
  return (
    <span className={`inline-flex items-center gap-1 rounded-full font-semibold ${m.chip} ${cls}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${m.dot}`} />
      {m.name}
    </span>
  )
}

export function PriorityPill({ priority }: { priority: Priority }) {
  const pm = PRIORITY_META[priority]
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold ${pm.pill}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${pm.dot}`} />
      {pm.label}
    </span>
  )
}

/** 项目标识：彩色圆点 + 名称 */
export function ProjectChip({ project }: { project: ProjectBrief }) {
  const theme = COLOR_THEMES[project.color] ?? COLOR_THEMES.slate
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${theme.chip}`}
      title={`项目 ${project.name}${project.status === 'archived' ? '（已归档）' : ''}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${theme.dot}`} />
      {project.name}
    </span>
  )
}

/** 标签胶囊：scope::value 渲染为 GitLab 式双色 Scoped Label，普通标签保持紫色 */
export function TagChip({ tag, onRemove }: { tag: string; onRemove?: () => void }) {
  const idx = tag.indexOf('::')
  if (idx > 0) {
    const scope = tag.slice(0, idx)
    const value = tag.slice(idx + 2)
    const style = SCOPE_STYLES[scope] ?? FALLBACK_SCOPE_STYLE
    return (
      <span
        className={`inline-flex items-center overflow-hidden rounded-md text-[11px] font-semibold ring-1 ${style.ring}`}
      >
        <span className={`px-1.5 py-0.5 ${style.solid}`}>{scope}</span>
        <span className={`px-1.5 py-0.5 ${style.soft}`}>
          {value}
          {onRemove && (
            <button type="button" className="ml-1 opacity-60 hover:opacity-100" onClick={onRemove}>
              ×
            </button>
          )}
        </span>
      </span>
    )
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-md bg-violet-500/[0.08] px-1.5 py-0.5 text-[11px] font-medium text-violet-600 ring-1 ring-violet-500/15 dark:text-violet-300">
      #{tag}
      {onRemove && (
        <button type="button" className="opacity-60 hover:opacity-100" onClick={onRemove}>
          ×
        </button>
      )}
    </span>
  )
}

/** 里程碑徽章（含发布倒计时着色：临近/逾期变橙红） */export function MilestoneChip({ milestone }: { milestone: MilestoneBrief }) {
  const released = milestone.status === 'closed'
  const days = Math.ceil(
    (new Date(milestone.due_date).getTime() - Date.now()) / 86400000
  )
  const urgent = !released && days <= 2
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-semibold ring-1 ${
        released
          ? 'bg-slate-500/10 text-slate-500 ring-slate-500/20 dark:text-slate-400'
          : urgent
            ? 'bg-amber-500/10 text-amber-600 ring-amber-500/25 dark:text-amber-400'
            : 'bg-indigo-500/10 text-indigo-600 ring-indigo-500/25 dark:text-indigo-300'
      }`}
      title={`里程碑 ${milestone.title} · ${released ? '已发布' : `发布于 ${new Date(milestone.due_date).getMonth() + 1}月${new Date(milestone.due_date).getDate()}日`}`}
    >
      <Flag size={11} />
      {milestone.title.split('·')[0].trim()}
    </span>
  )
}

/** 成员下拉选项文案：显示名称（@用户名） */
export function memberOptionLabel(m: UserBrief): string {
  const name = displayName(m)
  return name === m.username ? m.username : `${name}（@${m.username}）`
}

export function Modal({
  children,
  onClose,
  width = 'max-w-lg',
}: {
  children: ReactNode
  onClose: () => void
  width?: string
}) {
  // portal 到 body：避免祖先的 transform/filter 改变 fixed 定位基准与层叠上下文，
  // 否则弹窗会被吸顶 header 遮挡（z-50 困在低层级的局部上下文里）
  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        className={`max-h-[88vh] w-full overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl animate-pop dark:border-slate-700 dark:bg-slate-900 ${width}`}
      >
        {children}
      </div>
    </div>,
    document.body
  )
}

export function Spinner() {
  return (
    <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
  )
}
