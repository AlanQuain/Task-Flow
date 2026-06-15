import { useCallback, useEffect, useState, type FormEvent } from 'react'
import {
  Check,
  ChevronLeft,
  ChevronRight,
  FilterX,
  KeyRound,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserX,
  Users,
  X,
} from 'lucide-react'
import { api } from '../api'
import { useAuth } from '../context/AuthContext'
import { useRoles } from '../context/RolesContext'
import { useToast } from '../context/ToastContext'
import type { AdminUser } from '../types'
import ConfirmDialog from './ConfirmDialog'
import { Modal, RoleChip, Spinner } from './ui'
import { displayName } from '../utils'

const STATUS_META: Record<string, { label: string; cls: string }> = {
  active: { label: '正常', cls: 'bg-emerald-500/10 text-emerald-600 ring-emerald-500/25 dark:text-emerald-400' },
  pending: { label: '待审批', cls: 'bg-amber-500/10 text-amber-600 ring-amber-500/25 dark:text-amber-400' },
  rejected: { label: '已停用', cls: 'bg-rose-500/10 text-rose-600 ring-rose-500/25 dark:text-rose-400' },
}

type UserFormState = {
  id?: number
  username: string
  email: string
  display_name: string
  role: string
  status: 'active' | 'pending' | 'rejected'
  is_admin: boolean
  password: string
}

const emptyUserForm: UserFormState = {
  username: '',
  email: '',
  display_name: '',
  role: '',
  status: 'active',
  is_admin: false,
  password: '',
}

const USER_PAGE_SIZE = 20

export default function SystemSettings({ onClose }: { onClose: () => void }) {
  const { user } = useAuth()
  const { roles } = useRoles()
  const { toast } = useToast()
  const [requireApproval, setRequireApproval] = useState(false)
  const [users, setUsers] = useState<AdminUser[]>([])
  const [userTotal, setUserTotal] = useState(0)
  const [pendingCount, setPendingCount] = useState(0)
  const [userPage, setUserPage] = useState(1)
  const [userSearch, setUserSearch] = useState('')
  const [searchDraft, setSearchDraft] = useState('')
  const [statusFilter, setStatusFilter] = useState<UserFormState['status'] | ''>('')
  const [loading, setLoading] = useState(true)
  const [usersLoading, setUsersLoading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [deleting, setDeleting] = useState<AdminUser | null>(null)
  const [userForm, setUserForm] = useState<UserFormState | null>(null)
  const [resetting, setResetting] = useState<AdminUser | null>(null)
  const [resetPwd, setResetPwd] = useState('')

  const loadUsers = useCallback(
    async (page = userPage) => {
      setUsersLoading(true)
      try {
        const res = await api.adminUsers({
          page,
          page_size: USER_PAGE_SIZE,
          search: userSearch,
          status: statusFilter,
        })
        setUsers(res.items)
        setUserTotal(res.total)
        setUserPage(res.page)
        setPendingCount(res.pending_count)
      } catch (err) {
        toast('error', err instanceof Error ? err.message : '加载成员失败')
      } finally {
        setUsersLoading(false)
      }
    },
    [statusFilter, toast, userPage, userSearch]
  )

  async function loadSettings() {
    try {
      const s = await api.adminSettings()
      setRequireApproval(s.require_approval)
    } catch (err) {
      toast('error', err instanceof Error ? err.message : '加载失败')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadSettings()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    loadUsers(userPage).finally(() => setLoading(false))
  }, [loadUsers, userPage])

  async function toggleApproval(v: boolean) {
    setBusy(true)
    try {
      const s = await api.updateAdminSettings({ require_approval: v })
      setRequireApproval(s.require_approval)
      toast('success', v ? '已开启注册审批' : '已关闭注册审批，注册即可登录')
    } catch (err) {
      toast('error', err instanceof Error ? err.message : '操作失败')
    } finally {
      setBusy(false)
    }
  }

  async function act(fn: () => Promise<unknown>, ok: string) {
    setBusy(true)
    try {
      await fn()
      const nextPage = users.length === 1 && userPage > 1 ? userPage - 1 : userPage
      await loadUsers(nextPage)
      toast('success', ok)
    } catch (err) {
      toast('error', err instanceof Error ? err.message : '操作失败')
    } finally {
      setBusy(false)
    }
  }

  function openCreate() {
    setUserForm({ ...emptyUserForm, role: roles[0]?.key ?? 'frontend' })
  }

  function openEdit(u: AdminUser) {
    setUserForm({
      id: u.id,
      username: u.username,
      email: u.email,
      display_name: u.display_name,
      role: u.role,
      status: u.status,
      is_admin: u.is_admin,
      password: '',
    })
  }

  async function saveUserForm(e: FormEvent) {
    e.preventDefault()
    if (!userForm) return
    setBusy(true)
    try {
      if (userForm.id) {
        await api.updateAdminUser(userForm.id, {
          username: userForm.username.trim(),
          email: userForm.email.trim(),
          display_name: userForm.display_name.trim(),
          role: userForm.role,
          status: userForm.status,
          is_admin: userForm.is_admin,
        })
        toast('success', '成员信息已更新')
      } else {
        await api.createAdminUser({
          username: userForm.username.trim(),
          email: userForm.email.trim(),
          display_name: userForm.display_name.trim(),
          role: userForm.role,
          status: userForm.is_admin ? 'active' : userForm.status,
          is_admin: userForm.is_admin,
          password: userForm.password,
        })
        toast('success', '成员已创建')
      }
      setUserForm(null)
      await loadUsers(userForm.id ? userPage : 1)
      if (!userForm.id) setUserPage(1)
    } catch (err) {
      toast('error', err instanceof Error ? err.message : '保存失败')
    } finally {
      setBusy(false)
    }
  }

  async function submitResetPassword(e: FormEvent) {
    e.preventDefault()
    if (!resetting) return
    setBusy(true)
    try {
      await api.resetAdminUserPassword(resetting.id, resetPwd)
      toast('success', `已重置 ${displayName(resetting)} 的密码`)
      setResetting(null)
      setResetPwd('')
    } catch (err) {
      toast('error', err instanceof Error ? err.message : '重置失败')
    } finally {
      setBusy(false)
    }
  }

  const totalPages = Math.max(1, Math.ceil(userTotal / USER_PAGE_SIZE))
  const pageStart = userTotal === 0 ? 0 : (userPage - 1) * USER_PAGE_SIZE + 1
  const pageEnd = Math.min(userTotal, userPage * USER_PAGE_SIZE)

  function applyUserSearch(e?: FormEvent) {
    e?.preventDefault()
    setUserSearch(searchDraft.trim())
    setUserPage(1)
  }

  function clearUserFilters() {
    setSearchDraft('')
    setUserSearch('')
    setStatusFilter('')
    setUserPage(1)
  }

  return (
    <>
      <Modal onClose={onClose} width="max-w-2xl">
        <div className="mb-1 flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-lg font-bold">
            <ShieldCheck size={18} className="text-violet-500" />
            系统设置
          </h3>
          <button className="icon-btn h-8 w-8" onClick={onClose} title="关闭">
            <X size={16} />
          </button>
        </div>
        <p className="mb-5 text-sm text-slate-500 dark:text-slate-400">
          注册审批开关与成员管理（仅超级管理员）
        </p>

        {/* 注册审批开关 */}
        <div className="mb-5 flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-700 dark:bg-slate-800/40">
          <div className="mr-auto">
            <p className="text-sm font-bold">注册需管理员审批</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              开启后，新注册账号为「待审批」，须管理员通过后才能登录；关闭则注册即可登录使用
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={requireApproval}
            disabled={busy}
            onClick={() => toggleApproval(!requireApproval)}
            className={`relative h-6 w-11 shrink-0 rounded-full transition disabled:opacity-50 ${
              requireApproval ? 'bg-violet-600' : 'bg-slate-300 dark:bg-slate-600'
            }`}
          >
            <span
              className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${
                requireApproval ? 'left-[22px]' : 'left-0.5'
              }`}
            />
          </button>
        </div>

        {/* 成员管理 */}
        <div className="mb-2 flex items-center gap-2">
          <div className="mr-auto flex items-center gap-1.5 text-sm font-bold">
            <Users size={15} className="text-violet-500" />
            成员管理
            {pendingCount > 0 && (
              <span className="rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-600 ring-1 ring-amber-500/30 dark:text-amber-400">
                {pendingCount} 待审批
              </span>
            )}
          </div>
          <button className="btn-ghost px-3 py-1.5 text-xs" onClick={openCreate} disabled={busy}>
            <Plus size={14} />
            新建成员
          </button>
        </div>

        <form onSubmit={applyUserSearch} className="mb-3 flex flex-wrap items-center gap-2">
          <div className="relative min-w-[220px] flex-1">
            <Search
              size={14}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              className="input-field py-2 pl-9"
              placeholder="搜索姓名、用户名、邮箱"
              value={searchDraft}
              onChange={(e) => setSearchDraft(e.target.value)}
            />
          </div>
          <select
            className="select-field py-2 text-sm"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as typeof statusFilter)
              setUserPage(1)
            }}
          >
            <option value="">全部状态</option>
            <option value="pending">待审批</option>
            <option value="active">正常</option>
            <option value="rejected">已停用</option>
          </select>
          <button type="submit" className="btn-ghost px-3 py-2 text-xs" disabled={usersLoading}>
            <Search size={14} />
            查询
          </button>
          {(userSearch || statusFilter) && (
            <button type="button" className="btn-ghost px-3 py-2 text-xs" onClick={clearUserFilters}>
              <FilterX size={14} />
              清空
            </button>
          )}
        </form>

        {loading ? (
          <div className="flex h-32 items-center justify-center">
            <Spinner />
          </div>
        ) : (
          <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700">
            <div className="max-h-[42vh] overflow-y-auto">
              <table className="w-full text-sm">
              <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-slate-800/80">
                <tr className="text-left text-xs text-slate-400">
                  <th className="px-3 py-2 font-semibold">成员</th>
                  <th className="px-2 py-2 font-semibold">角色</th>
                  <th className="px-2 py-2 font-semibold">状态</th>
                  <th className="px-2 py-2 text-right font-semibold">操作</th>
                </tr>
              </thead>
              <tbody>
                {usersLoading && (
                  <tr>
                    <td colSpan={4} className="px-3 py-8 text-center text-slate-400">
                      <span className="inline-flex items-center gap-2">
                        <Spinner />
                        正在加载成员
                      </span>
                    </td>
                  </tr>
                )}
                {!usersLoading && users.length === 0 && (
                  <tr>
                    <td colSpan={4} className="px-3 py-10 text-center text-sm text-slate-400">
                      没有找到匹配的成员
                    </td>
                  </tr>
                )}
                {!usersLoading && users.map((u) => {
                  const sm = STATUS_META[u.status] ?? STATUS_META.active
                  const self = u.id === user?.id
                  return (
                    <tr
                      key={u.id}
                      className={`border-t border-slate-100 dark:border-slate-800/60 ${
                        u.status === 'pending' ? 'bg-amber-500/[0.04]' : ''
                      }`}
                    >
                      <td className="px-3 py-2.5">
                        <span className="font-medium">{displayName(u)}</span>
                        {u.is_admin && (
                          <span className="ml-1.5 rounded-full bg-violet-500/10 px-1.5 py-0.5 text-[10px] font-bold text-violet-500 ring-1 ring-violet-500/25 dark:text-violet-300">
                            管理员
                          </span>
                        )}
                        <span className="block text-[11px] text-slate-400">@{u.username} · {u.email}</span>
                      </td>
                      <td className="px-2 py-2.5">
                        <RoleChip role={u.role} size="sm" />
                      </td>
                      <td className="px-2 py-2.5">
                        <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ring-1 ${sm.cls}`}>
                          {sm.label}
                        </span>
                      </td>
                      <td className="px-2 py-2.5">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-violet-50 hover:text-violet-500 dark:hover:bg-violet-500/10"
                            title="编辑成员资料"
                            disabled={busy}
                            onClick={() => openEdit(u)}
                          >
                            <Pencil size={15} />
                          </button>
                          <button
                            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-sky-50 hover:text-sky-500 dark:hover:bg-sky-500/10"
                            title="重置密码"
                            disabled={busy}
                            onClick={() => {
                              setResetting(u)
                              setResetPwd('')
                            }}
                          >
                            <KeyRound size={15} />
                          </button>
                          {u.status === 'pending' && (
                            <button
                              className="rounded-lg p-1.5 text-slate-400 transition hover:bg-emerald-50 hover:text-emerald-500 dark:hover:bg-emerald-500/10"
                              title="通过审批"
                              disabled={busy}
                              onClick={() => act(() => api.approveUser(u.id), `已通过 ${displayName(u)}`)}
                            >
                              <UserCheck size={15} />
                            </button>
                          )}
                          {u.status === 'active' && !u.is_admin && !self && (
                            <button
                              className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-500 dark:hover:bg-rose-500/10"
                              title="停用账号"
                              disabled={busy}
                              onClick={() => act(() => api.rejectUser(u.id), `已停用 ${displayName(u)}`)}
                            >
                              <UserX size={15} />
                            </button>
                          )}
                          {u.status === 'rejected' && (
                            <button
                              className="rounded-lg p-1.5 text-slate-400 transition hover:bg-emerald-50 hover:text-emerald-500 dark:hover:bg-emerald-500/10"
                              title="恢复账号"
                              disabled={busy}
                              onClick={() => act(() => api.approveUser(u.id), `已恢复 ${displayName(u)}`)}
                            >
                              <Check size={15} />
                            </button>
                          )}
                          {!u.is_admin && !self && (
                            <button
                              className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-500 dark:hover:bg-rose-500/10"
                              title="删除账号"
                              disabled={busy}
                              onClick={() => setDeleting(u)}
                            >
                              <Trash2 size={15} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            </div>
            <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 bg-slate-50/70 px-3 py-2 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-400">
              <span className="mr-auto">
                共 {userTotal} 人
                {userTotal > 0 && ` · 当前 ${pageStart}-${pageEnd}`}
              </span>
              <button
                className="btn-ghost px-2.5 py-1.5 text-xs"
                disabled={usersLoading || userPage <= 1}
                onClick={() => setUserPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft size={14} />
                上一页
              </button>
              <span className="rounded-lg bg-white px-2 py-1 font-semibold tabular-nums ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-700">
                {userPage} / {totalPages}
              </span>
              <button
                className="btn-ghost px-2.5 py-1.5 text-xs"
                disabled={usersLoading || userPage >= totalPages}
                onClick={() => setUserPage((p) => Math.min(totalPages, p + 1))}
              >
                下一页
                <ChevronRight size={14} />
              </button>
            </div>
          </div>
        )}
      </Modal>

      {userForm && (
        <Modal onClose={() => setUserForm(null)} width="max-w-lg">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-lg font-bold">
              <UserCheck size={18} className="text-violet-500" />
              {userForm.id ? '编辑成员' : '新建成员'}
            </h3>
            <button className="icon-btn h-8 w-8" onClick={() => setUserForm(null)} title="关闭">
              <X size={16} />
            </button>
          </div>
          <form onSubmit={saveUserForm} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-500 dark:text-slate-400">
                  用户名
                </label>
                <input
                  className="input-field"
                  value={userForm.username}
                  onChange={(e) => setUserForm({ ...userForm, username: e.target.value })}
                  required
                  minLength={2}
                  maxLength={50}
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-500 dark:text-slate-400">
                  昵称
                </label>
                <input
                  className="input-field"
                  value={userForm.display_name}
                  onChange={(e) => setUserForm({ ...userForm, display_name: e.target.value })}
                  maxLength={50}
                />
              </div>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-500 dark:text-slate-400">
                邮箱
              </label>
              <input
                className="input-field"
                type="email"
                value={userForm.email}
                onChange={(e) => setUserForm({ ...userForm, email: e.target.value })}
                required
              />
            </div>
            {!userForm.id && (
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-500 dark:text-slate-400">
                  初始密码
                </label>
                <input
                  className="input-field"
                  type="password"
                  value={userForm.password}
                  onChange={(e) => setUserForm({ ...userForm, password: e.target.value })}
                  required
                  minLength={6}
                  maxLength={128}
                />
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-500 dark:text-slate-400">
                  角色
                </label>
                <select
                  className="select-field w-full"
                  value={userForm.role}
                  onChange={(e) => setUserForm({ ...userForm, role: e.target.value })}
                >
                  {roles.map((r) => (
                    <option key={r.key} value={r.key}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-500 dark:text-slate-400">
                  状态
                </label>
                <select
                  className="select-field w-full"
                  value={userForm.is_admin ? 'active' : userForm.status}
                  disabled={userForm.is_admin}
                  onChange={(e) =>
                    setUserForm({
                      ...userForm,
                      status: e.target.value as UserFormState['status'],
                    })
                  }
                >
                  <option value="active">正常</option>
                  <option value="pending">待审批</option>
                  <option value="rejected">已停用</option>
                </select>
              </div>
            </div>
            <label className="flex items-center gap-2 rounded-xl border border-violet-500/20 bg-violet-500/5 px-3 py-2 text-sm font-semibold text-violet-600 dark:text-violet-300">
              <input
                type="checkbox"
                checked={userForm.is_admin}
                onChange={(e) =>
                  setUserForm({
                    ...userForm,
                    is_admin: e.target.checked,
                    status: e.target.checked ? 'active' : userForm.status,
                  })
                }
              />
              超级管理员
            </label>
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" className="btn-ghost" onClick={() => setUserForm(null)}>
                取消
              </button>
              <button type="submit" className="btn-primary" disabled={busy}>
                保存
              </button>
            </div>
          </form>
        </Modal>
      )}

      {resetting && (
        <Modal onClose={() => setResetting(null)} width="max-w-sm">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-lg font-bold">
              <KeyRound size={18} className="text-violet-500" />
              重置密码
            </h3>
            <button className="icon-btn h-8 w-8" onClick={() => setResetting(null)} title="关闭">
              <X size={16} />
            </button>
          </div>
          <p className="mb-4 text-sm text-slate-500 dark:text-slate-400">
            为「{displayName(resetting)}」设置新密码。
          </p>
          <form onSubmit={submitResetPassword} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-500 dark:text-slate-400">
                新密码
              </label>
              <input
                className="input-field"
                type="password"
                value={resetPwd}
                onChange={(e) => setResetPwd(e.target.value)}
                required
                minLength={6}
                maxLength={128}
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" className="btn-ghost" onClick={() => setResetting(null)}>
                取消
              </button>
              <button type="submit" className="btn-primary" disabled={busy}>
                确认重置
              </button>
            </div>
          </form>
        </Modal>
      )}

      {deleting && (
        <ConfirmDialog
          icon={<Trash2 size={20} />}
          iconCls="bg-rose-500/10 text-rose-500 ring-1 ring-rose-500/20"
          title={`删除成员「${displayName(deleting)}」？`}
          message="该账号将被永久删除。若其创建过议题则无法删除，可改用「停用」。"
          confirmText="确认删除"
          onConfirm={async () => {
            await act(() => api.deleteUser(deleting.id), '成员已删除')
          }}
          onClose={() => setDeleting(null)}
        />
      )}
    </>
  )
}
