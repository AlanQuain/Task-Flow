import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { FilterX, Flag, Hand, Plus, Search, SlidersHorizontal, UserRound } from 'lucide-react'
import { api } from '../api'
import { useAuth } from '../context/AuthContext'
import { useProjectScope } from '../context/ProjectScopeContext'
import { useRoles } from '../context/RolesContext'
import { useToast } from '../context/ToastContext'
import TeamBoard, { type RoleMap } from '../components/board/TeamBoard'
import IssueModal from '../components/IssueModal'
import IssueDetail from '../components/IssueDetail'
import TransferDialog from '../components/TransferDialog'
import { FancySelect } from '../components/Select'
import {
  PRIORITY_META,
  type Issue,
  type Milestone,
  type Priority,
  type Role,
} from '../types'
import { canCreateIssueForRole, canTransferIssue } from '../utils/issuePermissions'

interface Filters {
  search: string
  priority: '' | Priority
  tag: string
  milestone: string // '' 全部 | 'none' 无里程碑 | id
  mine: boolean
}

const EMPTY_FILTERS: Filters = {
  search: '',
  priority: '',
  tag: '',
  milestone: '',
  mine: false,
}

export default function TeamBoardPage() {
  const { user } = useAuth()
  const { roles, meta } = useRoles()
  const { scopeId, scope } = useProjectScope()
  const { toast } = useToast()
  const myRole = user!.role
  // v2：默认全部展开（旧版本默认折叠的本地存储不再沿用）
  const expandKey = `taskflow-expanded-v2-${user!.id}`

  const [issues, setIssues] = useState<Issue[] | null>(null)
  const [closedIssues, setClosedIssues] = useState<Issue[]>([])
  const [milestones, setMilestones] = useState<Milestone[]>([])
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS)
  const [expanded, setExpanded] = useState<Record<string, boolean>>(() => {
    try {
      const saved = localStorage.getItem(expandKey)
      if (saved) return JSON.parse(saved)
    } catch {
      // ignore
    }
    return {}
  })
  const [freshIds, setFreshIds] = useState<Set<number>>(new Set())
  const [modal, setModal] = useState<{ issue: Issue | null; defaultRole: Role } | null>(null)
  const [detailId, setDetailId] = useState<number | null>(null)
  const [pendingTransfer, setPendingTransfer] = useState<{ issue: Issue; toRole: Role } | null>(null)

  const prevMyIds = useRef<Set<number> | null>(null)
  const moveSeq = useRef(0)
  const freshTimer = useRef<number | undefined>(undefined)
  const [searchParams, setSearchParams] = useSearchParams()

  const roleKeys = useMemo(() => roles.map((r) => r.key), [roles])

  const applyOpenIssues = useCallback((open: Issue[]) => {
    const myIds = new Set(open.filter((i) => i.current_role === myRole).map((i) => i.id))
    if (prevMyIds.current !== null) {
      const fresh = new Set<number>()
      for (const id of myIds) if (!prevMyIds.current.has(id)) fresh.add(id)
      if (fresh.size > 0) {
        setFreshIds(fresh)
        window.clearTimeout(freshTimer.current)
        freshTimer.current = window.setTimeout(() => setFreshIds(new Set()), 6000)
      }
    }
    prevMyIds.current = myIds
    setIssues(open)
  }, [myRole])

  // 从通知点进来：?issue=ID 直接打开详情
  useEffect(() => {
    const raw = searchParams.get('issue')
    if (raw) {
      const id = Number(raw)
      if (!Number.isNaN(id)) setDetailId(id)
      setSearchParams({}, { replace: true })
    }
  }, [searchParams, setSearchParams])

  useEffect(() => {
    try {
      localStorage.setItem(expandKey, JSON.stringify(expanded))
    } catch {
      // ignore
    }
  }, [expanded, expandKey])

  const load = useCallback(async () => {
    try {
      const [open, closed, ms] = await Promise.all([
        api.listIssues({ status: 'open' }),
        api.listIssues({ status: 'closed' }),
        api.milestones(),
      ])
      // 识别新流转到我的队列的议题 → 高亮提示
      applyOpenIssues(open)
      setClosedIssues(closed)
      setMilestones(ms)
    } catch (err) {
      toast('error', err instanceof Error ? err.message : '加载议题失败')
    }
  }, [applyOpenIssues, toast])

  const refreshOpenIssues = useCallback(async () => {
    try {
      const open = await api.listIssues({ status: 'open' })
      applyOpenIssues(open)
    } catch (err) {
      toast('error', err instanceof Error ? err.message : '加载议题失败')
    }
  }, [applyOpenIssues, toast])

  useEffect(() => {
    load()
  }, [load])

  // 收到新通知（指派/提及等）→ 自动展开我的队列并刷新看板
  useEffect(() => {
    const onIncoming = () => {
      setExpanded((e) => ({ ...e, [myRole]: true }))
      load()
    }
    const onMilestonesChanged = () => load()
    window.addEventListener('taskflow:incoming', onIncoming)
    window.addEventListener('taskflow:milestones-changed', onMilestonesChanged)
    return () => {
      window.removeEventListener('taskflow:incoming', onIncoming)
      window.removeEventListener('taskflow:milestones-changed', onMilestonesChanged)
    }
  }, [myRole, load])

  // 待认领不再全组推送提醒（降噪），改用更密的轮询保证看板新鲜度
  useEffect(() => {
    const timer = setInterval(refreshOpenIssues, 15000)
    return () => clearInterval(timer)
  }, [refreshOpenIssues])

  const allTags = useMemo(() => {
    const set: string[] = []
    for (const i of issues ?? []) for (const t of i.tags) if (!set.includes(t)) set.push(t)
    return set.sort()
  }, [issues])

  const filtersActive =
    filters.search.trim() !== '' ||
    filters.priority !== '' ||
    filters.tag !== '' ||
    filters.milestone !== '' ||
    filters.mine

  const matchFilters = useCallback(
    (list: Issue[]) => {
      let out = list
      // 全局项目范围（顶栏选择器）
      if (scopeId !== null) out = out.filter((i) => i.project?.id === scopeId)
      const kw = filters.search.trim().toLowerCase()
      if (kw) {
        out = out.filter(
          (i) =>
            i.title.toLowerCase().includes(kw) ||
            i.description.toLowerCase().includes(kw) ||
            i.tags.some((t) => t.toLowerCase().includes(kw))
        )
      }
      if (filters.priority) out = out.filter((i) => i.priority === filters.priority)
      if (filters.tag) out = out.filter((i) => i.tags.includes(filters.tag))
      if (filters.milestone === 'none') out = out.filter((i) => !i.milestone)
      else if (filters.milestone)
        out = out.filter((i) => i.milestone?.id === Number(filters.milestone))
      if (filters.mine) out = out.filter((i) => i.assignee?.id === user!.id)
      return out
    },
    [filters, user, scopeId]
  )

  const filtered = useMemo(() => matchFilters(issues ?? []), [issues, matchFilters])
  const filteredClosed = useMemo(
    () => matchFilters(closedIssues),
    [closedIssues, matchFilters]
  )

  const columns: RoleMap = useMemo(() => {
    const map: RoleMap = {}
    for (const r of roleKeys) map[r] = []
    for (const i of filtered) {
      if (map[i.current_role]) map[i.current_role].push(i)
    }
    for (const r of roleKeys) map[r].sort((a, b) => a.position - b.position || a.id - b.id)
    return map
  }, [filtered, roleKeys])

  const canCreateForRole = useCallback(
    (role: Role) => canCreateIssueForRole(user, roles, role),
    [roles, user]
  )

  const canTransferCurrentIssue = useCallback(
    (issue: Issue) => canTransferIssue(user, roles, issue),
    [roles, user]
  )

  /** 同列排序：乐观更新 + 服务端对账 */
  const handleReorder = useCallback(
    async (issueId: number, index: number, next: RoleMap) => {
      const issue = (issues ?? []).find((item) => item.id === issueId)
      if (issue && !canTransferCurrentIssue(issue)) {
        toast('error', '你只能调整当前在自己角色队列中的议题')
        return
      }
      const flat: Issue[] = []
      for (const r of roleKeys) (next[r] ?? []).forEach((i, idx) => flat.push({ ...i, position: idx }))
      setIssues(flat)
      const seq = ++moveSeq.current
      try {
        const fresh = await api.moveIssue(issueId, index)
        if (seq === moveSeq.current) setIssues(fresh)
      } catch (err) {
        toast('error', err instanceof Error ? err.message : '排序失败')
        load()
      }
    },
    [canTransferCurrentIssue, issues, load, roleKeys, toast]
  )

  const handleClaim = useCallback(
    async (issue: Issue) => {
      try {
        await api.claimIssue(issue.id)
        toast('success', `已认领「${issue.title}」，议题现在由你负责`)
        load()
      } catch (err) {
        toast('error', err instanceof Error ? err.message : '认领失败')
      }
    },
    [load, toast]
  )

  if (issues === null || roles.length === 0) {
    return (
      <div className="flex gap-4">
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="h-72 w-80 animate-pulse rounded-2xl border border-slate-200/70 bg-white/60 dark:border-slate-800 dark:bg-slate-900/50"
          />
        ))}
      </div>
    )
  }

  const myQueue = columns[myRole] ?? []
  const myUnclaimed = myQueue.filter((i) => !i.assignee)
  const myRoleName = meta(myRole).name

  return (
    <div className="animate-fade-up">
      {/* 标题 + 筛选栏 */}
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <div className="mr-auto">
          <h1 className="text-2xl font-bold tracking-tight">
            团队看板
            {scope && (
              <span className="ml-2 align-middle text-base font-semibold text-violet-500">
                · {scope.name}
              </span>
            )}
          </h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            {issues.length} 个进行中议题 · {myRoleName}队列 {myQueue.length} 个
          </p>
        </div>

        <div className="relative">
          <Search
            size={15}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <input
            className="input-field w-52 py-2 pl-9"
            placeholder="搜索议题、标签…"
            value={filters.search}
            onChange={(e) => setFilters({ ...filters, search: e.target.value })}
          />
        </div>

        <FancySelect
          value={filters.priority}
          onChange={(v) => setFilters({ ...filters, priority: v as Filters['priority'] })}
          minWidth={120}
          options={[
            { value: '', label: '全部优先级' },
            ...(Object.keys(PRIORITY_META) as Priority[]).map((p) => ({
              value: p,
              label: `${PRIORITY_META[p].label}优先级`,
              dotClass: PRIORITY_META[p].dot,
            })),
          ]}
        />

        <FancySelect
          value={filters.tag}
          onChange={(v) => setFilters({ ...filters, tag: v })}
          minWidth={168}
          options={[
            { value: '', label: '全部标签' },
            ...allTags.map((t) => ({ value: t, label: t.includes('::') ? t : `#${t}` })),
          ]}
        />

        <FancySelect
          value={filters.milestone}
          onChange={(v) => setFilters({ ...filters, milestone: v })}
          minWidth={260}
          options={[
            { value: '', label: '全部里程碑' },
            { value: 'none', label: '无里程碑' },
            ...milestones.map((m) => ({
              value: String(m.id),
              label: m.title,
              icon: <Flag size={13} className={m.status === 'closed' ? 'text-slate-400' : 'text-indigo-500'} />,
              badge: m.status === 'closed'
                ? (
                    <span
                      className="inline-flex h-2 w-2 rounded-full bg-emerald-500 ring-2 ring-emerald-100 dark:ring-emerald-900/70"
                      aria-hidden="true"
                    />
                  )
                : undefined,
            })),
          ]}
        />

        <button
          className={`btn-ghost px-3 py-2 ${
            filters.mine ? 'border-violet-500/40 text-violet-500 dark:text-violet-300' : ''
          }`}
          onClick={() => setFilters({ ...filters, mine: !filters.mine })}
        >
          <UserRound size={15} />
          只看我负责的
        </button>

        <button
          className="btn-ghost min-w-[82px] px-3 py-2 disabled:pointer-events-none disabled:opacity-45 disabled:grayscale"
          onClick={() => setFilters(EMPTY_FILTERS)}
          disabled={!filtersActive}
        >
          <FilterX size={15} />
          清空
        </button>

        <button
          className="btn-primary"
          onClick={() => setModal({ issue: null, defaultRole: myRole })}
        >
          <Plus size={16} />
          新建议题
        </button>
      </div>

      {/* 待认领横幅：提醒本队列成员尽快领取 */}
      {myUnclaimed.length > 0 && !filtersActive && (
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-2xl border border-amber-500/40 bg-gradient-to-r from-amber-500/15 via-amber-500/10 to-transparent px-4 py-3">
          <span className="relative flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/20 text-amber-600 ring-1 ring-amber-500/40 dark:text-amber-400">
            <Hand size={17} />
            <span className="absolute -right-1 -top-1 flex h-3 w-3">
              <span className="absolute h-full w-full animate-ping rounded-full bg-amber-500 opacity-60" />
              <span className="h-3 w-3 rounded-full bg-amber-500" />
            </span>
          </span>
          <div className="mr-auto">
            <p className="text-sm font-bold text-amber-700 dark:text-amber-300">
              {myRoleName}队列有 {myUnclaimed.length} 个议题待认领
            </p>
            <p className="text-xs text-amber-600/80 dark:text-amber-400/70">
              请{myRoleName}的同学尽快认领，避免阻塞协作流转
            </p>
          </div>
          <button
            className="rounded-xl bg-amber-500 px-3.5 py-2 text-sm font-bold text-white shadow-lg shadow-amber-500/30 transition hover:brightness-110 active:scale-95"
            onClick={() => handleClaim(myUnclaimed[0])}
            title={`认领「${myUnclaimed[0].title}」`}
          >
            认领最早的一个
          </button>
        </div>
      )}

      {filtersActive && (
        <div className="mb-4 inline-flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs font-medium text-amber-600 dark:text-amber-400">
          <SlidersHorizontal size={13} />
          筛选生效中（{filtered.length} 个结果）· 拖拽已暂停
        </div>
      )}

      <TeamBoard
        roleKeys={roleKeys}
        columns={columns}
        closedIssues={filteredClosed}
        expanded={expanded}
        myRole={myRole}
        freshIds={freshIds}
        dragDisabled={filtersActive}
        onToggle={(key) =>
          setExpanded((e) => ({ ...e, [key]: !(e[key] ?? (key !== 'closed')) }))
        }
        onReorder={handleReorder}
        canTransferIssue={canTransferCurrentIssue}
        canAddIssue={canCreateForRole}
        onRequestTransfer={(issue, toRole) => {
          if (!canTransferCurrentIssue(issue)) {
            toast('error', '你只能流转当前在自己角色队列中的议题')
            return
          }
          setPendingTransfer({ issue, toRole })
        }}
        onCardClick={(issue) => setDetailId(issue.id)}
        onClaim={handleClaim}
        onAdd={(role) => setModal({ issue: null, defaultRole: role })}
      />

      {/* 弹窗们 */}
      {modal && (
        <IssueModal
          issue={modal.issue}
          defaultRole={modal.defaultRole}
          defaultProjectId={scopeId}
          existingTags={allTags}
          onClose={() => setModal(null)}
          onSaved={load}
        />
      )}
      {detailId !== null && (
        <IssueDetail
          issueId={detailId}
          onClose={() => setDetailId(null)}
          onChanged={load}
          onEdit={(issue) => {
            setDetailId(null)
            setModal({ issue, defaultRole: issue.current_role })
          }}
        />
      )}
      {pendingTransfer && (
        <TransferDialog
          issue={pendingTransfer.issue}
          presetRole={pendingTransfer.toRole}
          onClose={() => setPendingTransfer(null)}
          onDone={load}
        />
      )}
    </div>
  )
}
