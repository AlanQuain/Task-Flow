import {
  Fragment,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Flag,
  FolderKanban,
  KanbanSquare,
  Layers,
  Lock,
  Minus,
  Plus,
  Tags,
  UserRound,
} from 'lucide-react'
import { api } from '../api'
import { useProjectScope } from '../context/ProjectScopeContext'
import { useRoles } from '../context/RolesContext'
import { useToast } from '../context/ToastContext'
import IssueDetail from '../components/IssueDetail'
import { Avatar, TagChip } from '../components/ui'
import { FancySelect } from '../components/Select'
import {
  COLOR_THEMES,
  PRIORITY_META,
  type Issue,
  type Milestone,
} from '../types'
import { displayName } from '../utils'

type Dim = 'all' | 'project' | 'milestone' | 'assignee' | 'role' | 'tag'
type StatusFilter = 'all' | 'open' | 'closed'
type Scale = 'hour' | 'day' | 'week' | 'month' | 'year'

const DIMS: { key: Dim; label: string; icon: ReactNode }[] = [
  { key: 'all', label: '整体', icon: <Layers size={14} /> },
  { key: 'project', label: '项目', icon: <FolderKanban size={14} /> },
  { key: 'milestone', label: '里程碑', icon: <Flag size={14} /> },
  { key: 'assignee', label: '负责人', icon: <UserRound size={14} /> },
  { key: 'role', label: '角色', icon: <KanbanSquare size={14} /> },
  { key: 'tag', label: '标签', icon: <Tags size={14} /> },
]

const SCALES: { key: Scale; label: string }[] = [
  { key: 'hour', label: '时' },
  { key: 'day', label: '日' },
  { key: 'week', label: '周' },
  { key: 'month', label: '月' },
  { key: 'year', label: '年' },
]

const DAY = 86400000
const HOUR = 3600000
const MIN_DUR = 10 * 60 * 1000 // 拖拽伸缩时议题最短时长 10 分钟，防止塌缩
const LABEL_W = 248
const ROW_H = 36
const HOUR_SNAP = 10 * 60 * 1000 // 小时刻度吸附粒度：10 分钟

// ppd = 像素/天；padBefore/After = 时间窗口前后留白（天）；snapMs = 拖拽吸附粒度
const SCALE_CFG: Record<Scale, { ppd: number; padBefore: number; padAfter: number; snapMs: number }> = {
  hour: { ppd: 24 * 80, padBefore: 1, padAfter: 4, snapMs: HOUR_SNAP }, // 每小时80px，吸附 10 分钟
  day: { ppd: 30, padBefore: 7, padAfter: 18, snapMs: DAY },
  week: { ppd: 12, padBefore: 21, padAfter: 49, snapMs: DAY },
  month: { ppd: 3.6, padBefore: 60, padAfter: 150, snapMs: DAY },
  year: { ppd: 1.1, padBefore: 180, padAfter: 540, snapMs: DAY },
}
// 缩放区间 10% ~ 300%
const ZOOM = [0.1, 0.25, 0.5, 0.75, 1, 1.5, 2, 2.5, 3]
const ZOOM_DEFAULT = 4 // 100%
// 小时刻度自适应：候选间隔（分钟），越放大显示越细，最细 10 分钟
const HOUR_INTERVALS = [10, 15, 30, 60, 120, 180, 360, 720]
function floorDay(v: string | Date): Date {
  const d = new Date(v)
  return new Date(d.getFullYear(), d.getMonth(), d.getDate())
}
function addDays(d: Date, n: number): Date {
  return new Date(d.getTime() + n * DAY)
}
function pad2(n: number): string {
  return String(n).padStart(2, '0')
}
function isoLocal(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}:00`
}
function fmtMD(d: Date): string {
  return `${d.getMonth() + 1}/${d.getDate()}`
}
function fmtMDHM(d: Date): string {
  return `${d.getMonth() + 1}/${d.getDate()} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`
}

/** 议题真实起止时间（保留时分），end 缺省回退 */
function spanTime(issue: Issue): { s: Date; e: Date } {
  const s = new Date(issue.start_date ?? issue.created_at)
  let e = new Date(issue.due_date ?? issue.completed_at ?? issue.start_date ?? issue.created_at)
  if (e.getTime() < s.getTime()) e = new Date(s)
  return { s, e }
}

interface GanttGroup {
  key: string
  label: string
  lead?: ReactNode
  issues: Issue[]
}

interface DragState {
  id: number
  mode: 'move' | 'resize-start' | 'resize-end'
  sOrig: number // ms
  eOrig: number
  sCur: number
  eCur: number
  pointerStartX: number
  moved: boolean
}

export default function GanttPage() {
  const { roles } = useRoles()
  const { projects, scopeId, scope } = useProjectScope()
  const { toast } = useToast()
  const [issues, setIssues] = useState<Issue[] | null>(null)
  const [milestones, setMilestones] = useState<Milestone[]>([])
  const [dim, setDim] = useState<Dim>('all')
  const [scale, setScale] = useState<Scale>('day')
  const [zoomIdx, setZoomIdx] = useState(ZOOM_DEFAULT)
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({})
  const [detailId, setDetailId] = useState<number | null>(null)
  const [drag, setDrag] = useState<DragState | null>(null)
  const dragRef = useRef<DragState | null>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const cfg = SCALE_CFG[scale]
  const ppd = cfg.ppd * ZOOM[zoomIdx]
  const isHour = scale === 'hour'

  const archivedIds = useMemo(
    () => new Set(projects.filter((p) => p.status === 'archived').map((p) => p.id)),
    [projects]
  )

  const load = useCallback(async () => {
    try {
      const [all, ms] = await Promise.all([api.listIssues({ status: 'all' }), api.milestones()])
      setIssues(all)
      setMilestones(ms)
    } catch (err) {
      toast('error', err instanceof Error ? err.message : '加载甘特数据失败')
    }
  }, [toast])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    const onChanged = () => load()
    window.addEventListener('taskflow:milestones-changed', onChanged)
    return () => window.removeEventListener('taskflow:milestones-changed', onChanged)
  }, [load])

  const visible = useMemo(() => {
    let list = issues ?? []
    if (statusFilter !== 'all') list = list.filter((i) => i.status === statusFilter)
    if (scopeId !== null) {
      // 选中具体项目（含归档）：只看该项目
      list = list.filter((i) => i.project?.id === scopeId)
    } else {
      // 全部项目：默认隐藏已归档项目的议题（顶栏选中该项目即可查看）
      list = list.filter((i) => !i.project || !archivedIds.has(i.project.id))
    }
    return list
  }, [issues, statusFilter, scopeId, archivedIds])


  // ---- 时间窗口（日对齐） ----
  const today = useMemo(() => floorDay(new Date()), [])
  const lo = useMemo(() => {
    let loT = addDays(today, -cfg.padBefore)
    for (const i of visible) {
      const sd = floorDay(i.start_date ?? i.created_at)
      if (sd < loT) loT = sd
    }
    return loT
  }, [visible, today, cfg.padBefore])
  const hi = useMemo(() => {
    let hiT = addDays(today, cfg.padAfter)
    for (const i of visible) {
      const ed = floorDay(i.due_date ?? i.completed_at ?? i.start_date ?? i.created_at)
      if (ed > hiT) hiT = ed
    }
    return addDays(hiT, 1) // 含最后一天
  }, [visible, today, cfg.padAfter])

  const totalDays = Math.max(1, Math.round((hi.getTime() - lo.getTime()) / DAY))
  const timelineW = Math.round(totalDays * ppd)
  const xOf = useCallback((t: number) => ((t - lo.getTime()) / DAY) * ppd, [lo, ppd])
  const nowX = xOf(Date.now())

  // 切换刻度/缩放后自动滚动到「今天」附近
  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    const target = Math.max(0, nowX - 220)
    el.scrollLeft = target
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scale, zoomIdx, totalDays])

  // ---- 刻度：主行 + 次行 + 网格虚线 ----
  const { primary, secondary, gridLines } = useMemo(() => {
    const prim: { label: string; x: number; w: number }[] = []
    const sec: { label: string; x: number; w: number; muted?: boolean; today?: boolean }[] = []
    const grid: { x: number; strong: boolean }[] = []
    const days: Date[] = []
    for (let i = 0; i < totalDays; i++) days.push(addDays(lo, i))

    const pushPrim = (label: string, sIdx: number, eIdx: number) =>
      prim.push({ label, x: sIdx * ppd, w: (eIdx - sIdx + 1) * ppd })

    if (isHour) {
      // 次行刻度自适应：根据 像素/分钟 选择 10/15/30/60... 分钟一格（越放大越细，最细 10 分钟）
      const pxPerMin = ppd / DAY * 60000
      const stepMin =
        HOUR_INTERVALS.find((m) => m * pxPerMin >= 40) ?? HOUR_INTERVALS[HOUR_INTERVALS.length - 1]
      const stepMs = stepMin * 60000
      const startT = lo.getTime()
      const endT = hi.getTime()
      for (let t = startT; t < endT; t += stepMs) {
        const d = new Date(t)
        const atMidnight = d.getHours() === 0 && d.getMinutes() === 0
        const gx = xOf(t)
        grid.push({ x: gx, strong: atMidnight })
        if (!atMidnight) {
          sec.push({ label: `${pad2(d.getHours())}:${pad2(d.getMinutes())}`, x: gx, w: stepMs / DAY * ppd })
        }
      }
      days.forEach((d, i) => {
        pushPrim(`${d.getMonth() + 1}月${d.getDate()}日`, i, i)
      })
    } else if (scale === 'day') {
      days.forEach((d, i) => {
        const we = d.getDay() === 0 || d.getDay() === 6
        const isToday = floorDay(d).getTime() === today.getTime()
        sec.push({ label: String(d.getDate()), x: i * ppd, w: ppd, muted: we, today: isToday })
        grid.push({ x: i * ppd, strong: d.getDate() === 1 })
      })
      let s = 0
      for (let i = 1; i <= days.length; i++) {
        if (i === days.length || days[i].getMonth() !== days[s].getMonth()) {
          pushPrim(`${days[s].getFullYear()}年${days[s].getMonth() + 1}月`, s, i - 1)
          s = i
        }
      }
    } else if (scale === 'week') {
      let s = 0
      for (let i = 1; i <= days.length; i++) {
        if (i === days.length || days[i].getDay() === 1) {
          sec.push({ label: fmtMD(days[s]), x: s * ppd, w: (i - s) * ppd })
          grid.push({ x: s * ppd, strong: false })
          s = i
        }
      }
      let ms = 0
      for (let i = 1; i <= days.length; i++) {
        if (i === days.length || days[i].getMonth() !== days[ms].getMonth()) {
          pushPrim(`${days[ms].getFullYear()}年${days[ms].getMonth() + 1}月`, ms, i - 1)
          ms = i
        }
      }
    } else if (scale === 'month') {
      let s = 0
      for (let i = 1; i <= days.length; i++) {
        if (i === days.length || days[i].getMonth() !== days[s].getMonth()) {
          sec.push({ label: `${days[s].getMonth() + 1}月`, x: s * ppd, w: (i - s) * ppd })
          grid.push({ x: s * ppd, strong: days[s].getMonth() === 0 })
          s = i
        }
      }
      let ys = 0
      for (let i = 1; i <= days.length; i++) {
        if (i === days.length || days[i].getFullYear() !== days[ys].getFullYear()) {
          pushPrim(`${days[ys].getFullYear()}年`, ys, i - 1)
          ys = i
        }
      }
    } else {
      const q = (d: Date) => Math.floor(d.getMonth() / 3)
      let s = 0
      for (let i = 1; i <= days.length; i++) {
        if (i === days.length || q(days[i]) !== q(days[s]) || days[i].getFullYear() !== days[s].getFullYear()) {
          sec.push({ label: `Q${q(days[s]) + 1}`, x: s * ppd, w: (i - s) * ppd })
          grid.push({ x: s * ppd, strong: q(days[s]) === 0 })
          s = i
        }
      }
      let ys = 0
      for (let i = 1; i <= days.length; i++) {
        if (i === days.length || days[i].getFullYear() !== days[ys].getFullYear()) {
          pushPrim(`${days[ys].getFullYear()}年`, ys, i - 1)
          ys = i
        }
      }
    }
    return { primary: prim, secondary: sec, gridLines: grid }
  }, [lo, totalDays, scale, ppd, today, isHour, xOf])

  // ---- 分组 ----
  const groups: GanttGroup[] = useMemo(() => {
    const list = visible
    const dot = (color: string) => (
      <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${(COLOR_THEMES[color] ?? COLOR_THEMES.slate).dot}`} />
    )
    if (dim === 'all') {
      return [{ key: 'all', label: '全部议题', lead: <Layers size={13} className="text-violet-500" />, issues: list }]
    }
    if (dim === 'project') {
      const out: GanttGroup[] = projects.map((p) => ({
        key: `p${p.id}`,
        label: p.name,
        lead: dot(p.color),
        issues: list.filter((i) => i.project?.id === p.id),
      }))
      out.push({ key: 'p-none', label: '未分配项目', lead: dot('slate'), issues: list.filter((i) => !i.project) })
      return out.filter((g) => g.issues.length > 0)
    }
    if (dim === 'milestone') {
      const out: GanttGroup[] = milestones.map((m) => ({
        key: `m${m.id}`,
        label: m.title,
        lead: <Flag size={13} className={m.status === 'closed' ? 'text-slate-400' : 'text-indigo-500'} />,
        issues: list.filter((i) => i.milestone?.id === m.id),
      }))
      out.push({
        key: 'm-none',
        label: '无里程碑',
        lead: <Flag size={13} className="text-slate-300 dark:text-slate-600" />,
        issues: list.filter((i) => !i.milestone),
      })
      return out.filter((g) => g.issues.length > 0)
    }
    if (dim === 'assignee') {
      const byUser = new Map<number, { user: Issue['creator']; issues: Issue[] }>()
      const none: Issue[] = []
      for (const i of list) {
        if (i.assignee) {
          const slot = byUser.get(i.assignee.id) ?? { user: i.assignee, issues: [] }
          slot.issues.push(i)
          byUser.set(i.assignee.id, slot)
        } else none.push(i)
      }
      const out: GanttGroup[] = [...byUser.values()]
        .sort((a, b) => displayName(a.user).localeCompare(displayName(b.user), 'zh'))
        .map((s) => ({
          key: `u${s.user.id}`,
          label: displayName(s.user),
          lead: <Avatar user={s.user} size="sm" />,
          issues: s.issues,
        }))
      if (none.length) out.push({ key: 'u-none', label: '未指派', lead: dot('slate'), issues: none })
      return out
    }
    if (dim === 'role') {
      return roles
        .map((r) => ({
          key: `r${r.key}`,
          label: r.name,
          lead: dot(r.color),
          issues: list.filter((i) => i.current_role === r.key),
        }))
        .filter((g) => g.issues.length > 0)
    }
    const tags: string[] = []
    for (const i of list) for (const t of i.tags) if (!tags.includes(t)) tags.push(t)
    tags.sort((a, b) => {
      const sa = a.includes('::') ? 0 : 1
      const sb = b.includes('::') ? 0 : 1
      return sa - sb || a.localeCompare(b, 'zh')
    })
    const out: GanttGroup[] = tags.map((t) => ({
      key: `t${t}`,
      label: t,
      lead: <TagChip tag={t} />,
      issues: list.filter((i) => i.tags.includes(t)),
    }))
    const untagged = list.filter((i) => i.tags.length === 0)
    if (untagged.length) out.push({ key: 't-none', label: '无标签', lead: dot('slate'), issues: untagged })
    return out
  }, [visible, dim, projects, milestones, roles])

  // ---- 拖拽 ----
  const startDrag = (e: React.PointerEvent, issue: Issue, mode: DragState['mode']) => {
    if (issue.status === 'closed') return
    e.stopPropagation()
    e.preventDefault()
    const { s, e: en } = spanTime(issue)
    const st: DragState = {
      id: issue.id,
      mode,
      sOrig: s.getTime(),
      eOrig: en.getTime(),
      sCur: s.getTime(),
      eCur: en.getTime(),
      pointerStartX: e.clientX,
      moved: false,
    }
    dragRef.current = st
    setDrag(st)
  }

  useEffect(() => {
    if (!drag) return
    const onMove = (e: PointerEvent) => {
      const st = dragRef.current
      if (!st) return
      const rawMs = ((e.clientX - st.pointerStartX) / ppd) * DAY
      const deltaMs = Math.round(rawMs / cfg.snapMs) * cfg.snapMs
      let sCur = st.sOrig
      let eCur = st.eOrig
      if (st.mode === 'move') {
        sCur = st.sOrig + deltaMs
        eCur = st.eOrig + deltaMs
      } else if (st.mode === 'resize-start') {
        sCur = Math.min(st.sOrig + deltaMs, st.eOrig - MIN_DUR)
        eCur = st.eOrig
      } else {
        eCur = Math.max(st.eOrig + deltaMs, st.sOrig + MIN_DUR)
        sCur = st.sOrig
      }
      const moved = sCur !== st.sOrig || eCur !== st.eOrig
      const next = { ...st, sCur, eCur, moved }
      dragRef.current = next
      setDrag(next)
    }
    const onUp = async () => {
      const st = dragRef.current
      dragRef.current = null
      setDrag(null)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      if (!st || !st.moved) return
      const issue = (issues ?? []).find((i) => i.id === st.id)
      if (!issue) return
      const newStart = new Date(st.sCur)
      const newDue = new Date(st.eCur)
      setIssues((prev) =>
        (prev ?? []).map((i) =>
          i.id === st.id ? { ...i, start_date: isoLocal(newStart), due_date: isoLocal(newDue) } : i
        )
      )
      const fmt = isHour ? fmtMDHM : fmtMD
      try {
        await api.updateIssue(st.id, { start_date: isoLocal(newStart), due_date: isoLocal(newDue) })
        toast('success', `「${issue.title}」时间已调整为 ${fmt(newStart)} → ${fmt(newDue)}`)
        load()
      } catch (err) {
        toast('error', err instanceof Error ? err.message : '调整时间失败')
        load()
      }
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    return () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
    }
  }, [drag, ppd, cfg.snapMs, issues, load, toast, isHour])

  function Bar({ issue }: { issue: Issue }) {
    const { s, e } = spanTime(issue)
    if (e.getTime() < lo.getTime() || s.getTime() > hi.getTime()) return null
    const closed = issue.status === 'closed'
    const overdue = !closed && issue.due_date !== null && new Date(issue.due_date).getTime() < Date.now()
    const isDragging = drag?.id === issue.id
    const cls = closed
      ? 'from-emerald-500/85 to-teal-400/85'
      : overdue
        ? 'from-rose-500 to-pink-500'
        : 'from-violet-500 to-indigo-500'
    const who = issue.assignee ? displayName(issue.assignee) : '待认领'
    const left = isDragging && drag ? xOf(drag.sCur) : xOf(s.getTime())
    const right = isDragging && drag ? xOf(drag.eCur) : xOf(e.getTime())
    const width = Math.max(right - left, 14)
    const fmt = isHour ? fmtMDHM : fmtMD

    return (
      <>
        {isDragging && drag && (
          <div
            className="absolute top-1.5 h-6 rounded-md border-2 border-dashed border-slate-400/70 bg-slate-400/5"
            style={{ left: xOf(drag.sOrig), width: Math.max(xOf(drag.eOrig) - xOf(drag.sOrig), 14) }}
            title="原计划"
          />
        )}
        <div
          className={`group/bar absolute top-1.5 flex h-6 items-center rounded-md bg-gradient-to-r shadow-sm transition-[filter] ${cls} ${
            closed
              ? 'cursor-not-allowed opacity-90'
              : isDragging
                ? 'cursor-grabbing ring-2 ring-violet-400/60'
                : 'cursor-grab hover:brightness-110'
          }`}
          style={{ left, width }}
          title={`#${issue.id} ${issue.title}\n${fmt(s)} → ${fmt(e)} · ${who}${closed ? ' · 已完结(锁定)' : overdue ? ' · 已逾期' : ''}`}
          onPointerDown={(ev) => startDrag(ev, issue, 'move')}
          onClick={() => {
            if (!dragRef.current && (!drag || !drag.moved)) setDetailId(issue.id)
          }}
        >
          {!closed && (
            <span
              className="absolute left-0 top-0 h-full w-1.5 cursor-ew-resize rounded-l-md hover:bg-white/30"
              onPointerDown={(ev) => startDrag(ev, issue, 'resize-start')}
            />
          )}
          {width > 70 && (
            <span className="pointer-events-none truncate px-2 text-[10px] font-semibold text-white">
              {closed && <Lock size={9} className="mr-0.5 inline -translate-y-px" />}
              {issue.title}
            </span>
          )}
          {!closed && (
            <span
              className="absolute right-0 top-0 h-full w-1.5 cursor-ew-resize rounded-r-md hover:bg-white/30"
              onPointerDown={(ev) => startDrag(ev, issue, 'resize-end')}
            />
          )}
        </div>
      </>
    )
  }

  if (issues === null) {
    return (
      <div className="space-y-4">
        <div className="h-10 w-96 animate-pulse rounded-xl bg-white/60 dark:bg-slate-900/50" />
        <div className="h-[28rem] animate-pulse rounded-2xl bg-white/60 dark:bg-slate-900/50" />
      </div>
    )
  }

  const totalRows = groups.reduce(
    (acc, g) => acc + 1 + ((collapsed[`${dim}:${g.key}`] ?? false) ? 0 : g.issues.length),
    0
  )
  const bodyH = totalRows * ROW_H

  return (
    <div className="animate-fade-up">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="mr-auto">
          <h1 className="text-2xl font-bold tracking-tight">
            甘特图
            {scope && (
              <span className="ml-2 align-middle text-base font-semibold text-violet-500">
                · {scope.name}
              </span>
            )}
          </h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            {visible.length} 个议题 · 拖动条形调整起止时间，拖左右边缘伸缩
            {isHour ? '（小时刻度可精确到 10 分钟）' : ''} · 已完结锁定
            {scopeId === null ? ' · 已归档项目默认隐藏' : ''}
          </p>
        </div>

        <FancySelect
          value={statusFilter}
          onChange={(v) => setStatusFilter(v as StatusFilter)}
          minWidth={120}
          options={[
            { value: 'all', label: '全部状态' },
            { value: 'open', label: '进行中', dotClass: 'bg-violet-500' },
            { value: 'closed', label: '已完结', dotClass: 'bg-emerald-500' },
          ]}
        />
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="flex gap-1 rounded-2xl border border-slate-200/80 bg-white/60 p-1 backdrop-blur dark:border-slate-800 dark:bg-slate-900/50">
          {DIMS.map((d) => (
            <button
              key={d.key}
              onClick={() => setDim(d.key)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-[13px] font-medium transition ${
                dim === d.key
                  ? 'bg-gradient-to-r from-violet-600/15 to-indigo-600/15 text-violet-600 ring-1 ring-violet-500/25 dark:text-violet-300'
                  : 'text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800/70'
              }`}
              title={`按${d.label}分组`}
            >
              {d.icon}
              {d.label}
            </button>
          ))}
        </div>

        <div className="flex gap-1 rounded-2xl border border-slate-200/80 bg-white/60 p-1 backdrop-blur dark:border-slate-800 dark:bg-slate-900/50">
          {SCALES.map((s) => (
            <button
              key={s.key}
              onClick={() => setScale(s.key)}
              className={`rounded-xl px-3 py-1.5 text-[13px] font-medium transition ${
                scale === s.key
                  ? 'bg-gradient-to-r from-violet-600/15 to-indigo-600/15 text-violet-600 ring-1 ring-violet-500/25 dark:text-violet-300'
                  : 'text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800/70'
              }`}
              title={`按${s.label}展示`}
            >
              {s.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1 rounded-2xl border border-slate-200/80 bg-white/60 p-1 backdrop-blur dark:border-slate-800 dark:bg-slate-900/50">
          <button
            className="icon-btn h-7 w-7 border-0 bg-transparent disabled:opacity-40"
            onClick={() => setZoomIdx((z) => Math.max(0, z - 1))}
            disabled={zoomIdx === 0}
            title="缩小"
          >
            <Minus size={15} />
          </button>
          <span className="w-9 text-center text-[11px] font-semibold tabular-nums text-slate-400">
            {Math.round(ZOOM[zoomIdx] * 100)}%
          </span>
          <button
            className="icon-btn h-7 w-7 border-0 bg-transparent disabled:opacity-40"
            onClick={() => setZoomIdx((z) => Math.min(ZOOM.length - 1, z + 1))}
            disabled={zoomIdx === ZOOM.length - 1}
            title="放大"
          >
            <Plus size={15} />
          </button>
        </div>

        <span className="flex-1" />
        <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-5 rounded bg-gradient-to-r from-violet-500 to-indigo-500" />
            进行中
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-5 rounded bg-gradient-to-r from-rose-500 to-pink-500" />
            已逾期
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-5 rounded bg-gradient-to-r from-emerald-500/85 to-teal-400/85" />
            已完结
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded border-2 border-dashed border-slate-400" />
            原计划
          </span>
        </div>
      </div>

      <div ref={scrollRef} className="max-h-[calc(100vh-16rem)] overflow-auto rounded-2xl border border-slate-200/80 bg-white/70 backdrop-blur dark:border-slate-800 dark:bg-slate-900/50">
        <div style={{ width: LABEL_W + timelineW, minWidth: '100%' }}>
          {/* 表头 */}
          <div className="sticky top-0 z-30 border-b border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
            <div className="flex">
              <div
                className="sticky left-0 z-40 flex shrink-0 items-end border-r border-slate-200 bg-white px-3 pb-2 text-xs font-bold text-slate-400 dark:border-slate-700 dark:bg-slate-900"
                style={{ width: LABEL_W }}
              >
                议题 / 时间轴
              </div>
              <div className="relative" style={{ width: timelineW }}>
                <div className="relative h-6">
                  {primary.map((p, i) => (
                    <div
                      key={i}
                      className="absolute top-0 truncate border-l border-slate-200/70 px-2 text-[10px] font-bold leading-6 text-slate-400 dark:border-slate-700/70"
                      style={{ left: p.x, width: p.w }}
                    >
                      {p.label}
                    </div>
                  ))}
                </div>
                <div className="relative h-6">
                  {secondary.map((s, i) => (
                    <div
                      key={i}
                      className={`absolute top-0 overflow-hidden text-center text-[10px] leading-6 ${
                        s.today
                          ? 'rounded-t-md bg-rose-500 font-bold text-white'
                          : s.muted
                            ? 'text-slate-300 dark:text-slate-600'
                            : 'text-slate-400'
                      }`}
                      style={{ left: s.x, width: s.w }}
                    >
                      {s.label}
                    </div>
                  ))}
                </div>
                <div className="relative h-6">
                  {milestones.map((m) => {
                    const mx = xOf(new Date(m.due_date).getTime())
                    if (mx < 0 || mx > timelineW) return null
                    return (
                      <span
                        key={m.id}
                        className="absolute top-0.5 -translate-x-1/2 cursor-help"
                        style={{ left: mx }}
                        title={`${m.title} · ${m.status === 'closed' ? '已发布' : '计划发布'} ${fmtMD(new Date(m.due_date))}`}
                      >
                        <Flag
                          size={13}
                          className={m.status === 'closed' ? 'text-slate-400' : 'text-indigo-500'}
                          fill={m.status === 'closed' ? 'none' : 'currentColor'}
                        />
                      </span>
                    )
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* 主体 */}
          <div className="relative" style={{ minHeight: bodyH }}>
            <div className="pointer-events-none absolute top-0 z-0" style={{ left: LABEL_W, width: timelineW, height: bodyH }}>
              {gridLines.map((g, i) => (
                <div
                  key={i}
                  className={`absolute top-0 border-l border-dashed ${
                    g.strong
                      ? 'border-slate-300/80 dark:border-slate-600/60'
                      : 'border-slate-200/70 dark:border-slate-700/50'
                  }`}
                  style={{ left: g.x, height: bodyH }}
                />
              ))}
              {nowX >= 0 && nowX <= timelineW && (
                <div className="absolute top-0 w-px bg-rose-500/60" style={{ left: nowX, height: bodyH }} />
              )}
              {drag && (
                <>
                  {[
                    { t: drag.sCur, label: (isHour ? fmtMDHM : fmtMD)(new Date(drag.sCur)) },
                    { t: drag.eCur, label: (isHour ? fmtMDHM : fmtMD)(new Date(drag.eCur)) },
                  ].map((g, i) => (
                    <Fragment key={i}>
                      <div className="absolute top-0 w-px border-l border-dashed border-violet-500" style={{ left: xOf(g.t), height: bodyH }} />
                      <span
                        className="absolute top-0 -translate-x-1/2 whitespace-nowrap rounded bg-violet-600 px-1.5 py-0.5 text-[10px] font-bold text-white shadow"
                        style={{ left: xOf(g.t) }}
                      >
                        {g.label}
                      </span>
                    </Fragment>
                  ))}
                </>
              )}
            </div>

            <div className="relative z-10">
              {groups.map((g) => {
                const ck = `${dim}:${g.key}`
                const isCollapsed = collapsed[ck] ?? false
                const done = g.issues.filter((i) => i.status === 'closed').length
                const pct = g.issues.length ? Math.round((done / g.issues.length) * 100) : 0
                return (
                  <Fragment key={g.key}>
                    <div className="flex border-b border-slate-200/70 bg-slate-50/80 dark:border-slate-800 dark:bg-slate-800/40" style={{ height: ROW_H }}>
                      <button
                        className="sticky left-0 z-20 flex shrink-0 items-center gap-2 border-r border-slate-200 bg-slate-50 px-2.5 text-left dark:border-slate-700 dark:bg-[#10182b]"
                        style={{ width: LABEL_W }}
                        onClick={() => setCollapsed((c) => ({ ...c, [ck]: !isCollapsed }))}
                      >
                        {isCollapsed ? <ChevronRight size={14} className="shrink-0 text-slate-400" /> : <ChevronDown size={14} className="shrink-0 text-slate-400" />}
                        {g.lead}
                        <span className="truncate text-[13px] font-bold">{g.label}</span>
                        <span className="rounded-full bg-slate-500/10 px-1.5 text-[10px] font-bold tabular-nums text-slate-500 dark:text-slate-400">
                          {g.issues.length}
                        </span>
                        <span className="ml-auto inline-flex shrink-0 items-center gap-1 text-[10px] text-slate-400">
                          <CheckCircle2 size={10} className="text-emerald-500" />
                          {pct}%
                        </span>
                      </button>
                      <div style={{ width: timelineW }} />
                    </div>
                    {!isCollapsed &&
                      g.issues.map((issue) => (
                        <div
                          key={`${g.key}-${issue.id}`}
                          className="group flex border-b border-slate-100 last:border-b-0 hover:bg-violet-500/[0.03] dark:border-slate-800/60"
                          style={{ height: ROW_H }}
                        >
                          <button
                            className="sticky left-0 z-20 flex shrink-0 items-center gap-2 border-r border-slate-200 bg-white px-2.5 text-left transition group-hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:group-hover:bg-[#101a2e]"
                            style={{ width: LABEL_W }}
                            onClick={() => setDetailId(issue.id)}
                            title={issue.title}
                          >
                            <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${PRIORITY_META[issue.priority].dot}`} />
                            <span
                              className={`truncate text-xs ${
                                issue.status === 'closed' ? 'text-slate-400 line-through' : 'text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              {issue.title}
                            </span>
                            <span className="ml-auto shrink-0">
                              {issue.assignee && <Avatar user={issue.assignee} size="sm" />}
                            </span>
                          </button>
                          <div className="relative" style={{ width: timelineW, height: ROW_H }}>
                            <Bar issue={issue} />
                          </div>
                        </div>
                      ))}
                  </Fragment>
                )
              })}

              {groups.length === 0 && (
                <div className="flex h-40 items-center justify-center text-sm text-slate-400">
                  当前筛选下没有议题
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {detailId !== null && (
        <IssueDetail
          issueId={detailId}
          onClose={() => setDetailId(null)}
          onChanged={load}
          onEdit={() => {
            setDetailId(null)
            toast('info', '请到团队看板中编辑议题')
          }}
        />
      )}
    </div>
  )
}
