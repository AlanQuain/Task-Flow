import { useEffect, useState } from 'react'
import { ChevronRight, FolderKanban, Users, X } from 'lucide-react'
import { api } from '../api'
import { useToast } from '../context/ToastContext'
import { useRoles } from '../context/RolesContext'
import { COLOR_THEMES, type AdminProjectDetail } from '../types'
import { Modal, RoleChip, Spinner } from './ui'

export default function ProjectDetailModal({
  projectId,
  onClose,
}: {
  projectId: number
  onClose: () => void
}) {
  const { toast } = useToast()
  const { meta } = useRoles()
  const [d, setD] = useState<AdminProjectDetail | null>(null)

  useEffect(() => {
    api
      .adminProjectDetail(projectId)
      .then(setD)
      .catch((err) => {
        toast('error', err instanceof Error ? err.message : '加载项目详情失败')
        onClose()
      })
  }, [projectId, toast, onClose])

  if (!d) {
    return (
      <Modal onClose={onClose} width="max-w-3xl">
        <div className="flex h-48 items-center justify-center">
          <Spinner />
        </div>
      </Modal>
    )
  }

  const theme = COLOR_THEMES[d.color] ?? COLOR_THEMES.slate
  const pct = d.total > 0 ? Math.round((d.closed / d.total) * 100) : 0

  const overview: { label: string; value: string; tone?: string }[] = [
    { label: '议题总数', value: String(d.total) },
    { label: '在办 / 完结', value: `${d.open} / ${d.closed}` },
    { label: '完结率', value: `${pct}%` },
    { label: '参与人数', value: `${d.participants} 人` },
    { label: '累计工时', value: `${d.total_days} 天` },
    { label: '平均交付', value: `${d.avg_days} 天` },
    {
      label: '逾期议题',
      value: `${d.overdue} 个（${d.overdue_rate}%）`,
      tone: d.overdue > 0 ? 'text-rose-500' : '',
    },
    {
      label: '平均延期',
      value: `${d.avg_overdue_days} 天`,
      tone: d.avg_overdue_days > 0 ? 'text-rose-500' : '',
    },
  ]

  return (
    <Modal onClose={onClose} width="max-w-3xl">
      <div className="mb-1 flex items-center justify-between">
        <h3 className="flex items-center gap-2 text-lg font-bold">
          <span className={`h-3 w-3 rounded-full ${theme.dot}`} />
          {d.name}
          <span className="text-xs font-normal text-slate-400">项目详情</span>
          {d.status === 'archived' && (
            <span className="rounded-full bg-slate-500/10 px-1.5 py-0.5 text-[10px] font-bold text-slate-500">
              已归档
            </span>
          )}
        </h3>
        <button className="icon-btn h-8 w-8" onClick={onClose} title="关闭">
          <X size={16} />
        </button>
      </div>
      <p className="mb-4 text-sm text-slate-500 dark:text-slate-400">
        成员工时与延期分析 · 工时按议题开始到完结（未完结至今）累计
      </p>

      {/* 概览 */}
      <div className="mb-5 grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-700 dark:bg-slate-800/40 sm:grid-cols-4">
        {overview.map((o) => (
          <div key={o.label}>
            <p className="mb-0.5 text-[11px] font-semibold text-slate-400">{o.label}</p>
            <p className={`text-sm font-bold tabular-nums ${o.tone ?? ''}`}>{o.value}</p>
          </div>
        ))}
      </div>

      {/* 完结进度 */}
      <div className="mb-5 flex items-center gap-3">
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
          <div
            className={`h-full rounded-full bg-gradient-to-r ${theme.bar}`}
            style={{ width: `${pct}%` }}
          />
        </div>
        <span className="text-xs tabular-nums text-slate-400">
          {d.closed}/{d.total} 已完结
        </span>
      </div>

      {/* 成员明细 */}
      <div className="mb-2 flex items-center gap-1.5 text-sm font-bold">
        <Users size={15} className="text-violet-500" />
        成员工时明细
        <span className="text-xs font-normal text-slate-400">（按工时降序）</span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-left text-xs text-slate-400 dark:border-slate-700">
              <th className="px-2 py-2 font-semibold">成员</th>
              <th className="px-2 py-2 text-center font-semibold">负责</th>
              <th className="px-2 py-2 text-center font-semibold">参与</th>
              <th className="px-2 py-2 text-center font-semibold">完结</th>
              <th className="px-2 py-2 text-center font-semibold">逾期</th>
              <th className="px-2 py-2 text-right font-semibold">工时(天)</th>
              <th className="px-2 py-2 text-right font-semibold">工时(小时)</th>
            </tr>
          </thead>
          <tbody>
            {d.members.map((m) => {
              const maxHours = Math.max(...d.members.map((x) => x.work_hours), 1)
              return (
                <tr
                  key={m.id}
                  className="border-b border-slate-100 last:border-0 dark:border-slate-800/60"
                >
                  <td className="px-2 py-2.5">
                    <span className="inline-flex items-center gap-2">
                      <span className="font-medium">{m.name}</span>
                      <RoleChip role={m.role} size="sm" />
                    </span>
                  </td>
                  <td className="px-2 py-2.5 text-center tabular-nums">{m.assigned}</td>
                  <td className="px-2 py-2.5 text-center tabular-nums text-slate-500">
                    {m.participated}
                  </td>
                  <td className="px-2 py-2.5 text-center tabular-nums text-emerald-600 dark:text-emerald-400">
                    {m.closed}
                  </td>
                  <td
                    className={`px-2 py-2.5 text-center tabular-nums ${
                      m.overdue > 0 ? 'font-semibold text-rose-500' : 'text-slate-400'
                    }`}
                  >
                    {m.overdue}
                  </td>
                  <td className="px-2 py-2.5 text-right font-semibold tabular-nums">
                    {m.work_days}
                  </td>
                  <td className="px-2 py-2.5">
                    <div className="flex items-center justify-end gap-2">
                      <div className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-violet-500 to-indigo-500"
                          style={{ width: `${(m.work_hours / maxHours) * 100}%` }}
                        />
                      </div>
                      <span className="w-12 text-right tabular-nums text-slate-500">
                        {m.work_hours}
                      </span>
                    </div>
                  </td>
                </tr>
              )
            })}
            {d.members.length === 0 && (
              <tr>
                <td colSpan={7} className="py-6 text-center text-slate-400">
                  该项目暂无议题与成员
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </Modal>
  )
}
