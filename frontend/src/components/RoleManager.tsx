import { useState } from 'react'
import { BadgeCheck, Check, Pencil, Plus, Settings2, Trash2, X } from 'lucide-react'
import { api } from '../api'
import { useRoles } from '../context/RolesContext'
import { useToast } from '../context/ToastContext'
import { COLOR_THEMES, ROLE_COLOR_OPTIONS, type RoleInfo } from '../types'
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

function AcceptToggle({
  checked,
  onChange,
}: {
  checked: boolean
  onChange: (v: boolean) => void
}) {
  return (
    <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative h-5 w-9 rounded-full transition ${
          checked ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-600'
        }`}
      >
        <span
          className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${
            checked ? 'left-[18px]' : 'left-0.5'
          }`}
        />
      </button>
      验收角色（可完结议题）
    </label>
  )
}

export default function RoleManager({ onClose }: { onClose: () => void }) {
  const { roles, refresh } = useRoles()
  const { toast } = useToast()
  const [editing, setEditing] = useState<string | null>(null)
  const [editName, setEditName] = useState('')
  const [editColor, setEditColor] = useState('violet')
  const [editAccept, setEditAccept] = useState(false)
  const [newName, setNewName] = useState('')
  const [newColor, setNewColor] = useState('violet')
  const [newAccept, setNewAccept] = useState(false)
  const [busy, setBusy] = useState(false)
  const [deleting, setDeleting] = useState<RoleInfo | null>(null)

  async function run(fn: () => Promise<unknown>, ok: string) {
    setBusy(true)
    try {
      await fn()
      await refresh()
      toast('success', ok)
    } catch (err) {
      toast('error', err instanceof Error ? err.message : '操作失败')
      throw err
    } finally {
      setBusy(false)
    }
  }

  function startEdit(r: RoleInfo) {
    setEditing(r.key)
    setEditName(r.name)
    setEditColor(r.color)
    setEditAccept(r.can_complete)
  }

  return (
    <>
      <Modal onClose={onClose} width="max-w-xl">
        <div className="mb-1 flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-lg font-bold">
            <Settings2 size={18} className="text-violet-500" />
            角色管理
          </h3>
          <button className="icon-btn h-8 w-8" onClick={onClose} title="关闭">
            <X size={16} />
          </button>
        </div>
        <p className="mb-5 text-sm text-slate-500 dark:text-slate-400">
          角色即看板上的流转队列，支持新增、改名、换色与删除（仅超级管理员）
        </p>

        <div className="mb-4 space-y-2">
          {roles.map((r) => {
            const theme = COLOR_THEMES[r.color] ?? COLOR_THEMES.slate
            const isEditing = editing === r.key
            return (
              <div
                key={r.key}
                className="rounded-xl border border-slate-200 p-3.5 dark:border-slate-700"
              >
                {isEditing ? (
                  <div className="space-y-3">
                    <div className="flex items-center gap-2">
                      <input
                        className="input-field flex-1 py-2"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        maxLength={20}
                        autoFocus
                      />
                      <button
                        className="btn-primary px-3 py-2"
                        disabled={busy || !editName.trim()}
                        onClick={() =>
                          run(
                            () =>
                              api.updateRole(r.key, {
                                name: editName.trim(),
                                color: editColor,
                                can_complete: editAccept,
                              }),
                            '角色已更新'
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
                    <AcceptToggle checked={editAccept} onChange={setEditAccept} />
                  </div>
                ) : (
                  <div className="flex items-center gap-3">
                    <span className={`h-3 w-3 rounded-full ${theme.dot}`} />
                    <span className="font-semibold">{r.name}</span>
                    {r.can_complete && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-bold text-emerald-600 ring-1 ring-emerald-500/25 dark:text-emerald-400">
                        <BadgeCheck size={11} />
                        验收角色
                      </span>
                    )}
                    <span className="text-xs text-slate-400">
                      {r.member_count} 名成员 · {r.open_count} 个在办议题
                    </span>
                    <span className="flex-1" />
                    <button
                      className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-violet-500 dark:hover:bg-slate-800"
                      title="编辑角色"
                      onClick={() => startEdit(r)}
                    >
                      <Pencil size={15} />
                    </button>
                    <button
                      className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-500 dark:hover:bg-rose-500/10"
                      title={
                        r.member_count > 0 || r.open_count > 0
                          ? '有成员或在办议题的角色不能删除'
                          : '删除角色'
                      }
                      onClick={() => setDeleting(r)}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                )}
              </div>
            )
          })}
        </div>

        {/* 新增角色 */}
        <div className="rounded-xl border-2 border-dashed border-slate-200 p-3.5 dark:border-slate-700">
          <p className="mb-2.5 text-xs font-semibold text-slate-500 dark:text-slate-400">新增角色</p>
          <div className="mb-3 flex items-center gap-2">
            <input
              className="input-field flex-1 py-2"
              placeholder="角色名称，如：运营、数据分析"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              maxLength={20}
            />
            <button
              className="btn-primary px-3.5 py-2"
              disabled={busy || !newName.trim()}
              onClick={() =>
                run(
                  () =>
                    api.createRole({
                      name: newName.trim(),
                      color: newColor,
                      can_complete: newAccept,
                    }),
                  '角色已创建'
                )
                  .then(() => {
                    setNewName('')
                    setNewAccept(false)
                  })
                  .catch(() => {})
              }
            >
              <Plus size={15} />
              添加
            </button>
          </div>
          <div className="space-y-3">
            <ColorPicker value={newColor} onChange={setNewColor} />
            <AcceptToggle checked={newAccept} onChange={setNewAccept} />
          </div>
        </div>
      </Modal>

      {deleting && (
        <ConfirmDialog
          icon={<Trash2 size={20} />}
          iconCls="bg-rose-500/10 text-rose-500 ring-1 ring-rose-500/20"
          title={`删除角色「${deleting.name}」？`}
          message="删除后该队列从看板移除。有成员或在办议题的角色无法删除。"
          confirmText="确认删除"
          onConfirm={async () => {
            await run(() => api.deleteRole(deleting.key), '角色已删除')
          }}
          onClose={() => setDeleting(null)}
        />
      )}
    </>
  )
}
