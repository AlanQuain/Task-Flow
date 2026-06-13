import { useEffect, useState, type ReactNode } from 'react'
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  ListTodo,
  Loader,
  TrendingUp,
} from 'lucide-react'
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { api } from '../api'
import { useTheme } from '../context/ThemeContext'
import { useToast } from '../context/ToastContext'
import { PRIORITY_META, COLOR_THEMES, type Priority, type Stats } from '../types'

function StatCard({
  icon,
  label,
  value,
  sub,
  tint,
}: {
  icon: ReactNode
  label: string
  value: string
  sub: string
  tint: string
}) {
  return (
    <div className="card flex items-center gap-4 p-5">
      <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${tint}`}>
        {icon}
      </div>
      <div className="min-w-0">
        <p className="text-2xl font-bold tabular-nums tracking-tight">{value}</p>
        <p className="truncate text-xs text-slate-500 dark:text-slate-400">
          <span className="font-semibold text-slate-600 dark:text-slate-300">{label}</span>
          {sub && <span> · {sub}</span>}
        </p>
      </div>
    </div>
  )
}

function ChartCard({ title, desc, children }: { title: string; desc: string; children: ReactNode }) {
  return (
    <div className="card p-5">
      <div className="mb-4">
        <h3 className="font-bold">{title}</h3>
        <p className="text-xs text-slate-500 dark:text-slate-400">{desc}</p>
      </div>
      <div className="h-72">{children}</div>
    </div>
  )
}

export default function DashboardPage() {
  const { theme } = useTheme()
  const { toast } = useToast()
  const [stats, setStats] = useState<Stats | null>(null)

  useEffect(() => {
    api
      .stats()
      .then(setStats)
      .catch((err) => toast('error', err instanceof Error ? err.message : '加载统计失败'))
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
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {[0, 1].map((i) => (
            <div key={i} className="h-96 animate-pulse rounded-2xl bg-white/60 dark:bg-slate-900/50" />
          ))}
        </div>
      </div>
    )
  }

  const pieData = [
    { name: '已完结', value: stats.closed },
    { name: '进行中', value: stats.open },
  ]
  const pieColors = ['#10b981', isDark ? '#334155' : '#e2e8f0']

  const priorityData = stats.priority_distribution.map((p) => ({
    name: PRIORITY_META[p.priority as Priority]?.label ?? p.priority,
    count: p.count,
    color: PRIORITY_META[p.priority as Priority]?.color ?? '#94a3b8',
  }))

  const roleData = stats.role_distribution.map((r) => ({
    name: r.name,
    count: r.count,
    color: COLOR_THEMES[r.color]?.hex ?? '#94a3b8',
  }))

  const projectData = stats.project_distribution.map((p) => ({
    name: p.name,
    count: p.count,
    color: COLOR_THEMES[p.color]?.hex ?? '#94a3b8',
  }))

  return (
    <div className="animate-fade-up space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">数据面板</h1>
        <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
          部门议题的进展与负载洞察，全员共享实时计算
        </p>
      </div>

      {/* 统计卡片 */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard
          icon={<ListTodo size={22} className="text-violet-500" />}
          tint="bg-violet-500/10 ring-1 ring-violet-500/20"
          label="全部议题"
          value={String(stats.total)}
          sub={`进行中 ${stats.open} 个`}
        />
        <StatCard
          icon={<CheckCircle2 size={22} className="text-emerald-500" />}
          tint="bg-emerald-500/10 ring-1 ring-emerald-500/20"
          label="完结率"
          value={`${stats.completion_rate}%`}
          sub={`已完结 ${stats.closed} 个`}
        />
        <StatCard
          icon={<Loader size={22} className="text-amber-500" />}
          tint="bg-amber-500/10 ring-1 ring-amber-500/20"
          label="今日到期"
          value={String(stats.due_today)}
          sub="需要今天推进"
        />
        <StatCard
          icon={<AlertTriangle size={22} className="text-rose-500" />}
          tint="bg-rose-500/10 ring-1 ring-rose-500/20"
          label="已逾期"
          value={String(stats.overdue)}
          sub={stats.overdue > 0 ? '优先处理逾期议题' : '团队保持得很好'}
        />
      </div>

      {/* 图表 */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <ChartCard title="议题完结率" desc="已完结议题在全部议题中的占比">
          {stats.total === 0 ? (
            <div className="flex h-full items-center justify-center text-sm text-slate-400">
              暂无议题数据
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={pieData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={70}
                  outerRadius={100}
                  paddingAngle={3}
                  strokeWidth={0}
                >
                  {pieData.map((_, i) => (
                    <Cell key={i} fill={pieColors[i]} />
                  ))}
                </Pie>
                <text
                  x="50%"
                  y="47%"
                  textAnchor="middle"
                  dominantBaseline="middle"
                  className="fill-slate-800 text-3xl font-bold dark:fill-white"
                >
                  {stats.completion_rate}%
                </text>
                <text
                  x="50%"
                  y="58%"
                  textAnchor="middle"
                  dominantBaseline="middle"
                  className="fill-slate-400 text-xs"
                >
                  完结率
                </text>
                <Tooltip contentStyle={tooltipStyle} />
                <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, color: axisColor }} />
              </PieChart>
            </ResponsiveContainer>
          )}
        </ChartCard>

        <ChartCard title="各角色在办议题" desc="进行中议题在各角色队列的分布（负载概览）">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={roleData} barSize={40}>
              <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
              <XAxis
                dataKey="name"
                tick={{ fill: axisColor, fontSize: 12 }}
                axisLine={{ stroke: gridColor }}
                tickLine={false}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fill: axisColor, fontSize: 12 }}
                axisLine={false}
                tickLine={false}
                width={28}
              />
              <Tooltip contentStyle={tooltipStyle} cursor={{ fill: 'rgba(148,163,184,0.08)' }} />
              <Bar dataKey="count" name="议题数" radius={[8, 8, 0, 0]}>
                {roleData.map((d, i) => (
                  <Cell key={i} fill={d.color} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="各项目在办议题" desc="进行中议题在各项目的分布（项目负载）">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={projectData} barSize={48}>
              <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
              <XAxis
                dataKey="name"
                tick={{ fill: axisColor, fontSize: 12 }}
                axisLine={{ stroke: gridColor }}
                tickLine={false}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fill: axisColor, fontSize: 12 }}
                axisLine={false}
                tickLine={false}
                width={28}
              />
              <Tooltip contentStyle={tooltipStyle} cursor={{ fill: 'rgba(148,163,184,0.08)' }} />
              <Bar dataKey="count" name="议题数" radius={[8, 8, 0, 0]}>
                {projectData.map((d, i) => (
                  <Cell key={i} fill={d.color} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="优先级分布" desc="进行中议题的优先级构成">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={priorityData} barSize={44}>
              <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
              <XAxis
                dataKey="name"
                tick={{ fill: axisColor, fontSize: 12 }}
                axisLine={{ stroke: gridColor }}
                tickLine={false}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fill: axisColor, fontSize: 12 }}
                axisLine={false}
                tickLine={false}
                width={28}
              />
              <Tooltip contentStyle={tooltipStyle} cursor={{ fill: 'rgba(148,163,184,0.08)' }} />
              <Bar dataKey="count" name="议题数" radius={[8, 8, 0, 0]}>
                {priorityData.map((d, i) => (
                  <Cell key={i} fill={d.color} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="每日完结趋势" desc="近 14 天每天完结与新建的议题数量">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={stats.daily_trend}>
              <defs>
                <linearGradient id="gradCompleted" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#8b5cf6" stopOpacity={0.35} />
                  <stop offset="100%" stopColor="#8b5cf6" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
              <XAxis
                dataKey="date"
                tick={{ fill: axisColor, fontSize: 12 }}
                axisLine={{ stroke: gridColor }}
                tickLine={false}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fill: axisColor, fontSize: 12 }}
                axisLine={false}
                tickLine={false}
                width={28}
              />
              <Tooltip contentStyle={tooltipStyle} />
              <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />
              <Area
                type="monotone"
                dataKey="completed"
                name="完结议题"
                stroke="#8b5cf6"
                strokeWidth={2.5}
                fill="url(#gradCompleted)"
                dot={{ r: 3, fill: '#8b5cf6', strokeWidth: 0 }}
                activeDot={{ r: 5 }}
              />
              <Line
                type="monotone"
                dataKey="created"
                name="新建议题"
                stroke="#0ea5e9"
                strokeWidth={2}
                strokeDasharray="5 4"
                dot={false}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      <div className="flex items-center gap-2 text-xs text-slate-400 dark:text-slate-500">
        <TrendingUp size={13} />
        <span>提示：议题完结后，趋势图会即时更新</span>
        <CalendarClock size={13} className="ml-3" />
        <span>统计时间窗口：最近 14 天</span>
      </div>
    </div>
  )
}
