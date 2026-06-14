import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  pointerWithin,
  rectIntersection,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragStartEvent,
  type UniqueIdentifier,
} from '@dnd-kit/core'
import { arrayMove } from '@dnd-kit/sortable'
import type { Issue, Role } from '../../types'
import RoleColumn from './RoleColumn'
import ClosedColumn from './ClosedColumn'
import { IssueCardInner } from './IssueCard'

export type RoleMap = Record<string, Issue[]>

interface Props {
  /** 角色 key 列表（已按 position 排序） */
  roleKeys: Role[]
  columns: RoleMap
  /** 已完结议题（受筛选联动），作为看板末列展示 */
  closedIssues: Issue[]
  expanded: Record<string, boolean>
  myRole: Role
  freshIds: Set<number>
  dragDisabled?: boolean
  onToggle: (role: Role) => void
  /** 同列排序落定 */
  onReorder: (issueId: number, index: number, next: RoleMap) => void
  /** 拖到其他角色列 → 请求弹出流转对话框 */
  canTransferIssue?: (issue: Issue) => boolean
  canAddIssue?: (role: Role) => boolean
  onRequestTransfer: (issue: Issue, toRole: Role) => void
  onCardClick: (issue: Issue) => void
  onClaim: (issue: Issue) => void
  onAdd: (role: Role) => void
}

// 指针优先、区域相交兜底：折叠细条也能精准接住卡片
const collision: CollisionDetection = (args) => {
  const byPointer = pointerWithin(args)
  return byPointer.length > 0 ? byPointer : rectIntersection(args)
}

export default function TeamBoard({
  roleKeys,
  columns,
  closedIssues,
  expanded,
  myRole,
  freshIds,
  dragDisabled,
  onToggle,
  onReorder,
  canTransferIssue,
  canAddIssue,
  onRequestTransfer,
  onCardClick,
  onClaim,
  onAdd,
}: Props) {
  const [active, setActive] = useState<Issue | null>(null)

  // ---- 屏幕底部悬浮横向滚动条：与看板滚动区双向同步 ----
  const scrollRef = useRef<HTMLDivElement>(null)
  const proxyRef = useRef<HTMLDivElement>(null)
  const [bar, setBar] = useState<{ left: number; width: number; scrollWidth: number } | null>(null)

  const measure = useCallback(() => {
    const el = scrollRef.current
    if (!el) return
    if (el.scrollWidth > el.clientWidth + 1) {
      const rect = el.getBoundingClientRect()
      setBar((prev) =>
        prev &&
        prev.left === rect.left &&
        prev.width === rect.width &&
        prev.scrollWidth === el.scrollWidth
          ? prev
          : { left: rect.left, width: rect.width, scrollWidth: el.scrollWidth }
      )
    } else {
      setBar((prev) => (prev === null ? prev : null))
    }
  }, [])

  // 每次渲染后重新测量（列展开/折叠、角色增删、数据刷新都会触发渲染）
  useEffect(() => {
    measure()
  })
  useEffect(() => {
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [measure])

  // 差值大于 1px 才回写，互相赋值自然收敛，不会死循环
  const syncFromBoard = () => {
    const b = scrollRef.current
    const p = proxyRef.current
    if (b && p && Math.abs(p.scrollLeft - b.scrollLeft) > 1) p.scrollLeft = b.scrollLeft
  }
  const syncFromProxy = () => {
    const b = scrollRef.current
    const p = proxyRef.current
    if (b && p && Math.abs(b.scrollLeft - p.scrollLeft) > 1) b.scrollLeft = p.scrollLeft
  }

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } })
  )

  function findRole(id: UniqueIdentifier): Role | null {
    if (typeof id === 'string' && roleKeys.includes(id)) return id
    for (const r of roleKeys) {
      if (columns[r]?.some((i) => i.id === id)) return r
    }
    return null
  }

  function handleDragStart(e: DragStartEvent) {
    const role = findRole(e.active.id)
    if (!role) return
    const issue = columns[role]?.find((i) => i.id === e.active.id) ?? null
    if (issue && canTransferIssue && !canTransferIssue(issue)) return
    setActive(issue)
  }

  function handleDragEnd(e: DragEndEvent) {
    const { active: a, over } = e
    const issue = active
    setActive(null)
    if (!issue || !over) return

    const fromRole = issue.current_role
    const toRole = findRole(over.id)
    if (!toRole) return

    if (toRole !== fromRole) {
      // 跨角色：进入流转流程（由父级弹出对话框确认）
      if (canTransferIssue && !canTransferIssue(issue)) return
      onRequestTransfer(issue, toRole)
      return
    }

    // 同列排序
    const list = columns[fromRole] ?? []
    const fromIdx = list.findIndex((i) => i.id === a.id)
    const overIdx = over.id === fromRole ? list.length - 1 : list.findIndex((i) => i.id === over.id)
    if (fromIdx === -1 || overIdx === -1 || fromIdx === overIdx) return
    const next = { ...columns, [fromRole]: arrayMove(list, fromIdx, overIdx) }
    onReorder(issue.id, overIdx, next)
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={collision}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      onDragCancel={() => setActive(null)}
    >
      <div
        ref={scrollRef}
        onScroll={syncFromBoard}
        className="no-scrollbar flex items-stretch gap-4 overflow-x-auto pb-3"
      >
        {roleKeys.map((role) => (
          <RoleColumn
            key={role}
            role={role}
            issues={columns[role] ?? []}
            expanded={expanded[role] ?? true}
            isMine={role === myRole}
            freshIds={freshIds}
            dragDisabled={dragDisabled}
            onToggle={onToggle}
            onCardClick={onCardClick}
            onClaim={onClaim}
            canAdd={canAddIssue?.(role) ?? true}
            onAdd={onAdd}
          />
        ))}
        {/* 流程终点：已完结列（默认折叠为细条） */}
        <ClosedColumn
          issues={closedIssues}
          expanded={expanded['closed'] ?? false}
          onToggle={() => onToggle('closed')}
          onCardClick={onCardClick}
        />
      </div>
      {/* 悬浮横向滚动条：固定在屏幕最下方，列再高也不用先滚到页底 */}
      {bar &&
        createPortal(
          <div
            ref={proxyRef}
            onScroll={syncFromProxy}
            title="左右拖动查看更多队列"
            className="fixed bottom-0 z-30 overflow-x-auto overflow-y-hidden bg-gradient-to-t from-white/90 via-white/50 to-transparent pt-1 backdrop-blur-sm dark:from-[#070b15]/90 dark:via-[#070b15]/50"
            style={{ left: bar.left, width: bar.width }}
          >
            <div style={{ width: bar.scrollWidth }} className="h-1" />
          </div>,
          document.body
        )}
      {/* 浮层 portal 到 body，避免祖先 transform 影响 fixed 定位导致不跟手 */}
      {createPortal(
        <DragOverlay>{active ? <IssueCardInner issue={active} overlay /> : null}</DragOverlay>,
        document.body
      )}
    </DndContext>
  )
}
