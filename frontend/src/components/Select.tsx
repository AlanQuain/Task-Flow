import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronDown, Search } from 'lucide-react'

export interface SelectOption {
  value: string
  label: string
  dotClass?: string // 颜色圆点，如 'bg-violet-500'
  icon?: ReactNode
  badge?: ReactNode
  muted?: boolean // 置灰（如已归档）
  hint?: string // 右侧小字
  searchText?: string // 额外搜索文本，如用户名/邮箱
}

/** 统一美化下拉：portal 浮层防裁剪、颜色圆点、动画、暗色适配 */
export function FancySelect({
  value,
  onChange,
  options,
  placeholder = '请选择',
  className = '',
  minWidth = 150,
  align = 'left',
  disabled = false,
  searchable = false,
  searchPlaceholder = '搜索选项',
}: {
  value: string
  onChange: (v: string) => void
  options: SelectOption[]
  placeholder?: string
  className?: string
  minWidth?: number
  align?: 'left' | 'right'
  disabled?: boolean
  searchable?: boolean
  searchPlaceholder?: string
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const btnRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const [rect, setRect] = useState<DOMRect | null>(null)
  const selected = options.find((o) => o.value === value)
  const visibleOptions = useMemo(() => {
    const keyword = query.trim().toLowerCase()
    if (!keyword) return options
    return options.filter((o) =>
      [o.label, o.hint, o.searchText]
        .filter(Boolean)
        .some((text) => String(text).toLowerCase().includes(keyword))
    )
  }, [options, query])

  useLayoutEffect(() => {
    if (open && btnRef.current) setRect(btnRef.current.getBoundingClientRect())
  }, [open])

  useEffect(() => {
    if (!open) {
      setQuery('')
      return
    }
    if (searchable) requestAnimationFrame(() => searchRef.current?.focus())
  }, [open, searchable])

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (
        btnRef.current?.contains(e.target as Node) ||
        panelRef.current?.contains(e.target as Node)
      )
        return
      setOpen(false)
    }
    const onScroll = (e: Event) => {
      if (panelRef.current?.contains(e.target as Node)) return
      setOpen(false)
    }
    const onResize = () => setOpen(false)
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onDown)
    window.addEventListener('resize', onResize)
    // 捕获阶段监听任意滚动容器
    window.addEventListener('scroll', onScroll, true)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      window.removeEventListener('resize', onResize)
      window.removeEventListener('scroll', onScroll, true)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const panelW = rect ? Math.max(rect.width, minWidth) : minWidth
  const left = rect ? (align === 'right' ? rect.right - panelW : rect.left) : 0

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        disabled={disabled}
        onClick={() => {
          if (!disabled) setOpen((o) => !o)
        }}
        className={`group inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 outline-none transition hover:border-violet-400/60 focus:border-violet-500 focus:ring-2 focus:ring-violet-500/30 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-200 dark:hover:border-violet-500/50 ${
          open ? 'border-violet-500 ring-2 ring-violet-500/30' : ''
        } ${className}`}
        style={{ minWidth }}
      >
        {selected?.dotClass && <span className={`h-2 w-2 shrink-0 rounded-full ${selected.dotClass}`} />}
        {selected?.icon}
        <span className={`truncate ${selected ? '' : 'text-slate-400'}`}>
          {selected ? selected.label : placeholder}
        </span>
        <ChevronDown
          size={15}
          className={`ml-auto shrink-0 text-slate-400 transition ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open &&
        rect &&
        createPortal(
          <div
            ref={panelRef}
            className="fixed z-[70] overflow-hidden rounded-xl border border-slate-200 bg-white p-1 shadow-2xl animate-pop dark:border-slate-700 dark:bg-slate-900"
            style={{ top: rect.bottom + 6, left, width: panelW }}
          >
            {searchable && (
              <div className="sticky top-0 z-10 border-b border-slate-100 bg-white p-1.5 dark:border-slate-800 dark:bg-slate-900">
                <div className="relative">
                  <Search
                    size={14}
                    className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400"
                  />
                  <input
                    ref={searchRef}
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-8 py-2 text-sm outline-none transition placeholder:text-slate-400 focus:border-violet-500 focus:bg-white focus:ring-2 focus:ring-violet-500/25 dark:border-slate-700 dark:bg-slate-800 dark:focus:bg-slate-900"
                    placeholder={searchPlaceholder}
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                  {query && (
                    <button
                      type="button"
                      className="absolute right-2 top-1/2 -translate-y-1/2 rounded px-1 text-xs font-semibold text-slate-400 transition hover:text-violet-500"
                      onClick={() => setQuery('')}
                    >
                      清空
                    </button>
                  )}
                </div>
              </div>
            )}
            <div className="max-h-80 overflow-y-auto p-1">
              {visibleOptions.map((o) => {
                const active = o.value === value
                return (
                  <button
                    key={o.value}
                    type="button"
                    onClick={() => {
                      onChange(o.value)
                      setOpen(false)
                    }}
                    className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm transition ${
                      active
                        ? 'bg-violet-500/10 font-semibold text-violet-600 dark:text-violet-300'
                        : 'hover:bg-slate-100 dark:hover:bg-slate-800'
                    } ${o.muted ? 'opacity-60' : ''}`}
                  >
                    {o.dotClass && <span className={`h-2 w-2 shrink-0 rounded-full ${o.dotClass}`} />}
                    {o.icon && <span className="shrink-0">{o.icon}</span>}
                    <span className="min-w-0 flex-1 truncate">{o.label}</span>
                    {o.badge && <span className="shrink-0">{o.badge}</span>}
                    {o.hint && (
                      <span className="shrink-0 whitespace-nowrap text-[11px] text-slate-400">
                        {o.hint}
                      </span>
                    )}
                    {active && !o.hint && <Check size={14} className="ml-auto shrink-0 text-violet-500" />}
                  </button>
                )
              })}
              {visibleOptions.length === 0 && (
                <div className="px-2.5 py-5 text-center text-xs text-slate-400">
                  {query ? '没有匹配的选项' : '暂无选项'}
                </div>
              )}
            </div>
          </div>,
          document.body
        )}
    </>
  )
}

/** 必填星号标 */
export function ReqMark() {
  return <span className="text-rose-500"> *</span>
}

export interface MenuItem {
  label: string
  icon?: ReactNode
  onClick: () => void
}

/** 顶栏「管理」下拉菜单：portal 浮层、点按项执行回调 */
export function IconMenu({
  trigger,
  items,
  align = 'right',
  title,
}: {
  trigger: ReactNode
  items: MenuItem[]
  align?: 'left' | 'right'
  title?: string
}) {
  const [open, setOpen] = useState(false)
  const btnRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const [rect, setRect] = useState<DOMRect | null>(null)

  useLayoutEffect(() => {
    if (open && btnRef.current) setRect(btnRef.current.getBoundingClientRect())
  }, [open])

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (
        btnRef.current?.contains(e.target as Node) ||
        panelRef.current?.contains(e.target as Node)
      )
        return
      setOpen(false)
    }
    const onScrollResize = () => setOpen(false)
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onDown)
    window.addEventListener('resize', onScrollResize)
    window.addEventListener('scroll', onScrollResize, true)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      window.removeEventListener('resize', onScrollResize)
      window.removeEventListener('scroll', onScrollResize, true)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const panelW = 184
  const left = rect ? (align === 'right' ? rect.right - panelW : rect.left) : 0

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        title={title}
        onClick={() => setOpen((o) => !o)}
        className={`btn-ghost px-3 py-2 text-sm ${open ? 'border-violet-500/50 text-violet-600 dark:text-violet-300' : ''}`}
      >
        {trigger}
        <ChevronDown size={14} className={`transition ${open ? 'rotate-180' : ''}`} />
      </button>

      {open &&
        rect &&
        createPortal(
          <div
            ref={panelRef}
            className="fixed z-[70] overflow-hidden rounded-xl border border-slate-200 bg-white p-1 shadow-2xl animate-pop dark:border-slate-700 dark:bg-slate-900"
            style={{ top: rect.bottom + 6, left, width: panelW }}
          >
            {items.map((it, i) => (
              <button
                key={i}
                type="button"
                onClick={() => {
                  setOpen(false)
                  it.onClick()
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm text-slate-600 transition hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                {it.icon}
                {it.label}
              </button>
            ))}
          </div>,
          document.body
        )}
    </>
  )
}

/** 统一美化日期输入（带日历图标 + 聚焦高亮 + 必填标） */
export function DateField({
  value,
  onChange,
  required,
  min,
}: {
  value: string
  onChange: (v: string) => void
  required?: boolean
  min?: string
}) {
  return (
    <div className="relative">
      <svg
        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
        width="15"
        height="15"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <rect x="3" y="4" width="18" height="18" rx="2" />
        <path d="M16 2v4M8 2v4M3 10h18" />
      </svg>
      <input
        className={`input-field pl-9 dark:[color-scheme:dark] ${value ? '' : 'text-slate-400'}`}
        type="date"
        value={value}
        min={min}
        required={required}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  )
}
