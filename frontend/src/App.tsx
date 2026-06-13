import { BrowserRouter, HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import type { ReactNode } from 'react'
import { AuthProvider, useAuth } from './context/AuthContext'
import { NotificationProvider } from './context/NotificationContext'
import { ProjectScopeProvider } from './context/ProjectScopeContext'
import { RolesProvider } from './context/RolesContext'
import { ThemeProvider } from './context/ThemeContext'
import { ToastProvider } from './context/ToastContext'
import Layout from './components/Layout'
import LoginPage from './pages/LoginPage'
import TeamBoardPage from './pages/TeamBoardPage'
import GanttPage from './pages/GanttPage'
import MyTasksPage from './pages/MyTasksPage'
import DashboardPage from './pages/DashboardPage'
import AdminBoardPage from './pages/AdminBoardPage'
import { APP_NAME } from './config'

const isDesktopClient =
  window.location.protocol === 'tauri:' || window.location.hostname === 'tauri.localhost'
const Router = isDesktopClient ? HashRouter : BrowserRouter

function Splash() {
  return (
    <div className="flex min-h-screen items-center justify-center">
      <div className="flex flex-col items-center gap-4">
        <div className="h-10 w-10 animate-spin rounded-full border-[3px] border-violet-500/30 border-t-violet-500" />
        <p className="text-sm text-slate-400">{APP_NAME} 加载中…</p>
      </div>
    </div>
  )
}

function RequireAuth({ children }: { children: ReactNode }) {
  const { user, initializing } = useAuth()
  if (initializing) return <Splash />
  if (!user) return <Navigate to="/login" replace />
  return <>{children}</>
}

/** 高层视图（甘特图/数据面板/管理看板）仅超级管理员可进 */
function RequireAdmin({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  if (!user?.is_admin) return <Navigate to="/" replace />
  return <>{children}</>
}

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <RolesProvider>
            <ProjectScopeProvider>
              <NotificationProvider>
                <Router>
                  <Routes>
                    <Route path="/login" element={<LoginPage />} />
                    <Route
                      element={
                        <RequireAuth>
                          <Layout />
                        </RequireAuth>
                      }
                    >
                      <Route path="/" element={<TeamBoardPage />} />
                      <Route
                        path="/gantt"
                        element={
                          <RequireAdmin>
                            <GanttPage />
                          </RequireAdmin>
                        }
                      />
                      <Route path="/my" element={<MyTasksPage />} />
                      <Route
                        path="/dashboard"
                        element={
                          <RequireAdmin>
                            <DashboardPage />
                          </RequireAdmin>
                        }
                      />
                      <Route
                        path="/admin"
                        element={
                          <RequireAdmin>
                            <AdminBoardPage />
                          </RequireAdmin>
                        }
                      />
                    </Route>
                    <Route path="*" element={<Navigate to="/" replace />} />
                  </Routes>
                </Router>
              </NotificationProvider>
            </ProjectScopeProvider>
          </RolesProvider>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  )
}
