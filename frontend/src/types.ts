export type Role = string
export type Priority = 'low' | 'medium' | 'high' | 'urgent'
export type IssueStatus = 'open' | 'closed'

export interface RoleInfo {
  id: number
  key: string
  name: string
  color: string
  can_complete: boolean
  position: number
  member_count: number
  open_count: number
}

export interface User {
  id: number
  username: string
  email: string
  display_name: string
  role: Role
  is_admin: boolean
  status: string
}

export interface AdminUser {
  id: number
  username: string
  email: string
  display_name: string
  role: Role
  is_admin: boolean
  status: 'active' | 'pending' | 'rejected'
  created_at: string
}

export interface AdminUsersResponse {
  items: AdminUser[]
  total: number
  page: number
  page_size: number
  pending_count: number
}

export interface RegisterResult {
  pending: boolean
  message: string
  access_token: string | null
  token_type: string
  user: User | null
}

export interface AppSettings {
  require_approval: boolean
}

export interface UserBrief {
  id: number
  username: string
  display_name: string
  role: Role
}

export interface AuthResponse {
  access_token: string
  token_type: string
  user: User
}

export interface ProjectBrief {
  id: number
  name: string
  color: string
  status: 'active' | 'archived'
}

export interface Project extends ProjectBrief {
  description: string
  created_at: string
  total: number
  open: number
  closed: number
}

export interface MilestoneBrief {
  id: number
  title: string
  due_date: string
  status: 'active' | 'closed'
}

export interface Milestone extends MilestoneBrief {
  description: string
  created_at: string
  total: number
  closed: number
}

export interface Issue {
  id: number
  title: string
  description: string
  priority: Priority
  tags: string[]
  status: IssueStatus
  current_role: Role
  position: number
  due_date: string | null
  start_date: string | null
  created_at: string
  completed_at: string | null
  creator: UserBrief
  assignee: UserBrief | null
  milestone: MilestoneBrief | null
  project: ProjectBrief | null
}

export type EventAction =
  | 'created'
  | 'transferred'
  | 'assigned'
  | 'claimed'
  | 'completed'
  | 'reopened'
  | 'commented'

export interface FlowEvent {
  id: number
  action: EventAction
  note: string
  from_role: Role | null
  to_role: Role | null
  actor: UserBrief
  target_user: UserBrief | null
  created_at: string
}

export interface IssueDetailT extends Issue {
  events: FlowEvent[]
}

export interface NotificationItem {
  id: number
  type: string
  message: string
  read: boolean
  issue_id: number | null
  created_at: string
}

export interface NotificationsResponse {
  unread: number
  items: NotificationItem[]
}

export interface PriorityCount {
  priority: Priority
  count: number
}

export interface RoleCount {
  role: Role
  name: string
  color: string
  count: number
}

export interface ProjectCount {
  project: string
  name: string
  color: string
  count: number
}

export interface TrendPoint {
  date: string
  completed: number
  created: number
}

export interface Stats {
  total: number
  open: number
  closed: number
  completion_rate: number
  overdue: number
  due_today: number
  priority_distribution: PriorityCount[]
  role_distribution: RoleCount[]
  project_distribution: ProjectCount[]
  daily_trend: TrendPoint[]
}

export interface AdminProjectStat {
  id: number
  name: string
  color: string
  status: string
  total: number
  open: number
  closed: number
  overdue: number
  participants: number
  total_days: number
  avg_days: number
}

export interface AdminMemberStat {
  id: number
  name: string
  role: string
  assigned: number
  participated: number
  closed: number
  overdue: number
  work_days: number
  work_hours: number
}

export interface AdminProjectDetail {
  id: number
  name: string
  color: string
  status: string
  total: number
  open: number
  closed: number
  overdue: number
  overdue_rate: number
  avg_overdue_days: number
  total_days: number
  avg_days: number
  participants: number
  members: AdminMemberStat[]
}

export interface AdminMilestoneStat {
  title: string
  status: string
  total: number
  closed: number
  total_days: number
  avg_days: number
}

export interface AdminTagStat {
  tag: string
  count: number
  total_days: number
  avg_days: number
}

export interface AdminStats {
  members: number
  active_projects: number
  avg_cycle_days: number
  total_invested_days: number
  projects: AdminProjectStat[]
  milestones: AdminMilestoneStat[]
  tags: AdminTagStat[]
}

export interface IssuePayload {
  title: string
  description: string
  priority: Priority
  tags: string[]
  due_date: string | null
  start_date: string | null
  role: Role
  assignee_id: number | null
  milestone_id: number | null
  project_id: number | null
}

/** GitLab 式 Scoped Labels 预设：scope::value，贴合团队研发流转标准 */
export const LABEL_PRESETS: { scope: string; values: string[] }[] = [
  { scope: '类型', values: ['需求', '缺陷', '优化', '技术债', '文档', '安全', '体验', '重构', '调研'] },
  { scope: '严重度', values: ['S1-阻断', 'S2-严重', 'S3-一般', 'S4-轻微'] },
  { scope: '模块', values: ['登录鉴权', '看板', '消息通知', '数据报表', '权限', '搜索', '设置', '基础组件'] },
  { scope: '验证', values: ['待验证', '已自测', '已联调', '已回归', '已验收', '验证不通过'] },
  { scope: '来源', values: ['线上问题', '客户反馈', '内部发现', '评审产出', '竞品分析', '数据分析', '合规要求'] },
  { scope: '平台', values: ['Web', '移动端', '小程序', '桌面端', '服务端', '算法侧', '数据侧', '基础设施'] },
]

/** Scoped 标签双色配色（左深右浅），自由标签走默认紫色 */
export const SCOPE_STYLES: Record<string, { solid: string; soft: string; ring: string }> = {
  类型: { solid: 'bg-violet-500 text-white', soft: 'bg-violet-500/10 text-violet-600 dark:text-violet-300', ring: 'ring-violet-500/30' },
  严重度: { solid: 'bg-rose-500 text-white', soft: 'bg-rose-500/10 text-rose-600 dark:text-rose-300', ring: 'ring-rose-500/30' },
  模块: { solid: 'bg-amber-500 text-white', soft: 'bg-amber-500/10 text-amber-600 dark:text-amber-300', ring: 'ring-amber-500/30' },
  验证: { solid: 'bg-teal-500 text-white', soft: 'bg-teal-500/10 text-teal-600 dark:text-teal-300', ring: 'ring-teal-500/30' },
  来源: { solid: 'bg-sky-500 text-white', soft: 'bg-sky-500/10 text-sky-600 dark:text-sky-300', ring: 'ring-sky-500/30' },
  平台: { solid: 'bg-emerald-500 text-white', soft: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-300', ring: 'ring-emerald-500/30' },
}

export const FALLBACK_SCOPE_STYLE = {
  solid: 'bg-slate-500 text-white',
  soft: 'bg-slate-500/10 text-slate-600 dark:text-slate-300',
  ring: 'ring-slate-500/30',
}

/** 角色颜色主题（与后端 VALID_ROLE_COLORS 对应，类名必须为字面量供 Tailwind 扫描） */
export interface ColorTheme {
  dot: string
  chip: string
  bar: string
  avatar: string
  swatch: string
  hex: string
}

export const COLOR_THEMES: Record<string, ColorTheme> = {
  orange: {
    dot: 'bg-orange-500',
    chip: 'bg-orange-500/10 text-orange-600 ring-1 ring-orange-500/25 dark:text-orange-400',
    bar: 'from-orange-500 to-amber-400',
    avatar: 'from-orange-500 to-amber-400',
    swatch: 'bg-orange-500',
    hex: '#f97316',
  },
  amber: {
    dot: 'bg-amber-500',
    chip: 'bg-amber-500/10 text-amber-600 ring-1 ring-amber-500/25 dark:text-amber-400',
    bar: 'from-amber-500 to-yellow-400',
    avatar: 'from-amber-500 to-yellow-400',
    swatch: 'bg-amber-500',
    hex: '#f59e0b',
  },
  lime: {
    dot: 'bg-lime-500',
    chip: 'bg-lime-500/10 text-lime-600 ring-1 ring-lime-500/25 dark:text-lime-400',
    bar: 'from-lime-500 to-green-400',
    avatar: 'from-lime-500 to-green-400',
    swatch: 'bg-lime-500',
    hex: '#84cc16',
  },
  emerald: {
    dot: 'bg-emerald-500',
    chip: 'bg-emerald-500/10 text-emerald-600 ring-1 ring-emerald-500/25 dark:text-emerald-400',
    bar: 'from-emerald-500 to-teal-400',
    avatar: 'from-emerald-500 to-teal-400',
    swatch: 'bg-emerald-500',
    hex: '#10b981',
  },
  teal: {
    dot: 'bg-teal-500',
    chip: 'bg-teal-500/10 text-teal-600 ring-1 ring-teal-500/25 dark:text-teal-400',
    bar: 'from-teal-500 to-cyan-400',
    avatar: 'from-teal-500 to-cyan-400',
    swatch: 'bg-teal-500',
    hex: '#14b8a6',
  },
  sky: {
    dot: 'bg-sky-500',
    chip: 'bg-sky-500/10 text-sky-600 ring-1 ring-sky-500/25 dark:text-sky-400',
    bar: 'from-sky-500 to-cyan-400',
    avatar: 'from-sky-500 to-cyan-400',
    swatch: 'bg-sky-500',
    hex: '#0ea5e9',
  },
  blue: {
    dot: 'bg-blue-500',
    chip: 'bg-blue-500/10 text-blue-600 ring-1 ring-blue-500/25 dark:text-blue-400',
    bar: 'from-blue-500 to-indigo-400',
    avatar: 'from-blue-500 to-indigo-400',
    swatch: 'bg-blue-500',
    hex: '#3b82f6',
  },
  indigo: {
    dot: 'bg-indigo-500',
    chip: 'bg-indigo-500/10 text-indigo-600 ring-1 ring-indigo-500/25 dark:text-indigo-400',
    bar: 'from-indigo-500 to-violet-400',
    avatar: 'from-indigo-500 to-violet-400',
    swatch: 'bg-indigo-500',
    hex: '#6366f1',
  },
  violet: {
    dot: 'bg-violet-500',
    chip: 'bg-violet-500/10 text-violet-600 ring-1 ring-violet-500/25 dark:text-violet-400',
    bar: 'from-violet-500 to-purple-400',
    avatar: 'from-violet-500 to-purple-400',
    swatch: 'bg-violet-500',
    hex: '#8b5cf6',
  },
  fuchsia: {
    dot: 'bg-fuchsia-500',
    chip: 'bg-fuchsia-500/10 text-fuchsia-600 ring-1 ring-fuchsia-500/25 dark:text-fuchsia-400',
    bar: 'from-fuchsia-500 to-pink-400',
    avatar: 'from-fuchsia-500 to-pink-400',
    swatch: 'bg-fuchsia-500',
    hex: '#d946ef',
  },
  rose: {
    dot: 'bg-rose-500',
    chip: 'bg-rose-500/10 text-rose-600 ring-1 ring-rose-500/25 dark:text-rose-400',
    bar: 'from-rose-500 to-pink-400',
    avatar: 'from-rose-500 to-pink-400',
    swatch: 'bg-rose-500',
    hex: '#f43f5e',
  },
  slate: {
    dot: 'bg-slate-500',
    chip: 'bg-slate-500/10 text-slate-600 ring-1 ring-slate-500/25 dark:text-slate-400',
    bar: 'from-slate-500 to-gray-400',
    avatar: 'from-slate-500 to-gray-400',
    swatch: 'bg-slate-500',
    hex: '#64748b',
  },
}

export const ROLE_COLOR_OPTIONS = Object.keys(COLOR_THEMES)

/** 角色展示元数据 = 名称 + 颜色主题 */
export interface RoleMetaT extends ColorTheme {
  key: string
  name: string
}

export const FALLBACK_ROLE_META: RoleMetaT = {
  key: 'unknown',
  name: '已删除角色',
  ...COLOR_THEMES.slate,
}

export const PRIORITY_META: Record<
  Priority,
  { label: string; dot: string; pill: string; color: string; rank: number }
> = {
  urgent: {
    label: '紧急',
    dot: 'bg-rose-500',
    pill: 'bg-rose-500/10 text-rose-600 ring-1 ring-rose-500/20 dark:text-rose-400',
    color: '#f43f5e',
    rank: 0,
  },
  high: {
    label: '高',
    dot: 'bg-amber-500',
    pill: 'bg-amber-500/10 text-amber-600 ring-1 ring-amber-500/20 dark:text-amber-400',
    color: '#f59e0b',
    rank: 1,
  },
  medium: {
    label: '中',
    dot: 'bg-sky-500',
    pill: 'bg-sky-500/10 text-sky-600 ring-1 ring-sky-500/20 dark:text-sky-400',
    color: '#0ea5e9',
    rank: 2,
  },
  low: {
    label: '低',
    dot: 'bg-slate-400',
    pill: 'bg-slate-500/10 text-slate-500 ring-1 ring-slate-500/20 dark:text-slate-400',
    color: '#94a3b8',
    rank: 3,
  },
}

/** 演示账号（account 字段沿用 email 命名；管理员使用用户名登录以兼容自定义 ADMIN_EMAIL） */
export const DEMO_ACCOUNTS: {
  label: string
  name: string
  email: string
  password: string
  avatar: string
  admin?: boolean
}[] = [
  { label: '产品', name: '张小芸', email: 'product@taskflow.com', password: 'demo123', avatar: 'from-orange-500 to-amber-400' },
  { label: 'UI 设计', name: '林小柒', email: 'ui@taskflow.com', password: 'demo123', avatar: 'from-fuchsia-500 to-pink-400' },
  { label: '前端', name: '陈小航', email: 'frontend@taskflow.com', password: 'demo123', avatar: 'from-sky-500 to-cyan-400' },
  { label: '后端', name: '王小宇', email: 'backend@taskflow.com', password: 'demo123', avatar: 'from-emerald-500 to-teal-400' },
  { label: '算法', name: '李小琪', email: 'algorithm@taskflow.com', password: 'demo123', avatar: 'from-indigo-500 to-violet-400' },
  { label: '测试', name: '赵小敏', email: 'test@taskflow.com', password: 'demo123', avatar: 'from-rose-500 to-pink-400' },
  { label: '管理员', name: '超级管理员', email: 'admin', password: 'admin123', avatar: 'from-violet-600 to-indigo-500', admin: true },
]
