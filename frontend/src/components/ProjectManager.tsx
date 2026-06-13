import { useEffect, useState } from 'react'
import {
  Archive,
  Check,
  FolderKanban,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react'
import { api } from '../api'
import { useToast } from '../context/ToastContext'
import { COLOR_THEMES, ROLE_COLOR_OPTIONS, type Project } from '../types'
import ConfirmDialog from './ConfirmDialog'
import { Modal, Spinner } from './ui'

function ColorPicker({ value, onChange }: { value: string; onChange: (c: string) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {ROLE_COLOR_OPTIONS.map((c) => (
        <button
          key={c}
          type="button"
          title={c}
          onClick={() => onChange(c)}
          className={`flex h-6 w-6 items-center justify-center rounded-lg transition ${COLOR_THEMES[c].swatch} ${
            value === c ? 'ring-2 ring-slate-900/60 ring-offset-2 dark:ring-white/70 dark:ring-offset-slate-900' : 'opacity-70 hover:opacity-100'
          }`}
        >
          {value === c && <Check size={13} className="text-white" />}
        </button>
      ))}
    </div>
  )
}

export default function ProjectManager({ onClose }: { onClose: () => void }) {
  const { toast } = useToast()
  const [list, setList] = useState<Project[]>([])
  const [editing, setEditing] = useState<number | null>(null)
  const [editName, setEditName] = useState('')
  const [editColor, setEditColor] = useState('violet')
  const [newName, setNewName] = useState('')
  const [newColor, setNewColor] = useState('violet')
  const [busy, setBusy] = useState(false)
  const [deleting, setDeleting] = useState<Project | null>(null)

  useEffect(() => {
    api.projects().then(setList).catch(() => {})
  }, [])

  async function run(fn: () => Promise<Project[]>, ok: string) {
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
            <FolderKanban size={18} className="text-violet-500" />
            项目管理
          </h3>
          <button className="icon-btn h-8 w-8" onClick={onClose} title="关闭">
            <X size={16} />
          </button>
        </div>
        <p className="mb-5 text-sm text-slate-500 dark:text-slate-400">
          项目是议题的业务归属，可归档结项；看板/甘特图/统计均可按项目切分（产品角色与管理员可维护）
        </p>

        <div className="mb-4 space-y-2.5">
          {list.map((p) => {
            const theme = COLOR_THEMES[p.color] ?? COLOR_THEMES.slate
            const pct = p.total > 0 ? Math.round((p.closed / p.total) * 100) : 0
            const isEditing = editing === p.id
            const archived = p.status === 'archived'
            return (
              <div key={p.id} className="rounded-xl border border-slate-200 p-3.5 dark:border-slate-700">
                {isEditing ? (
                  <div className="space-y-3">
                    <div className="flex items-center gap-2">
                      <input
                        className="input-field flex-1 py-2"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        maxLength={60}
                        autoFocus
                      />
                      <button
                        className="btn-primary px-3 py-2"
                        disabled={busy || !editName.trim()}
                        onClick={() =>
                          run(
                            () => api.updateProject(p.id, { name: editName.trim(), color: editColor }),
                            '项目已更新'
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
                    <ColorPicker value={editColor} onChange={setEditColor} />
                  </div>
                ) : (
                  <>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className={`h-3 w-3 rounded-full ${theme.dot}`} />
                      <span className={`font-semibold ${archived ? 'text-slate-400 line-through' : ''}`}>
                        {p.name}
                      </span>
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                          archived
                            ? 'bg-slate-500/10 text-slate-500 ring-1 ring-slate-500/25'
                            : 'bg-sky-500/10 text-sky-600 ring-1 ring-sky-500/25 dark:text-sky-400'
                        }`}
                      >
                        {archived ? '已归档' : '进行中'}
                      </span>
                      <span className="text-xs text-slate-400">
                        在办 {p.open} · 已完结 {p.closed}
                      </span>
                      <span className="flex-1" />
                      <button
                        className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-violet-500 dark:hover:bg-slate-800"
                        title="编辑"
                        onClick={() => {
                          setEditing(p.id)
                          setEditName(p.name)
                          setEditColor(p.color)
                        }}
                      >
                        <Pencil size={15} />
                      </button>
                      <button
                        className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-amber-500 dark:hover:bg-slate-800"
                        title={archived ? '恢复项目' : '归档项目（结项）'}
                        onClick={() =>
                          run(
                            () =>
                              api.updateProject(p.id, {
                                status: archived ? 'active' : 'archived',
                              }),
                            archived ? '项目已恢复' : '项目已归档 📦'
                          ).catch(() => {})
                        }
                      >
                        {archived ? <RotateCcw size={15} /> : <Archive size={15} />}
                      </button>
                      <button
                        className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-500 dark:hover:bg-rose-500/10"
                        title="删除（议题将解除关联）"
                        onClick={() => setDeleting(p)}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                    <div className="mt-2.5 flex items-center gap-3">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                        <div
                          className={`h-full rounded-full bg-gradient-to-r transition-all ${theme.bar}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="text-xs tabular-nums text-slate-400">
                        {p.closed}/{p.total} · {pct}%
                      </span>
                    </div>
                  </>
                )}
              </div>
            )
          })}
          {list.length === 0 && (
            <p className="py-6 text-center text-sm text-slate-400">还没有项目，先创建一个吧</p>
          )}
        </div>

        {/* 新增项目 */}
        <div className="rounded-xl border-2 border-dashed border-slate-200 p-3.5 dark:border-slate-700">
          <p className="mb-2.5 text-xs font-semibold text-slate-500 dark:text-slate-400">新增项目</p>
          <div className="mb-3 flex items-center gap-2">
            <input
              className="input-field flex-1 py-2"
              placeholder="项目名称，如：移动端 App"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              maxLength={60}
            />
            <button
              className="btn-primary px-3.5 py-2"
              disabled={busy || !newName.trim()}
              onClick={() =>
                run(() => api.createProject({ name: newName.trim(), color: newColor }), '项目已创建')
                  .then(() => setNewName(''))
                  .catch(() => {})
              }
            >
              <Plus size={15} />
              添加
            </button>
          </div>
          <ColorPicker value={newColor} onChange={setNewColor} />
        </div>
      </Modal>

      {deleting && (
        <ConfirmDialog
          icon={<Trash2 size={20} />}
          iconCls="bg-rose-500/10 text-rose-500 ring-1 ring-rose-500/20"
          title={`删除项目「${deleting.name}」？`}
          message={`关联的 ${deleting.total} 个议题不会被删除，只会解除与该项目的关联。结项建议使用「归档」。`}
          confirmText="确认删除"
          onConfirm={async () => {
            await run(() => api.deleteProject(deleting.id), '项目已删除')
          }}
          onClose={() => setDeleting(null)}
        />
      )}
    </>
  )
}
