import { useEffect, useState } from 'react'
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
} from 'lucide-react'
import type { Issue } from '../../types'
import { IssueCardInner } from './IssueCard'

const PAGE_SIZE = 10

interface Props {
  issues: Issue[]
  expanded: boolean
  onToggle: () => void
  onCardClick: (issue: Issue) => void
}

/** 看板末列「已完结」：与角色列同级展示，只读不可拖，随筛选联动，每页 10 条。 */
export default function ClosedColumn({ issues, expanded, onToggle, onCardClick }: Props) {
  const [page, setPage] = useState(1)
  const totalPages = Math.max(1, Math.ceil(issues.length / PAGE_SIZE))

  // 列表收缩（筛选/数据变化）时把页码收回有效范围
  useEffect(() => {
    if (page > totalPages) setPage(totalPages)
  }, [page, totalPages])

  // ---------- 折叠态：细条 ----------
  if (!expanded) {
    return (
      <button
        onClick={onToggle}
        title={`展开已完结议题（${issues.length} 个）`}
        className="relative flex w-12 shrink-0 flex-col items-center gap-3 self-stretch overflow-hidden rounded-2xl border border-slate-200/80 bg-white/50 py-3 transition min-h-[360px] hover:border-emerald-400/40 hover:bg-white dark:border-slate-800 dark:bg-slate-900/40 dark:hover:bg-slate-900/70"
      >
        <span className="h-1 w-6 shrink-0 rounded-full bg-gradient-to-r from-emerald-500 to-teal-400" />
        <CheckCircle2 size={13} className="shrink-0 text-emerald-500" />
        <span
          className="text-xs font-bold tracking-widest text-slate-500 dark:text-slate-400"
          style={{ writingMode: 'vertical-rl' }}
        >
          已完结
        </span>
        <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-emerald-500/10 px-1 text-[11px] font-bold tabular-nums text-emerald-600 ring-1 ring-emerald-500/25 dark:text-emerald-400">
          {issues.length}
        </span>
        <span className="mt-auto text-slate-300 dark:text-slate-600">
          <ChevronsRight size={14} />
        </span>
      </button>
    )
  }

  const start = (page - 1) * PAGE_SIZE
  const pageItems = issues.slice(start, start + PAGE_SIZE)

  // ---------- 展开态：完整列（只读，分页） ----------
  return (
    <section className="flex w-[320px] shrink-0 flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white/60 backdrop-blur dark:border-slate-800 dark:bg-slate-900/50">
      <div className="h-1 shrink-0 bg-gradient-to-r from-emerald-500 to-teal-400" />
      <header className="flex items-center gap-2 px-3.5 pb-3 pt-3">
        <CheckCircle2 size={14} className="text-emerald-500" />
        <h2 className="text-sm font-bold tracking-wide">已完结</h2>
        <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-xs font-semibold tabular-nums text-emerald-600 ring-1 ring-emerald-500/25 dark:text-emerald-400">
          {issues.length}
        </span>
        <span className="flex-1" />
        <button
          className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-emerald-500 dark:hover:bg-slate-800"
          title="折叠"
          onClick={onToggle}
        >
          <ChevronsLeft size={15} />
        </button>
      </header>

      <div className="flex-1 space-y-3 px-3 pb-3">
        {pageItems.map((issue) => (
          <div key={issue.id} onClick={() => onCardClick(issue)}>
            <IssueCardInner issue={issue} />
          </div>
        ))}
        {issues.length === 0 && (
          <div className="flex h-28 items-center justify-center rounded-xl border-2 border-dashed border-slate-200 text-xs text-slate-400 dark:border-slate-700/80 dark:text-slate-500">
            当前筛选下暂无完结议题
          </div>
        )}
      </div>

      {/* 分页器 */}
      <footer className="flex items-center gap-2 border-t border-slate-200/70 px-3 py-2 text-[11px] text-slate-400 dark:border-slate-800">
        <span>
          共 {issues.length} 条 · 第 {page}/{totalPages} 页
        </span>
        <span className="flex-1" />
        <button
          className="rounded-lg border border-slate-200 p-1 transition enabled:hover:border-emerald-400 enabled:hover:text-emerald-500 disabled:opacity-40 dark:border-slate-700"
          title="上一页"
          disabled={page <= 1}
          onClick={() => setPage((p) => Math.max(1, p - 1))}
        >
          <ChevronLeft size={13} />
        </button>
        <button
          className="rounded-lg border border-slate-200 p-1 transition enabled:hover:border-emerald-400 enabled:hover:text-emerald-500 disabled:opacity-40 dark:border-slate-700"
          title="下一页"
          disabled={page >= totalPages}
          onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
        >
          <ChevronRight size={13} />
        </button>
      </footer>
    </section>
  )
}
