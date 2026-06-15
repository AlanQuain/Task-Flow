import type {
  AdminProjectDetail,
  AdminStats,
  AdminUser,
  AdminUsersResponse,
  AppSettings,
  AuthResponse,
  Issue,
  IssueDetailT,
  IssuePayload,
  Milestone,
  NotificationsResponse,
  Project,
  RegisterResult,
  Role,
  RoleInfo,
  Stats,
  User,
  UserBrief,
} from './types'

const TOKEN_KEY = 'taskflow_token'
const RENEWED_TOKEN_HEADER = 'X-TaskFlow-Token'
export const API_BASE_URL_KEY = 'taskflow_api_base_url'
const DESKTOP_API_BASE_URL = 'http://127.0.0.1:8000'

function normalizeApiBaseUrl(value: string) {
  let url = value.trim()
  if (!url) return ''
  if (!/^https?:\/\//i.test(url)) {
    url = `http://${url}`
  }
  url = url.replace(/\/+$/, '')
  return url.replace(/\/api$/i, '')
}

function isDesktopClient() {
  return window.location.protocol === 'tauri:' || window.location.hostname === 'tauri.localhost'
}

function apiBaseUrl() {
  const runtime = localStorage.getItem(API_BASE_URL_KEY)?.trim()
  if (runtime) return normalizeApiBaseUrl(runtime)
  const configured = import.meta.env.VITE_API_BASE_URL?.trim()
  if (configured) return normalizeApiBaseUrl(configured)
  return isDesktopClient() ? DESKTOP_API_BASE_URL : ''
}

export function apiUrl(path: string) {
  if (/^https?:\/\//i.test(path)) return path
  const base = apiBaseUrl()
  if (!base) return path
  return `${base}${path.startsWith('/') ? path : `/${path}`}`
}

function normalizeServerUrl(url: string) {
  if (/^(https?:|data:|blob:)/i.test(url)) return url
  return apiUrl(url)
}

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY)
}

export function setToken(token: string) {
  localStorage.setItem(TOKEN_KEY, token)
}

export function clearToken() {
  localStorage.removeItem(TOKEN_KEY)
}

function applyRenewedToken(res: Response) {
  const token = res.headers.get(RENEWED_TOKEN_HEADER)
  if (token) setToken(token)
}

function extractDetail(body: unknown): string {
  if (body && typeof body === 'object' && 'detail' in body) {
    const detail = (body as { detail: unknown }).detail
    if (typeof detail === 'string') return detail
    if (Array.isArray(detail)) {
      const msgs = detail
        .map((d) => (d && typeof d === 'object' && 'msg' in d ? String(d.msg) : ''))
        .filter(Boolean)
      if (msgs.length) return msgs.join('；')
    }
  }
  return '请求失败，请稍后重试'
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  }
  const token = getToken()
  if (token) headers.Authorization = `Bearer ${token}`

  let res: Response
  try {
    res = await fetch(apiUrl(path), { ...options, headers })
  } catch {
    throw new Error('无法连接服务器，请确认后端已启动')
  }

  if (res.status === 401 && path !== '/api/auth/login') {
    clearToken()
    window.dispatchEvent(new CustomEvent('taskflow:auth-expired'))
    throw new Error('登录已失效，请重新登录')
  }
  applyRenewedToken(res)
  if (res.status === 204) return undefined as T

  const body = await res.json().catch(() => null)
  if (!res.ok) throw new Error(extractDetail(body))
  return body as T
}

export interface IssueQuery {
  status?: 'open' | 'closed' | 'all'
  role?: Role
  assignee_me?: boolean
  creator_me?: boolean
  participated?: boolean
}

export const api = {
  register(data: { username: string; email: string; password: string; role: Role }) {
    return request<RegisterResult>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(data),
    })
  },
  publicConfig() {
    return request<{ demo_mode: boolean; require_approval: boolean }>('/api/auth/public-config')
  },

  async uploadImage(file: File): Promise<{ url: string }> {
    const form = new FormData()
    form.append('file', file)
    const headers: Record<string, string> = {}
    const token = getToken()
    if (token) headers.Authorization = `Bearer ${token}`
    const res = await fetch(apiUrl('/api/uploads'), { method: 'POST', headers, body: form })
    applyRenewedToken(res)
    const body = await res.json().catch(() => null)
    if (!res.ok) throw new Error(extractDetail(body))
    return { url: normalizeServerUrl((body as { url: string }).url) }
  },
  login(account: string, password: string) {
    return request<AuthResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ account, password }),
    })
  },
  requestPasswordReset(email: string) {
    return request<{ message: string }>('/api/auth/password/forgot', {
      method: 'POST',
      body: JSON.stringify({ email }),
    })
  },
  resetPassword(token: string, new_password: string) {
    return request<{ message: string }>('/api/auth/password/reset', {
      method: 'POST',
      body: JSON.stringify({ token, new_password }),
    })
  },
  me() {
    return request<User>('/api/auth/me')
  },
  updateProfile(data: {
    display_name?: string
    role?: Role
    new_password?: string
    current_password?: string
  }) {
    return request<User>('/api/auth/profile', {
      method: 'PUT',
      body: JSON.stringify(data),
    })
  },
  users() {
    return request<UserBrief[]>('/api/users')
  },

  roles() {
    return request<RoleInfo[]>('/api/roles')
  },
  createRole(data: { name: string; color: string; can_complete?: boolean }) {
    return request<RoleInfo[]>('/api/roles', {
      method: 'POST',
      body: JSON.stringify(data),
    })
  },
  updateRole(key: string, data: { name?: string; color?: string; can_complete?: boolean }) {
    return request<RoleInfo[]>(`/api/roles/${key}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    })
  },
  deleteRole(key: string) {
    return request<RoleInfo[]>(`/api/roles/${key}`, { method: 'DELETE' })
  },

  milestones() {
    return request<Milestone[]>('/api/milestones')
  },  createMilestone(data: { title: string; description?: string; due_date: string }) {
    return request<Milestone[]>('/api/milestones', {
      method: 'POST',
      body: JSON.stringify(data),
    })
  },
  updateMilestone(
    id: number,
    data: { title?: string; description?: string; due_date?: string; status?: 'active' | 'closed' }
  ) {
    return request<Milestone[]>(`/api/milestones/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    })
  },
  deleteMilestone(id: number) {
    return request<Milestone[]>(`/api/milestones/${id}`, { method: 'DELETE' })
  },

  projects() {
    return request<Project[]>('/api/projects')
  },
  createProject(data: { name: string; color: string; description?: string }) {
    return request<Project[]>('/api/projects', {
      method: 'POST',
      body: JSON.stringify(data),
    })
  },
  updateProject(
    id: number,
    data: { name?: string; color?: string; description?: string; status?: 'active' | 'archived' }
  ) {
    return request<Project[]>(`/api/projects/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    })
  },
  deleteProject(id: number) {
    return request<Project[]>(`/api/projects/${id}`, { method: 'DELETE' })
  },

  listIssues(query: IssueQuery = {}) {
    const p = new URLSearchParams()
    p.set('status', query.status ?? 'open')
    if (query.role) p.set('role', query.role)
    if (query.assignee_me) p.set('assignee', 'me')
    if (query.creator_me) p.set('creator', 'me')
    if (query.participated) p.set('participated', '1')
    return request<Issue[]>(`/api/issues?${p.toString()}`)
  },
  issueDetail(id: number) {
    return request<IssueDetailT>(`/api/issues/${id}`)
  },
  createIssue(payload: IssuePayload) {
    return request<IssueDetailT>('/api/issues', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },
  updateIssue(id: number, payload: Partial<Omit<IssuePayload, 'role' | 'assignee_id'>>) {
    return request<IssueDetailT>(`/api/issues/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    })
  },  deleteIssue(id: number) {
    return request<void>(`/api/issues/${id}`, { method: 'DELETE' })
  },
  transferIssue(id: number, data: { role: Role; assignee_id: number | null; note: string }) {
    return request<IssueDetailT>(`/api/issues/${id}/transfer`, {
      method: 'POST',
      body: JSON.stringify(data),
    })
  },
  claimIssue(id: number) {
    return request<IssueDetailT>(`/api/issues/${id}/claim`, { method: 'POST' })
  },
  completeIssue(id: number, note = '') {
    return request<IssueDetailT>(`/api/issues/${id}/complete`, {
      method: 'POST',
      body: JSON.stringify({ note }),
    })
  },
  reopenIssue(id: number, data: { role: Role; assignee_id: number | null; note: string }) {
    return request<IssueDetailT>(`/api/issues/${id}/reopen`, {
      method: 'POST',
      body: JSON.stringify(data),
    })
  },
  commentIssue(id: number, content: string) {
    return request<IssueDetailT>(`/api/issues/${id}/comments`, {
      method: 'POST',
      body: JSON.stringify({ content }),
    })
  },
  moveIssue(id: number, index: number) {
    return request<Issue[]>(`/api/issues/${id}/move`, {
      method: 'POST',
      body: JSON.stringify({ index }),
    })
  },

  notifications() {
    return request<NotificationsResponse>('/api/notifications')
  },
  markNotificationsRead(ids: number[] | null) {
    return request<NotificationsResponse>('/api/notifications/read', {
      method: 'POST',
      body: JSON.stringify({ ids }),
    })
  },

  stats() {
    return request<Stats>('/api/stats')
  },
  adminStats() {
    return request<AdminStats>('/api/stats/admin')
  },
  adminProjectDetail(id: number) {
    return request<AdminProjectDetail>(`/api/stats/admin/project/${id}`)
  },

  adminUsers(query: {
    page?: number
    page_size?: number
    search?: string
    status?: 'active' | 'pending' | 'rejected' | ''
  } = {}) {
    const p = new URLSearchParams()
    p.set('page', String(query.page ?? 1))
    p.set('page_size', String(query.page_size ?? 20))
    if (query.search?.trim()) p.set('search', query.search.trim())
    if (query.status) p.set('status', query.status)
    return request<AdminUsersResponse>(`/api/admin/users?${p.toString()}`)
  },
  createAdminUser(data: {
    username: string
    email: string
    password: string
    display_name?: string
    role: Role
    is_admin: boolean
    status: 'active' | 'pending' | 'rejected'
  }) {
    return request<AdminUser>('/api/admin/users', {
      method: 'POST',
      body: JSON.stringify(data),
    })
  },
  updateAdminUser(
    id: number,
    data: {
      username?: string
      email?: string
      display_name?: string
      role?: Role
      is_admin?: boolean
      status?: 'active' | 'pending' | 'rejected'
    }
  ) {
    return request<AdminUser>(`/api/admin/users/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    })
  },
  resetAdminUserPassword(id: number, new_password: string) {
    return request<{ message: string }>(`/api/admin/users/${id}/reset-password`, {
      method: 'POST',
      body: JSON.stringify({ new_password }),
    })
  },
  approveUser(id: number) {
    return request<AdminUser>(`/api/admin/users/${id}/approve`, { method: 'POST' })
  },
  rejectUser(id: number) {
    return request<AdminUser>(`/api/admin/users/${id}/reject`, { method: 'POST' })
  },
  deleteUser(id: number) {
    return request<void>(`/api/admin/users/${id}`, { method: 'DELETE' })
  },
  adminSettings() {
    return request<AppSettings>('/api/admin/settings')
  },
  updateAdminSettings(data: AppSettings) {
    return request<AppSettings>('/api/admin/settings', {
      method: 'PUT',
      body: JSON.stringify(data),
    })
  },
}
