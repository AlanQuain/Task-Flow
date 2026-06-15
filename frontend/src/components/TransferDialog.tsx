import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { ArrowRight, UserRound, X } from 'lucide-react'
import { api } from '../api'
import { useAuth } from '../context/AuthContext'
import { useRoles } from '../context/RolesContext'
import { useToast } from '../context/ToastContext'
import type { Issue, Role, UserBrief } from '../types'
import { memberOptionLabel, Modal, RoleChip, Spinner } from './ui'
import { createIssueRoleOptions, transferIssueRoleOptions } from '../utils/issuePermissions'
import { FancySelect } from './Select'

interface Props {
  issue: Issue
  /** 拖拽投递时预选的目标角色 */
  presetRole?: Role | null
  /** reopen = 重新打开已完结议题 */
  mode?: 'transfer' | 'reopen'
  onClose: () => void
  onDone: () => void
}

export default function TransferDialog({ issue, presetRole, mode = 'transfer', onClose, onDone }: Props) {
  const { toast } = useToast()
  const { user } = useAuth()
  const { roles, meta } = useRoles()
  const isReopen = mode === 'reopen'
  const [toRole, setToRole] = useState<Role | null>(presetRole ?? null)
  const [assigneeId, setAssigneeId] = useState<number | null>(null)
  const [note, setNote] = useState('')
  const [members, setMembers] = useState<UserBrief[]>([])
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    api.users().then(setMembers).catch(() => {})
  }, [])

  const roleMembers = useMemo(
    () => (toRole ? members.filter((m) => m.role === toRole) : []),
    [members, toRole]
  )
  const roleOptions = useMemo(
    () =>
      isReopen
        ? createIssueRoleOptions(user, roles)
        : transferIssueRoleOptions(user, roles, issue),
    [isReopen, issue, roles, user]
  )

  useEffect(() => {
    if (roleOptions.length === 0) {
      setToRole(null)
      setAssigneeId(null)
      return
    }
    if (toRole && roleOptions.some((role) => role.key === toRole)) return
    setToRole(presetRole && roleOptions.some((role) => role.key === presetRole) ? presetRole : roleOptions[0].key)
    setAssigneeId(null)
  }, [presetRole, roleOptions, toRole])

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!toRole) return
    setSaving(true)
    try {
      if (isReopen) {
        await api.reopenIssue(issue.id, { role: toRole, assignee_id: assigneeId, note: note.trim() })
        toast('success', `议题已重新打开并流转到「${meta(toRole).name}」`)
      } else {
        await api.transferIssue(issue.id, { role: toRole, assignee_id: assigneeId, note: note.trim() })
        toast('success', `议题已流转到「${meta(toRole).name}」`)
      }
      onDone()
      onClose()
    } catch (err) {
      toast('error', err instanceof Error ? err.message : '流转失败')
      setSaving(false)
    }
  }

  return (
    <Modal onClose={onClose}>
      <div className="mb-1 flex items-center justify-between">
        <h3 className="text-lg font-bold">{isReopen ? '重新打开议题' : '流转议题'}</h3>
        <button className="icon-btn h-8 w-8" onClick={onClose} title="关闭">
          <X size={16} />
        </button>
      </div>
      <p className="mb-5 truncate text-sm text-slate-500 dark:text-slate-400">「{issue.title}」</p>

      <div className="mb-5 flex items-center justify-center gap-3 rounded-xl border border-slate-200 bg-slate-50/70 py-3 dark:border-slate-700 dark:bg-slate-800/40">
        <RoleChip role={issue.current_role} />
        <ArrowRight size={16} className="text-slate-400" />
        {toRole ? (
          <RoleChip role={toRole} />
        ) : (
          <span className="rounded-full border border-dashed border-slate-300 px-2 py-0.5 text-[11px] font-medium text-slate-400 dark:border-slate-600">
            选择目标角色
          </span>
        )}
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="mb-1.5 block text-xs font-semibold text-slate-500 dark:text-slate-400">
            流转到 <span className="text-rose-500">*</span>
          </label>
          <div className="grid grid-cols-3 gap-2">
            {roleOptions.map((r) => {
              const m = meta(r.key)
              const selected = toRole === r.key
              return (
                <button
                  key={r.key}
                  type="button"
                  onClick={() => {
                    setToRole(r.key)
                    setAssigneeId(null)
                  }}
                  className={`flex items-center justify-center gap-1.5 rounded-xl border py-2 text-sm font-medium transition ${
                    selected
                      ? `${m.chip} border-transparent`
                      : 'border-slate-200 text-slate-500 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800'
                  }`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${m.dot}`} />
                  {r.name}
                </button>
              )
            })}
            {roleOptions.length === 0 && (
              <div className="col-span-3 rounded-xl border border-dashed border-slate-300 px-3 py-4 text-center text-sm text-slate-400 dark:border-slate-600">
                当前角色无可用流转目标
              </div>
            )}
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-semibold text-slate-500 dark:text-slate-400">
            指派负责人（可留空，由对方认领）
          </label>
          <FancySelect
            value={assigneeId === null ? '' : String(assigneeId)}
            onChange={(v) => setAssigneeId(v === '' ? null : Number(v))}
            className="w-full"
            minWidth={240}
            disabled={!toRole}
            searchable
            searchPlaceholder="搜索负责人姓名或用户名"
            options={[
              {
                value: '',
                label: '待认领',
                icon: <UserRound size={14} className="text-slate-400" />,
                hint: '不指定',
              },
              ...roleMembers.map((m) => ({
                value: String(m.id),
                label: memberOptionLabel(m),
                searchText: `${m.display_name} ${m.username}`,
                icon: (
                  <span className="flex h-5 w-5 items-center justify-center rounded-md bg-gradient-to-br from-violet-500 to-sky-500 text-[10px] font-bold text-white">
                    {memberOptionLabel(m).slice(0, 1)}
                  </span>
                ),
              })),
            ]}
          />
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-semibold text-slate-500 dark:text-slate-400">
            交接说明
          </label>
          <textarea
            className="input-field resize-none"
            rows={3}
            placeholder="给下一个环节的同事说点什么…（已完成内容、注意事项、相关链接）"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={1000}
          />
        </div>

        <div className="flex justify-end gap-3 pt-1">
          <button type="button" className="btn-ghost" onClick={onClose}>
            取消
          </button>
          <button type="submit" className="btn-primary" disabled={saving || !toRole}>
            {saving && <Spinner />}
            {isReopen ? '重新打开并流转' : '确认流转'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
