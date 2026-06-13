import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { api } from '../api'
import type { Project } from '../types'
import { useAuth } from './AuthContext'

interface ProjectScopeValue {
  projects: Project[]
  loaded: boolean
  scopeId: number | null // null = 全部项目
  scope: Project | null
  setScopeId: (id: number | null) => void
  refresh: () => Promise<void>
}

const ProjectScopeContext = createContext<ProjectScopeValue>({
  projects: [],
  loaded: false,
  scopeId: null,
  scope: null,
  setScopeId: () => {},
  refresh: async () => {},
})

export function ProjectScopeProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const [projects, setProjects] = useState<Project[]>([])
  const [loaded, setLoaded] = useState(false)
  const [scopeId, setScopeIdState] = useState<number | null>(null)

  const storageKey = user ? `taskflow-scope-${user.id}` : null

  const refresh = useCallback(async () => {
    if (!user) {
      setProjects([])
      setLoaded(false)
      return
    }
    try {
      const list = await api.projects()
      setProjects(list)
      setLoaded(true)
    } catch {
      // 失败下次重试
    }
  }, [user])

  useEffect(() => {
    refresh()
  }, [refresh])

  // 登录后从本地恢复 scope
  useEffect(() => {
    if (!storageKey) {
      setScopeIdState(null)
      return
    }
    try {
      const raw = localStorage.getItem(storageKey)
      setScopeIdState(raw ? Number(raw) : null)
    } catch {
      setScopeIdState(null)
    }
  }, [storageKey])

  // 项目列表刷新后，若 scope 指向已不存在的项目则回退到全部
  useEffect(() => {
    if (scopeId !== null && loaded && !projects.some((p) => p.id === scopeId)) {
      setScopeIdState(null)
    }
  }, [projects, loaded, scopeId])

  const setScopeId = useCallback(
    (id: number | null) => {
      setScopeIdState(id)
      if (storageKey) {
        try {
          if (id === null) localStorage.removeItem(storageKey)
          else localStorage.setItem(storageKey, String(id))
        } catch {
          // ignore
        }
      }
    },
    [storageKey]
  )

  // 项目增删/归档后刷新
  useEffect(() => {
    const onChanged = () => refresh()
    window.addEventListener('taskflow:milestones-changed', onChanged)
    return () => window.removeEventListener('taskflow:milestones-changed', onChanged)
  }, [refresh])

  const scope = useMemo(
    () => projects.find((p) => p.id === scopeId) ?? null,
    [projects, scopeId]
  )

  return (
    <ProjectScopeContext.Provider value={{ projects, loaded, scopeId, scope, setScopeId, refresh }}>
      {children}
    </ProjectScopeContext.Provider>
  )
}

export function useProjectScope() {
  return useContext(ProjectScopeContext)
}
