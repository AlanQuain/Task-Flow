import { useEffect, useState, type ReactNode } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  CalendarClock,
  ChevronRight,
  Clock,
  Crown,
  FolderKanban,
  Flag,
  Tags,
  Users,
} from 'lucide-react'
import { api } from '../api'
import { useTheme } from '../context/ThemeContext'
import { useToast } from '../context/ToastContext'
import ProjectDetailModal from '../components/ProjectDetailModal'
import { COLOR_THEMES, type AdminStats } from '../types'

function SummaryCard({
  icon,
  label,
  value,
  unit,
  tint,
}: {
  icon: ReactNode
  label: string
  value: string
  unit: string
  tint: string
}) {
  return (
    <div className="card flex items-center gap-4 p-5">
      <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${tint}`}>
        {icon}
      </div>
      <div className="min-w-0">
        <p className="text-2xl font-bold tabular-nums tracking-tight">
          {value}
          <span className="ml-1 text-sm font-medium text-slate-400">{unit}</span>
        </p>
        <p className="truncate text-xs text-slate-500 dark:text-slate-400">{label}</p>
      </div>
    </div>
  )
}

function Panel({
  title,
  desc,
  icon,
  children,
}: {
  title: string
  desc: string
  icon: ReactNode
  children: ReactNode
}) {
  return (
    <div className="card p-5">
      <div className="mb-4 flex items-center gap-2">
        {icon}
        <div>
          <h3 className="font-bold leading-tight">{title}</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">{desc}</p>
        </div>
      </div>
      {children}
    </div>
  )
}

export default function AdminBoardPage() {
  const { theme } = useTheme()
  const { toast } = useToast()
  const [stats, setStats] = useState<AdminStats | null>(null)
  const [detailId, setDetailId] = useState<number | null>(null)

  useEffect(() => {
    api
      .adminStats()
      .then(setStats)
      .catch((err) => toast('error', err instanceof Error ? err.message : '加载管理看板失败'))
  }, [toast])

  const isDark = theme === 'dark'
  const axisColor = isDark ? '#64748b' : '#94a3b8'
  const gridColor = isDark ? 'rgba(100,116,139,0.18)' : 'rgba(148,163,184,0.25)'
  const tooltipStyle = {
    backgroundColor: isDark ? '#0f172a' : '#ffffff',
    border: `1px solid ${isDark ? '#334155' : '#e2e8f0'}`,
    borderRadius: 12,
    fontSize: 12,
    color: isDark ? '#e2e8f0' : '#1e293b',
    boxShadow: '0 8px 24px -12px rgba(15,23,42,0.3)',
  }

  if (!stats) {
    return (
      <div className="space-y-5">
        <div className="grid grid-cols-2 gap-5 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-24 animate-pulse rounded-2xl bg-white/60 dark:bg-slate-900/50" />
          ))}
        </div>
        <div className="h-96 animate-pulse rounded-2xl bg-white/60 dark:bg-slate-900/50" />
      </div>
    )
  }

  const milestoneData = stats.milestones.map((m) => ({
    name: m.title.split('·')[0].trim(),
    天: m.total_days,
    平均: m.avg_days,
    closed: m.closed,
    total: m.total,
  }))

  const tagData = stats.tags.slice(0, 10).map((t) => ({
    name: t.tag,
    天: t.total_days,
    count: t.count,
  }))

  return (
    <div className="animate-fade-up space-y-5">
      <div className="flex items-center gap-2">
        <Crown size={22} className="text-amber-500" />
        <div>
          <h1 className="text-2xl font-bold tracking-tight">管理看板</h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            面向管理层的投入与交付分析 · 耗时按天统计（开始 → 完结/至今）
          </p>
        </div>
      </div>

      {/* 高层摘要 */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <SummaryCard
          icon={<Users size={22} className="text-violet-500" />}
          tint="bg-violet-500/10 ring-1 ring-violet-500/20"
          label="部门成员"
          value={String(stats.members)}
          unit="人"
        />
        <SummaryCard
          icon={<FolderKanban size={22} className="text-sky-500" />}
          tint="bg-sky-500/10 ring-1 ring-sky-500/20"
          label="进行中项目"
          value={String(stats.active_projects)}
          unit="个"
        />
        <SummaryCard
          icon={<CalendarClock size={22} className="text-emerald-500" />}
          tint="bg-emerald-500/10 ring-1 ring-emerald-500/20"
          label="平均交付周期"
          value={String(stats.avg_cycle_days)}
          unit="天"
        />
        <SummaryCard
          icon={<Clock size={22} className="text-amber-500" />}
          tint="bg-amber-500/10 ring-1 ring-amber-500/20"
          label="累计投入工时"
          value={String(stats.total_invested_days)}
          unit="人·天"
        />
      </div>

      {/* 项目耗时与投入明细表 */}
      <Panel
        title="项目投入分析"
        desc="每个项目的累计耗时、平均交付周期与参与人数 · 点击行查看成员工时与延期明细"
        icon={<FolderKanban size={18} className="text-violet-500" />}
      >
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left text-xs text-slate-400 dark:border-slate-700">
                <th className="px-2 py-2 font-semibold">项目</th>
                <th className="px-2 py-2 text-center font-semibold">议题</th>
                <th className="px-2 py-2 text-center font-semibold">在办 / 完结</th>
                <th className="px-2 py-2 text-center font-semibold">参与人数</th>
                <th className="px-2 py-2 text-center font-semibold">逾期</th>
                <th className="px-2 py-2 text-center font-semibold">累计耗时</th>
                <th className="px-2 py-2 text-center font-semibold">平均交付</th>
                <th className="px-2 py-2 font-semibold">完结率</th>
                <th className="px-2 py-2"></th>
              </tr>
            </thead>
            <tbody>
              {stats.projects.map((p) => {
                const theme = COLOR_THEMES[p.color] ?? COLOR_THEMES.slate
                const pct = p.total > 0 ? Math.round((p.closed / p.total) * 100) : 0
                return (
                  <tr
                    key={p.id}
                    className="group cursor-pointer border-b border-slate-100 transition last:border-0 hover:bg-violet-500/[0.04] dark:border-slate-800/60"
                    onClick={() => setDetailId(p.id)}
                  >
                    <td className="px-2 py-2.5">
                      <span className="inline-flex items-center gap-1.5 font-medium">
                        <span className={`h-2 w-2 rounded-full ${theme.dot}`} />
                        {p.name}
                        {p.status === 'archived' && (
                          <span className="text-[10px] text-slate-400">已归档</span>
                        )}
                      </span>
                    </td>
                    <td className="px-2 py-2.5 text-center tabular-nums">{p.total}</td>
                    <td className="px-2 py-2.5 text-center tabular-nums text-slate-500">
                      {p.open} / {p.closed}
                    </td>
                    <td className="px-2 py-2.5 text-center">
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Users size={12} className="text-slate-400" />
                        {p.participants}
                      </span>
                    </td>
                    <td
                      className={`px-2 py-2.5 text-center tabular-nums ${
                        p.overdue > 0 ? 'font-semibold text-rose-500' : 'text-slate-400'
                      }`}
                    >
                      {p.overdue}
                    </td>
                    <td className="px-2 py-2.5 text-center font-semibold tabular-nums">
                      {p.total_days} <span className="text-xs font-normal text-slate-400">天</span>
                    </td>
                    <td className="px-2 py-2.5 text-center tabular-nums text-slate-500">
                      {p.avg_days} 天
                    </td>
                    <td className="px-2 py-2.5">
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                          <div
                            className={`h-full rounded-full bg-gradient-to-r ${theme.bar}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <span className="text-xs tabular-nums text-slate-400">{pct}%</span>
                      </div>
                    </td>
                    <td className="px-2 py-2.5 text-right">
                      <ChevronRight
                        size={15}
                        className="text-slate-300 transition group-hover:text-violet-500 dark:text-slate-600"
                      />
                    </td>
                  </tr>
                )
              })}
              {stats.projects.length === 0 && (
                <tr>
                  <td colSpan={9} className="py-6 text-center text-slate-400">
                    暂无项目
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Panel>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* 里程碑耗时 */}
        <Panel
          title="里程碑耗时（按天）"
          desc="各里程碑累计耗时与平均交付周期"
          icon={<Flag size={18} className="text-indigo-500" />}
        >
          <div className="h-72">
            {milestoneData.length === 0 ? (
              <div className="flex h-full items-center justify-center text-sm text-slate-400">
                暂无里程碑数据
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={milestoneData} layout="vertical" margin={{ left: 8, right: 16 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} horizontal={false} />
                  <XAxis
                    type="number"
                    tick={{ fill: axisColor, fontSize: 12 }}
                    axisLine={{ stroke: gridColor }}
                    tickLine={false}
                    unit="天"
                  />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={70}
                    tick={{ fill: axisColor, fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    cursor={{ fill: 'rgba(148,163,184,0.08)' }}
                    formatter={(v: number, n: string) => [`${v} 天`, n === '天' ? '累计耗时' : '平均交付']}
                  />
                  <Bar dataKey="天" name="累计耗时" radius={[0, 6, 6, 0]} fill="#6366f1" />
                  <Bar dataKey="平均" name="平均交付" radius={[0, 6, 6, 0]} fill="#a5b4fc" />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </Panel>

        {/* 标签耗时 Top */}
        <Panel
          title="标签耗时 Top 10（按天）"
          desc="各标签下议题的累计投入排行"
          icon={<Tags size={18} className="text-emerald-500" />}
        >
          <div className="h-72">
            {tagData.length === 0 ? (
              <div className="flex h-full items-center justify-center text-sm text-slate-400">
                暂无标签数据
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={tagData} layout="vertical" margin={{ left: 8, right: 16 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} horizontal={false} />
                  <XAxis
                    type="number"
                    tick={{ fill: axisColor, fontSize: 12 }}
                    axisLine={{ stroke: gridColor }}
                    tickLine={false}
                    unit="天"
                  />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={110}
                    tick={{ fill: axisColor, fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    cursor={{ fill: 'rgba(148,163,184,0.08)' }}
                    formatter={(v: number) => [`${v} 天`, '累计耗时']}
                  />
                  <Bar dataKey="天" name="累计耗时" radius={[0, 6, 6, 0]}>
                    {tagData.map((_, i) => (
                      <Cell key={i} fill="#10b981" />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </Panel>
      </div>

      <p className="text-xs text-slate-400 dark:text-slate-500">
        说明：耗时 = 议题开始日期（缺省取创建时间）到完结时间（未完结按当前时间）之间的自然天数；
        参与人数统计创建人、负责人与所有流转/评论操作者去重后的人数。
      </p>

      {detailId !== null && (
        <ProjectDetailModal projectId={detailId} onClose={() => setDetailId(null)} />
      )}
    </div>
  )
}
