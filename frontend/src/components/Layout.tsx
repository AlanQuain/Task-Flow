import { useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  BarChart3,
  Crown,
  Flag,
  FolderKanban,
  GanttChart,
  KanbanSquare,
  ListChecks,
  LogOut,
  Menu,
  Moon,
  Settings,
  Settings2,
  SlidersHorizontal,
  Sun,
  Zap,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { APP_NAME } from '../config'
import { useProjectScope } from '../context/ProjectScopeContext'
import { useRoles } from '../context/RolesContext'
import { useTheme } from '../context/ThemeContext'
import { displayName } from '../utils'
import { COLOR_THEMES } from '../types'
import { FancySelect, IconMenu, type MenuItem } from './Select'
import NotificationBell from './NotificationBell'
import PersonalCenter from './PersonalCenter'
import RoleManager from './RoleManager'
import MilestoneManager from './MilestoneManager'
import ProjectManager from './ProjectManager'
import SystemSettings from './SystemSettings'

function NavItem({ to, icon, label }: { to: string; icon: React.ReactNode; label: string }) {
  return (
    <NavLink
      to={to}
      end
      className={({ isActive }) =>
        `inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-xl px-3.5 py-2 text-sm font-medium transition ${
          isActive
            ? 'bg-gradient-to-r from-violet-600/15 to-indigo-600/15 text-violet-600 ring-1 ring-violet-500/25 dark:text-violet-300'
            : 'text-slate-500 hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-200'
        }`
      }
    >
      {icon}
      <span className="hidden sm:inline whitespace-nowrap">{label}</span>
    </NavLink>
  )
}

export default function Layout() {
  const { user, logout } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const { meta } = useRoles()
  const { projects, scopeId, setScopeId } = useProjectScope()
  const { theme, toggle } = useTheme()
  const [profileOpen, setProfileOpen] = useState(false)
  const [rolesOpen, setRolesOpen] = useState(false)
  const [milestonesOpen, setMilestonesOpen] = useState(false)
  const [projectsOpen, setProjectsOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const roleMeta = user ? meta(user.role) : null
  const canPlan = !!user && (user.is_admin || user.role === 'product')

  const navItems = [
    { to: '/', icon: <KanbanSquare size={17} />, label: '团队看板', adminOnly: false },
    { to: '/my', icon: <ListChecks size={17} />, label: '我的任务', adminOnly: false },
    { to: '/gantt', icon: <GanttChart size={17} />, label: '甘特图', adminOnly: true },
    { to: '/dashboard', icon: <BarChart3 size={17} />, label: '数据面板', adminOnly: true },
    { to: '/admin', icon: <Crown size={17} />, label: '管理看板', adminOnly: true },
  ].filter((item) => !item.adminOnly || user?.is_admin)
  const currentNav = navItems.find((item) => item.to === location.pathname) ?? navItems[0]
  const navMenuItems: MenuItem[] = navItems.map((item) => ({
    label: item.label,
    icon: item.icon,
    onClick: () => navigate(item.to),
  }))

  // 管理类入口收纳进单个下拉，避免顶栏拥挤
  const manageItems: MenuItem[] = []
  if (canPlan) {
    manageItems.push({
      label: '项目管理',
      icon: <FolderKanban size={15} className="text-violet-500" />,
      onClick: () => setProjectsOpen(true),
    })
    manageItems.push({
      label: '里程碑管理',
      icon: <Flag size={15} className="text-indigo-500" />,
      onClick: () => setMilestonesOpen(true),
    })
  }
  if (user?.is_admin) {
    manageItems.push({
      label: '角色管理',
      icon: <Settings2 size={15} className="text-violet-500" />,
      onClick: () => setRolesOpen(true),
    })
    manageItems.push({
      label: '系统设置',
      icon: <Settings size={15} className="text-violet-500" />,
      onClick: () => setSettingsOpen(true),
    })
  }

  const scopeOptions = [
    { value: '', label: '全部项目', icon: <FolderKanban size={14} className="text-slate-400" /> },
    ...projects.map((p) => ({
      value: String(p.id),
      label: p.name,
      dotClass: (COLOR_THEMES[p.color] ?? COLOR_THEMES.slate).dot,
      muted: p.status === 'archived',
      hint: p.status === 'archived' ? '已归档' : undefined,
    })),
  ]

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-40 border-b border-slate-200/70 bg-white/70 backdrop-blur-xl dark:border-slate-800/70 dark:bg-[#070b15]/70">
        <div className="mx-auto flex h-16 max-w-[1680px] items-center gap-3 px-4 sm:gap-5 sm:px-6">
          <div className="flex shrink-0 items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-sky-500 shadow-glow">
              <Zap size={18} className="text-white" fill="currentColor" />
            </div>
            <span className="hidden text-lg font-bold tracking-tight md:inline">
              <span className="gradient-text">{APP_NAME}</span>
            </span>
          </div>

          <nav className="ml-2 hidden items-center gap-1.5 min-[1440px]:flex">
            {navItems.map((item) => (
              <NavItem key={item.to} to={item.to} icon={item.icon} label={item.label} />
            ))}
          </nav>

          <div className="ml-1 min-[1440px]:hidden">
            <IconMenu
              title="导航"
              align="left"
              trigger={
                <>
                  <Menu size={15} className="text-violet-500" />
                  <span className="hidden sm:inline">{currentNav?.label ?? '导航'}</span>
                </>
              }
              items={navMenuItems}
            />
          </div>

          <div className="flex-1" />

          {/* 管理入口收纳：项目 / 里程碑 / 角色 / 系统设置 */}
          {manageItems.length > 0 && (
            <IconMenu
              title="管理"
              trigger={
                <>
                  <SlidersHorizontal size={15} className="text-violet-500" />
                  <span className="hidden sm:inline">管理</span>
                </>
              }
              items={manageItems}
            />
          )}

          {/* 全局项目选择器：选中后看板/甘特/我的任务只显示该项目，新建议题默认归属 */}
          <FancySelect
            value={scopeId === null ? '' : String(scopeId)}
            onChange={(v) => setScopeId(v === '' ? null : Number(v))}
            options={scopeOptions}
            placeholder="全部项目"
            minWidth={132}
            align="right"
            className="py-2"
          />

          <NotificationBell onOpenSettings={() => setSettingsOpen(true)} />

          <button
            onClick={toggle}
            className="icon-btn"
            title={theme === 'dark' ? '切换到亮色模式' : '切换到暗色模式'}
          >
            {theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
          </button>

          <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-white/70 py-1.5 pl-1.5 pr-2 dark:border-slate-700 dark:bg-slate-800/50">
            <button
              className="flex items-center gap-2.5 rounded-lg px-1 py-0.5 transition hover:bg-slate-100 dark:hover:bg-slate-800"
              onClick={() => setProfileOpen(true)}
              title="个人中心"
            >
              <span
                className={`flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br text-xs font-bold text-white ${roleMeta?.avatar ?? 'from-violet-500 to-sky-500'}`}
              >
                {user ? displayName(user).slice(0, 1) : '?'}
              </span>
              <span className="hidden text-sm font-medium sm:block">
                {user ? displayName(user) : ''}
              </span>
              {user?.is_admin ? (
                <span className="hidden rounded-full bg-violet-500/10 px-1.5 py-0.5 text-[10px] font-bold text-violet-500 ring-1 ring-violet-500/25 dark:text-violet-300 sm:inline">
                  管理员
                </span>
              ) : (
                roleMeta && (
                  <span
                    className={`hidden rounded-full px-1.5 py-0.5 text-[10px] font-semibold sm:inline ${roleMeta.chip}`}
                  >
                    {roleMeta.name}
                  </span>
                )
              )}
            </button>
            <button
              onClick={logout}
              className="rounded-lg p-1.5 text-slate-400 transition hover:text-rose-500"
              title="退出登录"
            >
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1680px] px-4 py-6 sm:px-6">
        <Outlet />
      </main>

      {profileOpen && <PersonalCenter onClose={() => setProfileOpen(false)} />}
      {rolesOpen && <RoleManager onClose={() => setRolesOpen(false)} />}
      {milestonesOpen && <MilestoneManager onClose={() => setMilestonesOpen(false)} />}
      {projectsOpen && <ProjectManager onClose={() => setProjectsOpen(false)} />}
      {settingsOpen && <SystemSettings onClose={() => setSettingsOpen(false)} />}
    </div>
  )
}
