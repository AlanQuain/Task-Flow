import { useState, type FormEvent } from 'react'
import { KeyRound, UserRoundCog, X } from 'lucide-react'
import { api } from '../api'
import { useAuth } from '../context/AuthContext'
import { useRoles } from '../context/RolesContext'
import { useToast } from '../context/ToastContext'
import { Modal, Spinner } from './ui'
import { displayName } from '../utils'

export default function PersonalCenter({ onClose }: { onClose: () => void }) {
  const { user, refreshUser } = useAuth()
  const { roles, meta, refresh: refreshRoles } = useRoles()
  const { toast } = useToast()

  const [name, setName] = useState(user?.display_name ?? '')
  const [role, setRole] = useState(user?.role ?? '')
  const [currentPwd, setCurrentPwd] = useState('')
  const [newPwd, setNewPwd] = useState('')
  const [saving, setSaving] = useState(false)

  if (!user) return null
  const myMeta = meta(user.role)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (newPwd && !currentPwd) {
      toast('error', '修改密码需要先输入当前密码')
      return
    }
    setSaving(true)
    try {
      await api.updateProfile({
        display_name: name.trim(),
        role,
        ...(newPwd ? { new_password: newPwd, current_password: currentPwd } : {}),
      })
      await refreshUser()
      refreshRoles()
      toast('success', '个人资料已更新')
      onClose()
    } catch (err) {
      toast('error', err instanceof Error ? err.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal onClose={onClose}>
      <div className="mb-5 flex items-center justify-between">
        <h3 className="flex items-center gap-2 text-lg font-bold">
          <UserRoundCog size={18} className="text-violet-500" />
          个人中心
        </h3>
        <button className="icon-btn h-8 w-8" onClick={onClose} title="关闭">
          <X size={16} />
        </button>
      </div>

      {/* 账号信息 */}
      <div className="mb-5 flex items-center gap-3.5 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-700 dark:bg-slate-800/40">
        <span
          className={`flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br text-lg font-bold text-white ${myMeta.avatar}`}
        >
          {displayName(user).slice(0, 1)}
        </span>
        <div className="min-w-0">
          <p className="font-bold">
            {displayName(user)}
            {user.is_admin && (
              <span className="ml-2 rounded-full bg-violet-500/10 px-2 py-0.5 text-[10px] font-bold text-violet-500 ring-1 ring-violet-500/25 dark:text-violet-300">
                超级管理员
              </span>
            )}
          </p>
          <p className="truncate text-xs text-slate-400">
            @{user.username} · {user.email}
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="mb-1.5 block text-xs font-semibold text-slate-500 dark:text-slate-400">
            显示名称（在看板、指派列表中展示）
          </label>
          <input
            className="input-field"
            placeholder={`留空则显示用户名 ${user.username}`}
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={50}
          />
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-semibold text-slate-500 dark:text-slate-400">
            我的角色（决定你的队列与可认领范围）
          </label>
          <div className="grid grid-cols-3 gap-2">
            {roles.map((r) => {
              const m = meta(r.key)
              const selected = role === r.key
              return (
                <button
                  key={r.key}
                  type="button"
                  onClick={() => setRole(r.key)}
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
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-700">
          <p className="mb-3 flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
            <KeyRound size={13} />
            修改密码（不需要修改请留空）
          </p>
          <div className="grid grid-cols-2 gap-3">
            <input
              className="input-field"
              type="password"
              placeholder="当前密码"
              value={currentPwd}
              onChange={(e) => setCurrentPwd(e.target.value)}
              autoComplete="current-password"
            />
            <input
              className="input-field"
              type="password"
              placeholder="新密码（至少 6 位）"
              value={newPwd}
              onChange={(e) => setNewPwd(e.target.value)}
              minLength={6}
              autoComplete="new-password"
            />
          </div>
        </div>

        <div className="flex justify-end gap-3 pt-1">
          <button type="button" className="btn-ghost" onClick={onClose}>
            取消
          </button>
          <button type="submit" className="btn-primary" disabled={saving}>
            {saving && <Spinner />}
            保存
          </button>
        </div>
      </form>
    </Modal>
  )
}
