import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { api } from '../api'
import type { NotificationItem } from '../types'
import { APP_TITLE } from '../config'
import { useAuth } from './AuthContext'
import { useToast } from './ToastContext'

interface NotificationContextValue {
  items: NotificationItem[]
  unread: number
  refresh: () => Promise<void>
  markRead: (ids: number[] | null) => Promise<void>
}

const NotificationContext = createContext<NotificationContextValue>({
  items: [],
  unread: 0,
  refresh: async () => {},
  markRead: async () => {},
})

const POLL_MS = 12000

export function NotificationProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const { toast } = useToast()
  const [items, setItems] = useState<NotificationItem[]>([])
  const [unread, setUnread] = useState(0)
  // 记录见过的最大通知 id，用于识别"新到达"并广播给看板刷新
  const maxSeenId = useRef(0)
  const firstLoad = useRef(true)

  const refresh = useCallback(async () => {
    try {
      const res = await api.notifications()
      setItems(res.items)
      setUnread(res.unread)
      const newest = res.items.filter((n) => n.id > maxSeenId.current && !n.read)
      if (res.items.length) {
        maxSeenId.current = Math.max(maxSeenId.current, ...res.items.map((n) => n.id))
      }
      if (!firstLoad.current && newest.length > 0) {
        toast('info', newest[0].message)
        window.dispatchEvent(new CustomEvent('taskflow:incoming'))
      }
      firstLoad.current = false
    } catch {
      // 轮询失败静默，下个周期重试
    }
  }, [toast])

  useEffect(() => {
    if (!user) {
      setItems([])
      setUnread(0)
      maxSeenId.current = 0
      firstLoad.current = true
      return
    }
    refresh()
    const timer = setInterval(refresh, POLL_MS)
    const onFocus = () => {
      if (document.visibilityState === 'visible') refresh()
    }
    document.addEventListener('visibilitychange', onFocus)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', onFocus)
    }
  }, [user, refresh])

  useEffect(() => {
    document.title = unread > 0 ? `(${unread}) ${APP_TITLE}` : APP_TITLE
  }, [unread])

  const markRead = useCallback(async (ids: number[] | null) => {
    const res = await api.markNotificationsRead(ids)
    setItems(res.items)
    setUnread(res.unread)
  }, [])

  return (
    <NotificationContext.Provider value={{ items, unread, refresh, markRead }}>
      {children}
    </NotificationContext.Provider>
  )
}

export function useNotifications() {
  return useContext(NotificationContext)
}
