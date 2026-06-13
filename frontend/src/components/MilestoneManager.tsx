import { useEffect, useState } from 'react'
import { Check, Flag, Pencil, Plus, RotateCcw, Rocket, Trash2, X } from 'lucide-react'
import { api } from '../api'
import { useToast } from '../context/ToastContext'
import type { Milestone } from '../types'
import ConfirmDialog from './ConfirmDialog'
import { Modal, Spinner } from './ui'

function fmtDate(iso: string): string {
  const d = new Date(iso)
  return `${d.getMonth() + 1}月${d.getDate()}日`
}

function countdown(m: Milestone): { text: string; cls: string } {
  if (m.status === 'closed') return { text: `已于 ${fmtDate(m.due_date)} 发布`, cls: 'text-slate-400' }
  const days = Math.ceil((new Date(m.due_date).getTime() - Date.now()) / 86400000)
  if (days < 0) return { text: `已逾期 ${-days} 天`, cls: 'text-rose-500 font-semibold' }
  if (days === 0) return { text: '今天发布', cls: 'text-amber-500 font-semibold' }
  if (days <= 3) return { text: `${days} 天后发布`, cls: 'text-amber-500 font-semibold' }
  return { text: `${days} 天后发布`, cls: 'text-slate-400' }
}

export default function MilestoneManager({ onClose }: { onClose: () => void }) {
  const { toast } = useToast()
  const [list, setList] = useState<Milestone[]>([])
  const [editing, setEditing] = useState<number | null>(null)
  const [editTitle, setEditTitle] = useState('')
  const [editDue, setEditDue] = useState('')
  const [newTitle, setNewTitle] = useState('')
  const [newDue, setNewDue] = useState('')
  const [busy, setBusy] = useState(false)
  const [deleting, setDeleting] = useState<Milestone | null>(null)

  useEffect(() => {
    api.milestones().then(setList).catch(() => {})
  }, [])

  async function run(fn: () => Promise<Milestone[]>, ok: string) {
    setBusy(true)
    try {
      const fresh = await fn()
      setList(fresh)
      toast('success', ok)
      window.dispatchEvent(new CustomEvent('taskflow:milestones-changed'))
    } catch (err) {
      toast('error', err instanceof Error ? err.message : '操作失败')
      throw err
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Modal onClose={onClose} width="max-w-xl">
        <div className="mb-1 flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-lg font-bold">
            <Flag size={18} className="text-indigo-500" />
            里程碑管理
          </h3>
          <button className="icon-btn h-8 w-8" onClick={onClose} title="关闭">
            <X size={16} />
          </button>
        </div>
        <p className="mb-5 text-sm text-slate-500 dark:text-slate-400">
          里程碑承载一次发布/迭代，议题关联后可跟踪进度并按里程碑筛选（产品角色与管理员可维护）
        </p>

        <div className="mb-4 space-y-2.5">
          {list.map((m) => {
            const pct = m.total > 0 ? Math.round((m.closed / m.total) * 100) : 0
            const cd = countdown(m)
            const isEditing = editing === m.id
            return (
              <div key={m.id} className="rounded-xl border border-slate-200 p-3.5 dark:border-slate-700">
                {isEditing ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      className="input-field flex-1 py-2"
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      maxLength={60}
                      autoFocus
                    />
                    <input
                      className="input-field w-40 py-2 dark:[color-scheme:dark]"
                      type="date"
                      value={editDue}
                      onChange={(e) => setEditDue(e.target.value)}
                    />
                    <button
                      className="btn-primary px-3 py-2"
                      disabled={busy || !editTitle.trim() || !editDue}
                      onClick={() =>
                        run(
                          () =>
                            api.updateMilestone(m.id, {
                              title: editTitle.trim(),
                              due_date: `${editDue}T20:00:00`,
                            }),
                          '里程碑已更新'
                        ).then(() => setEditing(null)).catch(() => {})
                      }
                    >
                      {busy ? <Spinner /> : <Check size={15} />}
                      保存
                    </button>
                    <button className="btn-ghost px-3 py-2" onClick={() => setEditing(null)}>
                      取消
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <Flag size={14} className={m.status === 'closed' ? 'text-slate-400' : 'text-indigo-500'} />
                      <span className={`font-semibold ${m.status === 'closed' ? 'text-slate-400 line-through' : ''}`}>
                        {m.title}
                      </span>
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                          m.status === 'closed'
                            ? 'bg-emerald-500/10 text-emerald-600 ring-1 ring-emerald-500/25 dark:text-emerald-400'
                            : 'bg-sky-500/10 text-sky-600 ring-1 ring-sky-500/25 dark:text-sky-400'
                        }`}
                      >
                        {m.status === 'closed' ? '已发布' : '进行中'}
                      </span>
                      <span className={`text-xs ${cd.cls}`}>
                        发布时间 {fmtDate(m.due_date)} · {cd.text}
                      </span>
                      <span className="flex-1" />
                      <button
                        className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-indigo-500 dark:hover:bg-slate-800"
                        title="编辑"
                        onClick={() => {
                          setEditing(m.id)
                          setEditTitle(m.title)
                          setEditDue(m.due_date.slice(0, 10))
                        }}
                      >
                        <Pencil size={15} />
                      </button>
                      <button
                        className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-emerald-500 dark:hover:bg-slate-800"
                        title={m.status === 'closed' ? '重新打开' : '标记发布'}
                        onClick={() =>
                          run(
                            () =>
                              api.updateMilestone(m.id, {
                                status: m.status === 'closed' ? 'active' : 'closed',
                              }),
                            m.status === 'closed' ? '里程碑已重新打开' : '里程碑已标记发布 🚀'
                          ).catch(() => {})
                        }
                      >
                        {m.status === 'closed' ? <RotateCcw size={15} /> : <Rocket size={15} />}
                      </button>
                      <button
                        className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-500 dark:hover:bg-rose-500/10"
                        title="删除（议题将解除关联）"
                        onClick={() => setDeleting(m)}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                    {/* 进度条 */}
                    <div className="mt-2.5 flex items-center gap-3">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-400 transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="text-xs tabular-nums text-slate-400">
                        {m.closed}/{m.total} · {pct}%
                      </span>
                    </div>
                  </>
                )}
              </div>
            )
          })}
          {list.length === 0 && (
            <p className="py-6 text-center text-sm text-slate-400">还没有里程碑，先创建一个吧</p>
          )}
        </div>

        {/* 新增里程碑 */}
        <div className="rounded-xl border-2 border-dashed border-slate-200 p-3.5 dark:border-slate-700">
          <p className="mb-2.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
            新增里程碑（名称 + 发布时间）
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <input
              className="input-field flex-1 py-2"
              placeholder="如：V2.6 · 协作增强迭代"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              maxLength={60}
            />
            <input
              className="input-field w-40 py-2 dark:[color-scheme:dark]"
              type="date"
              value={newDue}
              onChange={(e) => setNewDue(e.target.value)}
            />
            <button
              className="btn-primary px-3.5 py-2"
              disabled={busy || !newTitle.trim() || !newDue}
              onClick={() =>
                run(
                  () =>
                    api.createMilestone({
                      title: newTitle.trim(),
                      due_date: `${newDue}T20:00:00`,
                    }),
                  '里程碑已创建'
                )
                  .then(() => {
                    setNewTitle('')
                    setNewDue('')
                  })
                  .catch(() => {})
              }
            >
              <Plus size={15} />
              添加
            </button>
          </div>
        </div>
      </Modal>

      {deleting && (
        <ConfirmDialog
          icon={<Trash2 size={20} />}
          iconCls="bg-rose-500/10 text-rose-500 ring-1 ring-rose-500/20"
          title={`删除里程碑「${deleting.title}」？`}
          message={`关联的 ${deleting.total} 个议题不会被删除，只会解除与该里程碑的关联。`}
          confirmText="确认删除"
          onConfirm={async () => {
            await run(() => api.deleteMilestone(deleting.id), '里程碑已删除')
          }}
          onClose={() => setDeleting(null)}
        />
      )}
    </>
  )
}
