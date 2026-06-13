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
import {
  COLOR_THEMES,
  FALLBACK_ROLE_META,
  type RoleInfo,
  type RoleMetaT,
} from '../types'
import { useAuth } from './AuthContext'

interface RolesContextValue {
  roles: RoleInfo[]
  loaded: boolean
  meta: (key: string) => RoleMetaT
  refresh: () => Promise<void>
}

const RolesContext = createContext<RolesContextValue>({
  roles: [],
  loaded: false,
  meta: () => FALLBACK_ROLE_META,
  refresh: async () => {},
})

export function RolesProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const [roles, setRoles] = useState<RoleInfo[]>([])
  const [loaded, setLoaded] = useState(false)

  const refresh = useCallback(async () => {
    try {
      const list = await api.roles()
      setRoles(list)
      setLoaded(true)
    } catch {
      // 角色接口公开，失败时下次操作重试
    }
  }, [])

  // 接口公开：未登录（注册页）也拉取；登录后刷新计数
  useEffect(() => {
    refresh()
  }, [refresh, user?.id])

  const metaMap = useMemo(() => {
    const map = new Map<string, RoleMetaT>()
    for (const r of roles) {
      const theme = COLOR_THEMES[r.color] ?? COLOR_THEMES.slate
      map.set(r.key, { key: r.key, name: r.name, ...theme })
    }
    return map
  }, [roles])

  const meta = useCallback(
    (key: string) => metaMap.get(key) ?? { ...FALLBACK_ROLE_META, key, name: key },
    [metaMap]
  )

  return (
    <RolesContext.Provider value={{ roles, loaded, meta, refresh }}>
      {children}
    </RolesContext.Provider>
  )
}

export function useRoles() {
  return useContext(RolesContext)
}

/** 当前用户是否有完结议题的验收权（验收角色成员或超级管理员） */
export function useCanComplete(): boolean {
  const { user } = useAuth()
  const { roles } = useContext(RolesContext)
  if (!user) return false
  if (user.is_admin) return true
  return roles.some((r) => r.key === user.role && r.can_complete)
}
