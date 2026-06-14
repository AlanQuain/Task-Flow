import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import {
  ArrowLeftRight,
  ArrowRight,
  AtSign,
  CalendarDays,
  CheckCircle2,
  Hand,
  MessageSquare,
  Pencil,
  Plus,
  RotateCcw,
  Send,
  Trash2,
  UserRound,
  X,
} from 'lucide-react'
import { api } from '../api'
import { useAuth } from '../context/AuthContext'
import { useCanComplete, useRoles } from '../context/RolesContext'
import { useToast } from '../context/ToastContext'
import {
  type EventAction,
  type FlowEvent,
  type Issue,
  type IssueDetailT,
  type UserBrief,
} from '../types'
import { displayName, dueLabel, dueState, formatDate, timeAgo } from '../utils'
import { canTransferIssue, createIssueRoleOptions } from '../utils/issuePermissions'
import ConfirmDialog from './ConfirmDialog'
import TransferDialog from './TransferDialog'
import { Avatar, MilestoneChip, Modal, PriorityPill, ProjectChip, RoleChip, Spinner, TagChip } from './ui'

const ACTION_META: Record<EventAction, { icon: React.ReactNode; cls: string }> = {
  created: { icon: <Plus size={13} />, cls: 'bg-violet-500/10 text-violet-500 ring-violet-500/25' },
  transferred: { icon: <ArrowLeftRight size={13} />, cls: 'bg-sky-500/10 text-sky-500 ring-sky-500/25' },
  assigned: { icon: <UserRound size={13} />, cls: 'bg-indigo-500/10 text-indigo-500 ring-indigo-500/25' },
  claimed: { icon: <Hand size={13} />, cls: 'bg-amber-500/10 text-amber-500 ring-amber-500/25' },
  completed: { icon: <CheckCircle2 size={13} />, cls: 'bg-emerald-500/10 text-emerald-500 ring-emerald-500/25' },
  reopened: { icon: <RotateCcw size={13} />, cls: 'bg-rose-500/10 text-rose-500 ring-rose-500/25' },
  commented: { icon: <MessageSquare size={13} />, cls: 'bg-slate-500/10 text-slate-500 ring-slate-500/25' },
}

function eventSentence(ev: FlowEvent): React.ReactNode {
  const target = ev.target_user ? `并指派给 ${displayName(ev.target_user)}` : ''
  switch (ev.action) {
    case 'created':
      return (
        <>
          创建议题到 {ev.to_role && <RoleChip role={ev.to_role} size="sm" />} 队列{target}
        </>
      )
    case 'transferred':
      return (
        <>
          将议题 {ev.from_role && <RoleChip role={ev.from_role} size="sm" />}
          <ArrowRight size={11} className="inline text-slate-400" />
          {ev.to_role && <RoleChip role={ev.to_role} size="sm" />} 流转{target}
        </>
      )
    case 'assigned':
      return <>改派议题{target}</>
    case 'claimed':
      return <>认领了议题，成为负责人</>
    case 'completed':
      return <>完结了议题 🎉</>
    case 'reopened':
      return (
        <>
          重新打开议题并流转到 {ev.to_role && <RoleChip role={ev.to_role} size="sm" />}
          {target}
        </>
      )
    case 'commented':
      return <>发表了评论</>
  }
}

/** 把文本中的 @某人 高亮显示 */
function HighlightMentions({ text }: { text: string }) {
  const parts = text.split(/(@[^\s@,，。;；!！?？]{1,20})/g)
  return (
    <>
      {parts.map((p, i) =>
        p.startsWith('@') ? (
          <span key={i} className="font-semibold text-violet-500 dark:text-violet-300">
            {p}
          </span>
        ) : (
          p
        )
      )}
    </>
  )
}

interface Props {
  issueId: number
  onClose: () => void
  /** 任何改动后回调父级刷新看板 */
  onChanged: () => void
  onEdit: (issue: Issue) => void
}

export default function IssueDetail({ issueId, onClose, onChanged, onEdit }: Props) {
  const { user } = useAuth()
  const { toast } = useToast()
  const canComplete = useCanComplete()
  const { roles } = useRoles()
  const [detail, setDetail] = useState<IssueDetailT | null>(null)
  const [comment, setComment] = useState('')
  const [sending, setSending] = useState(false)
  const [transfer, setTransfer] = useState<'transfer' | 'reopen' | null>(null)
  const [confirm, setConfirm] = useState<'delete' | 'complete' | null>(null)

  // ---- 评论 @提及 ----
  const [members, setMembers] = useState<UserBrief[]>([])
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const [mention, setMention] = useState<{ query: string; start: number } | null>(null)
  const [mentionIdx, setMentionIdx] = useState(0)

  useEffect(() => {
    api.users().then(setMembers).catch(() => {})
  }, [])

  const mentionMatches = useMemo(() => {
    if (!mention) return []
    const q = mention.query.toLowerCase()
    return members
      .filter(
        (m) =>
          displayName(m).toLowerCase().includes(q) || m.username.toLowerCase().includes(q)
      )
      .slice(0, 6)
  }, [members, mention])

  /** 光标前是否正处于 "@xxx" 输入中 */
  function detectMention(value: string, caret: number) {
    const before = value.slice(0, caret)
    const m = before.match(/@([^\s@]{0,20})$/)
    if (m) {
      setMention({ query: m[1], start: caret - m[0].length })
      setMentionIdx(0)
    } else {
      setMention(null)
    }
  }

  function pickMention(member: UserBrief) {
    if (!mention) return
    const ta = textareaRef.current
    const caret = ta ? ta.selectionStart : comment.length
    const name = displayName(member)
    const next = `${comment.slice(0, mention.start)}@${name} ${comment.slice(caret)}`
    setComment(next)
    setMention(null)
    const pos = mention.start + name.length + 2
    requestAnimationFrame(() => {
      ta?.focus()
      ta?.setSelectionRange(pos, pos)
    })
  }

  const load = useCallback(async () => {
    try {
      setDetail(await api.issueDetail(issueId))
    } catch (err) {
      toast('error', err instanceof Error ? err.message : '加载议题失败')
      onClose()
    }
  }, [issueId, toast, onClose])

  useEffect(() => {
    load()
  }, [load])

  const canReopenIssue = createIssueRoleOptions(user, roles).length > 0
  const canTransferCurrentIssue = detail ? canTransferIssue(user, roles, detail) : false

  if (!detail) {
    return (
      <Modal onClose={onClose} width="max-w-3xl">
        <div className="flex h-48 items-center justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-[3px] border-violet-500/30 border-t-violet-500" />
        </div>
      </Modal>
    )
  }

  const closed = detail.status === 'closed'
  const isMyQueue = user?.role === detail.current_role
  const isAssignee = detail.assignee?.id === user?.id
  const isCreator = detail.creator.id === user?.id
  const due = dueState(detail)
  const acceptorNames = roles.filter((r) => r.can_complete).map((r) => r.name)

  async function act(fn: () => Promise<unknown>, ok: string) {
    try {
      await fn()
      toast('success', ok)
      await load()
      onChanged()
    } catch (err) {
      toast('error', err instanceof Error ? err.message : '操作失败')
      throw err
    }
  }

  async function handleComment(e: FormEvent) {
    e.preventDefault()
    if (!comment.trim()) return
    setSending(true)
    setMention(null)
    try {
      const fresh = await api.commentIssue(detail!.id, comment.trim())
      setDetail(fresh)
      setComment('')
      onChanged()
    } catch (err) {
      toast('error', err instanceof Error ? err.message : '评论失败')
    } finally {
      setSending(false)
    }
  }

  return (
    <>
      <Modal onClose={onClose} width="max-w-3xl">
        {/* 头部 */}
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="mb-1.5 flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-bold ${
                  closed
                    ? 'bg-slate-500/10 text-slate-500 ring-1 ring-slate-500/20'
                    : 'bg-emerald-500/10 text-emerald-600 ring-1 ring-emerald-500/25 dark:text-emerald-400'
                }`}
              >
                {closed ? <CheckCircle2 size={11} /> : <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />}
                {closed ? '已完结' : '进行中'}
              </span>
              <span className="text-xs tabular-nums text-slate-400">#{detail.id}</span>
              <PriorityPill priority={detail.priority} />
              <RoleChip role={detail.current_role} />
            </div>
            <h3 className={`text-lg font-bold leading-snug ${closed ? 'text-slate-400 line-through' : ''}`}>
              {detail.title}
            </h3>
          </div>
          <button className="icon-btn h-8 w-8 shrink-0" onClick={onClose} title="关闭">
            <X size={16} />
          </button>
        </div>

        {/* 元信息 */}
        <div className="mb-4 grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-sm dark:border-slate-700 dark:bg-slate-800/40 sm:grid-cols-3">
          <div>
            <p className="mb-1 text-[11px] font-semibold text-slate-400">负责人</p>
            {detail.assignee ? (
              <span className="inline-flex items-center gap-1.5 font-medium">
                <Avatar user={detail.assignee} size="sm" />
                {displayName(detail.assignee)}
              </span>
            ) : (
              <span className="text-slate-400">待认领</span>
            )}
          </div>
          <div>
            <p className="mb-1 text-[11px] font-semibold text-slate-400">创建人</p>
            <span className="inline-flex items-center gap-1.5 font-medium">
              <Avatar user={detail.creator} size="sm" />
              {displayName(detail.creator)}
            </span>
          </div>
          <div>
            <p className="mb-1 text-[11px] font-semibold text-slate-400">项目</p>
            {detail.project ? (
              <ProjectChip project={detail.project} />
            ) : (
              <span className="text-slate-400">未分配</span>
            )}
          </div>
          <div>
            <p className="mb-1 text-[11px] font-semibold text-slate-400">里程碑</p>
            {detail.milestone ? (
              <MilestoneChip milestone={detail.milestone} />
            ) : (
              <span className="text-slate-400">未关联</span>
            )}
          </div>
          <div>
            <p className="mb-1 text-[11px] font-semibold text-slate-400">截止日期</p>
            {detail.due_date ? (
              <span
                className={`inline-flex items-center gap-1 font-medium ${
                  due === 'overdue' ? 'text-rose-500' : due === 'today' ? 'text-amber-500' : ''
                }`}
              >
                <CalendarDays size={13} />
                {dueLabel(detail)}
              </span>
            ) : (
              <span className="text-slate-400">未设置</span>
            )}
          </div>
          <div>
            <p className="mb-1 text-[11px] font-semibold text-slate-400">
              {closed ? '完结时间' : '创建时间'}
            </p>
            <span className="font-medium">
              {formatDate(closed ? detail.completed_at : detail.created_at)}
            </span>
          </div>
        </div>

        {/* 描述 + 标签 */}
        {detail.description && (
          <div
            className="rich-content mb-4 rounded-xl border border-slate-200 p-3.5 text-sm leading-relaxed text-slate-600 dark:border-slate-700 dark:text-slate-300"
            dangerouslySetInnerHTML={{ __html: detail.description }}
          />
        )}
        {detail.tags.length > 0 && (
          <div className="mb-4 flex flex-wrap gap-1.5">
            {detail.tags.map((t) => (
              <TagChip key={t} tag={t} />
            ))}
          </div>
        )}

        {/* 操作 */}
        <div className="mb-5 flex flex-wrap gap-2">
          {!closed && (
            <>
              {canTransferCurrentIssue && (
                <button className="btn-primary px-3.5 py-2" onClick={() => setTransfer('transfer')}>
                  <ArrowLeftRight size={15} />
                  流转
                </button>
              )}
              {isMyQueue && !isAssignee && (
                <button
                  className="btn-ghost px-3.5 py-2"
                  onClick={() => act(() => api.claimIssue(detail.id), '已认领，议题现在由你负责')}
                >
                  <Hand size={15} className="text-amber-500" />
                  认领
                </button>
              )}
              {canComplete ? (
                <button className="btn-ghost px-3.5 py-2" onClick={() => setConfirm('complete')}>
                  <CheckCircle2 size={15} className="text-emerald-500" />
                  完结
                </button>
              ) : (
                <span
                  className="inline-flex items-center gap-1.5 rounded-xl border border-dashed border-slate-300 px-3 py-2 text-xs text-slate-400 dark:border-slate-600"
                  title="完结是验收动作，请把议题流转给验收角色"
                >
                  <CheckCircle2 size={14} />
                  由{acceptorNames.length ? acceptorNames.join('、') : '验收角色'}验收完结
                </span>
              )}
              <button className="btn-ghost px-3.5 py-2" onClick={() => onEdit(detail)}>
                <Pencil size={15} />
                编辑
              </button>
            </>
          )}
          {closed && canReopenIssue && (
            <button className="btn-primary px-3.5 py-2" onClick={() => setTransfer('reopen')}>
              <RotateCcw size={15} />
              重新打开
            </button>
          )}
          {isCreator && (
            <button
              className="btn-ghost px-3.5 py-2 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10"
              onClick={() => setConfirm('delete')}
            >
              <Trash2 size={15} />
              删除
            </button>
          )}
        </div>

        {/* 流转时间线 */}
        <div className="mb-1">
          <p className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-400">
            流转记录 · {detail.events.length}
          </p>
          <div className="relative space-y-4 pl-1">
            <span className="absolute bottom-2 left-[13px] top-2 w-px bg-slate-200 dark:bg-slate-700/70" />
            {detail.events.map((ev) => {
              const meta = ACTION_META[ev.action]
              return (
                <div key={ev.id} className="relative flex gap-3">
                  <span
                    className={`relative z-10 mt-0.5 flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-full ring-1 ${meta.cls} bg-white dark:bg-slate-900`}
                  >
                    {meta.icon}
                  </span>
                  <div className="min-w-0 flex-1 pb-1">
                    <p className="flex flex-wrap items-center gap-1.5 text-[13px] leading-relaxed">
                      <span className="font-semibold">{displayName(ev.actor)}</span>
                      <RoleChip role={ev.actor.role} size="sm" />
                      <span className="text-slate-500 dark:text-slate-400">{eventSentence(ev)}</span>
                      <span className="text-[11px] text-slate-300 dark:text-slate-600">
                        {timeAgo(ev.created_at)}
                      </span>
                    </p>
                    {ev.note && (
                      <div
                        className={`mt-1.5 whitespace-pre-wrap rounded-lg px-3 py-2 text-[13px] leading-relaxed ${
                          ev.action === 'commented'
                            ? 'border border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-300'
                            : 'bg-slate-100/80 text-slate-500 dark:bg-slate-800/60 dark:text-slate-400'
                        }`}
                      >
                        <HighlightMentions text={ev.note} />
                      </div>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        {/* 评论框（支持 @提及团队成员） */}
        <form
          onSubmit={handleComment}
          className="mt-4 flex items-end gap-2 border-t border-slate-100 pt-4 dark:border-slate-800"
        >
          <div className="relative flex-1">
            {mention && mentionMatches.length > 0 && (
              <div className="absolute bottom-full left-0 z-10 mb-2 w-72 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl animate-pop dark:border-slate-700 dark:bg-slate-900">
                <p className="flex items-center gap-1.5 border-b border-slate-100 px-3 py-2 text-[11px] font-semibold text-slate-400 dark:border-slate-800">
                  <AtSign size={12} />
                  选择要提及的成员
                </p>
                {mentionMatches.map((m, i) => (
                  <button
                    key={m.id}
                    type="button"
                    // mousedown 选人，避免 textarea 先失焦关闭弹层
                    onMouseDown={(e) => {
                      e.preventDefault()
                      pickMention(m)
                    }}
                    onMouseEnter={() => setMentionIdx(i)}
                    className={`flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm transition ${
                      i === mentionIdx
                        ? 'bg-violet-500/10 text-violet-600 dark:text-violet-300'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <Avatar user={m} size="sm" />
                    <span className="font-medium">{displayName(m)}</span>
                    <span className="text-xs text-slate-400">@{m.username}</span>
                    <span className="ml-auto">
                      <RoleChip role={m.role} size="sm" />
                    </span>
                  </button>
                ))}
              </div>
            )}
            <textarea
              ref={textareaRef}
              className="input-field min-h-[42px] w-full resize-none py-2.5"
              rows={1}
              placeholder="写下评论，输入 @ 提及同事…"
              value={comment}
              onChange={(e) => {
                setComment(e.target.value)
                detectMention(e.target.value, e.target.selectionStart ?? e.target.value.length)
              }}
              onKeyDown={(e) => {
                if (mention && mentionMatches.length > 0) {
                  if (e.key === 'ArrowDown') {
                    e.preventDefault()
                    setMentionIdx((i) => (i + 1) % mentionMatches.length)
                    return
                  }
                  if (e.key === 'ArrowUp') {
                    e.preventDefault()
                    setMentionIdx((i) => (i - 1 + mentionMatches.length) % mentionMatches.length)
                    return
                  }
                  if (e.key === 'Enter' || e.key === 'Tab') {
                    e.preventDefault()
                    pickMention(mentionMatches[mentionIdx])
                    return
                  }
                  if (e.key === 'Escape') {
                    setMention(null)
                    return
                  }
                }
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault()
                  handleComment(e)
                }
              }}
              onBlur={() => setMention(null)}
              maxLength={2000}
            />
          </div>
          <button type="submit" className="btn-primary px-3.5" disabled={sending || !comment.trim()}>
            {sending ? <Spinner /> : <Send size={15} />}
          </button>
        </form>
      </Modal>

      {transfer && (
        <TransferDialog
          issue={detail}
          mode={transfer}
          onClose={() => setTransfer(null)}
          onDone={() => {
            load()
            onChanged()
          }}
        />
      )}

      {confirm === 'delete' && (
        <ConfirmDialog
          icon={<Trash2 size={20} />}
          iconCls="bg-rose-500/10 text-rose-500 ring-1 ring-rose-500/20"
          title="删除这个议题？"
          message={`「${detail.title}」与全部流转记录将被永久删除，不可恢复。`}
          confirmText="确认删除"
          onConfirm={async () => {
            await act(() => api.deleteIssue(detail.id), '议题已删除')
            onClose()
          }}
          onClose={() => setConfirm(null)}
        />
      )}
      {confirm === 'complete' && (
        <ConfirmDialog
          icon={<CheckCircle2 size={20} />}
          iconCls="bg-emerald-500/10 text-emerald-500 ring-1 ring-emerald-500/20"
          title="验收并完结这个议题？"
          message={`确认「${detail.title}」已通过验收。完结后所有参与者都会收到提醒。`}
          confirmText="验收完结"
          confirmCls="bg-emerald-600 shadow-emerald-600/25"
          onConfirm={() => act(() => api.completeIssue(detail.id), '议题已验收完结 🎉')}
          onClose={() => setConfirm(null)}
        />
      )}
    </>
  )
}
