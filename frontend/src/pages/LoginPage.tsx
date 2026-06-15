import { useEffect, useState, type FormEvent } from 'react'
import { Navigate, useSearchParams } from 'react-router-dom'
import {
  ArrowLeftRight,
  ArrowRight,
  Bell,
  Flag,
  KanbanSquare,
  KeyRound,
  Mail,
  Moon,
  ShieldCheck,
  Sun,
  UserRound,
  Zap,
} from 'lucide-react'
import { api } from '../api'
import { APP_HERO_SUBTITLE, APP_HERO_TITLE, APP_NAME, APP_TAGLINE } from '../config'
import { useAuth } from '../context/AuthContext'
import { useRoles } from '../context/RolesContext'
import { useTheme } from '../context/ThemeContext'
import { DEMO_ACCOUNTS, type Role } from '../types'

type Mode = 'login' | 'register' | 'forgot' | 'reset'

const REMEMBER_LOGIN_KEY = 'taskflow_remember_login'

type RememberedLogin = {
  enabled: boolean
  account: string
  password: string
}

const FEATURES = [
  { icon: <KanbanSquare size={16} />, title: '角色看板', desc: '六大角色队列，专注各自环节' },
  { icon: <ArrowLeftRight size={16} />, title: '议题流转', desc: '交接留痕，全程可追溯' },
  { icon: <Bell size={16} />, title: '精准提醒', desc: '只提醒与你相关的进展' },
]

/** 纯 CSS 手绘的迷你看板实景：登录页的产品橱窗 */
function BoardPreview() {
  const columns: {
    label: string
    dot: string
    mine?: boolean
    cards: { dot: string; w1: string; w2: string; pill: string; avatar: string }[]
  }[] = [
    {
      label: '产品',
      dot: 'bg-orange-500',
      cards: [
        { dot: 'bg-amber-500', w1: 'w-4/5', w2: 'w-1/2', pill: 'bg-violet-500/20', avatar: 'from-orange-500 to-amber-400' },
      ],
    },
    {
      label: '前端',
      dot: 'bg-sky-500',
      mine: true,
      cards: [
        { dot: 'bg-rose-500', w1: 'w-full', w2: 'w-2/3', pill: 'bg-rose-500/20', avatar: 'from-sky-500 to-cyan-400' },
        { dot: 'bg-sky-500', w1: 'w-3/4', w2: 'w-1/2', pill: 'bg-emerald-500/20', avatar: 'from-violet-500 to-purple-400' },
      ],
    },
    {
      label: '测试',
      dot: 'bg-rose-500',
      cards: [
        { dot: 'bg-amber-500', w1: 'w-5/6', w2: 'w-3/5', pill: 'bg-sky-500/20', avatar: 'from-rose-500 to-pink-400' },
      ],
    },
  ]

  return (
    <div className="relative animate-float">
      <div className="rounded-2xl border border-slate-200/70 bg-white/70 p-4 shadow-2xl shadow-violet-500/10 backdrop-blur-xl [transform:perspective(1400px)_rotateY(-6deg)_rotateX(3deg)] dark:border-slate-700/60 dark:bg-slate-900/60 dark:shadow-black/40">
        {/* 窗口栏 */}
        <div className="mb-3 flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-rose-400" />
          <span className="h-2 w-2 rounded-full bg-amber-400" />
          <span className="h-2 w-2 rounded-full bg-emerald-400" />
          <span className="ml-2 text-[10px] font-semibold tracking-wide text-slate-400">
            {APP_NAME} · 团队看板
          </span>
          <span className="relative ml-auto flex h-5 w-5 items-center justify-center rounded-md bg-slate-100 text-slate-400 dark:bg-slate-800">
            <Bell size={10} />
            <span className="absolute -right-0.5 -top-0.5 h-1.5 w-1.5 rounded-full bg-rose-500" />
          </span>
        </div>

        {/* 三列迷你看板 */}
        <div className="grid grid-cols-3 gap-2.5">
          {columns.map((col) => (
            <div
              key={col.label}
              className={`rounded-xl p-2 ${
                col.mine
                  ? 'bg-violet-500/[0.07] ring-1 ring-violet-500/30'
                  : 'bg-slate-100/80 dark:bg-slate-800/60'
              }`}
            >
              <div className="mb-2 flex items-center gap-1">
                <span className={`h-1.5 w-1.5 rounded-full ${col.dot}`} />
                <span className="text-[9px] font-bold text-slate-500 dark:text-slate-400">
                  {col.label}
                </span>
                {col.mine && (
                  <span className="ml-auto rounded-full bg-violet-500/15 px-1 text-[8px] font-bold text-violet-500 dark:text-violet-300">
                    我的
                  </span>
                )}
              </div>
              <div className="space-y-1.5">
                {col.cards.map((card, i) => (
                  <div
                    key={i}
                    className="space-y-1.5 rounded-lg bg-white p-1.5 shadow-sm dark:bg-slate-700/80"
                  >
                    <div className="flex items-center gap-1">
                      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${card.dot}`} />
                      <span className={`h-1.5 rounded-full bg-slate-200 dark:bg-slate-600 ${card.w1}`} />
                    </div>
                    <span className={`block h-1.5 rounded-full bg-slate-200/80 dark:bg-slate-600/70 ${card.w2}`} />
                    <div className="flex items-center justify-between">
                      <span className={`h-2 w-7 rounded ${card.pill}`} />
                      <span className={`h-3 w-3 rounded-md bg-gradient-to-br ${card.avatar}`} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        {/* 里程碑进度 */}
        <div className="mt-3 flex items-center gap-2 rounded-xl border border-slate-200/70 bg-white/60 px-2.5 py-1.5 dark:border-slate-700/60 dark:bg-slate-800/50">
          <Flag size={11} className="shrink-0 text-indigo-500" />
          <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-300">
            V2.4 · 体验优化迭代
          </span>
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-200/80 dark:bg-slate-700">
            <div className="h-full w-[64%] rounded-full bg-gradient-to-r from-emerald-500 to-teal-400" />
          </div>
          <span className="text-[10px] font-bold tabular-nums text-emerald-500">64%</span>
        </div>
      </div>

      {/* 浮动提醒卡片 */}
      <div className="absolute -right-3 -top-6 flex items-center gap-2 rounded-xl border border-slate-200/80 bg-white/95 px-3 py-2 shadow-xl backdrop-blur animate-float [animation-delay:-3.5s] dark:border-slate-700 dark:bg-slate-800/95">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-violet-500/15 text-violet-500">
          <Bell size={13} />
        </span>
        <span>
          <span className="block text-[11px] font-bold leading-tight">议题已流转到「前端」</span>
          <span className="block text-[10px] text-slate-400">张小芸 指派给你 · 刚刚</span>
        </span>
      </div>

      {/* 浮动验收卡片 */}
      <div className="absolute -bottom-5 -left-4 flex items-center gap-2 rounded-xl border border-slate-200/80 bg-white/95 px-3 py-2 shadow-xl backdrop-blur animate-float [animation-delay:-1.5s] dark:border-slate-700 dark:bg-slate-800/95">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-500">
          <ShieldCheck size={13} />
        </span>
        <span>
          <span className="block text-[11px] font-bold leading-tight">测试验收通过 🎉</span>
          <span className="block text-[10px] text-slate-400">议题已完结 · 里程碑 +1</span>
        </span>
      </div>
    </div>
  )
}

function LoginFlowPanel() {
  const steps = [
    { label: '产品', cls: 'bg-orange-500' },
    { label: '设计', cls: 'bg-fuchsia-500' },
    { label: '研发', cls: 'bg-sky-500' },
    { label: '测试', cls: 'bg-rose-500' },
  ]
  return (
    <div className="mt-7 rounded-2xl border border-slate-200/80 bg-slate-50/75 p-3.5 dark:border-slate-700/80 dark:bg-slate-800/45">
      <div className="mb-4 grid grid-cols-3 gap-2">
        {[
          { icon: <KanbanSquare size={13} />, label: '看板', value: '队列协作' },
          { icon: <ArrowLeftRight size={13} />, label: '流转', value: '交接留痕' },
          { icon: <Bell size={13} />, label: '提醒', value: '相关通知' },
        ].map((item) => (
          <div
            key={item.label}
            className="rounded-xl border border-white/80 bg-white/80 px-2.5 py-2 shadow-sm dark:border-slate-700/70 dark:bg-slate-900/45"
          >
            <span className="mb-1 flex items-center gap-1 text-[11px] font-bold text-slate-500 dark:text-slate-400">
              {item.icon}
              {item.label}
            </span>
            <span className="block text-xs font-semibold text-slate-800 dark:text-slate-200">
              {item.value}
            </span>
          </div>
        ))}
      </div>
      <div className="mb-3 flex items-center justify-between gap-2">
        <span className="text-xs font-bold text-slate-500 dark:text-slate-400">协作流转轨道</span>
        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
          已连接
        </span>
      </div>
      <div className="flex items-center">
        {steps.map((step, idx) => (
          <div key={step.label} className="flex flex-1 items-center">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 shadow-sm dark:border-slate-700 dark:bg-slate-900/55 dark:text-slate-300">
              <span className={`h-2 w-2 rounded-full ${step.cls}`} />
              {step.label}
            </span>
            {idx < steps.length - 1 && (
              <span className="mx-1 h-px flex-1 bg-gradient-to-r from-slate-300 to-transparent dark:from-slate-600" />
            )}
          </div>
        ))}
      </div>
    </div>
  )
}

export default function LoginPage() {
  const { user, login, register } = useAuth()
  const { roles, meta } = useRoles()
  const { theme, toggle } = useTheme()
  const [mode, setMode] = useState<Mode>('login')
  const [account, setAccount] = useState('')
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [rememberLogin, setRememberLogin] = useState(false)
  const [role, setRole] = useState<Role>('')
  const [resetToken, setResetToken] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [loading, setLoading] = useState(false)
  const [searchParams, setSearchParams] = useSearchParams()
  const [cfg, setCfg] = useState<{ demo_mode: boolean; require_approval: boolean }>({
    demo_mode: false,
    require_approval: false,
  })

  // 角色列表加载后默认选中第一个
  useEffect(() => {
    if (!role && roles.length > 0) setRole(roles[0].key)
  }, [roles, role])

  useEffect(() => {
    api.publicConfig().then(setCfg).catch(() => {})
  }, [])

  useEffect(() => {
    try {
      const saved = localStorage.getItem(REMEMBER_LOGIN_KEY)
      if (!saved) return
      const data = JSON.parse(saved) as Partial<RememberedLogin>
      if (!data.enabled) return
      setRememberLogin(true)
      setAccount(typeof data.account === 'string' ? data.account : '')
      setPassword(typeof data.password === 'string' ? data.password : '')
    } catch {
      localStorage.removeItem(REMEMBER_LOGIN_KEY)
    }
  }, [])

  useEffect(() => {
    const token = searchParams.get('reset_token')
    if (token) {
      setResetToken(token)
      setMode('reset')
      setPassword('')
      setConfirmPassword('')
    }
  }, [searchParams])

  if (user) return <Navigate to="/" replace />

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    setNotice('')
    setLoading(true)
    try {
      if (mode === 'login') {
        await login(account.trim(), password)
        if (rememberLogin) {
          localStorage.setItem(
            REMEMBER_LOGIN_KEY,
            JSON.stringify({ enabled: true, account: account.trim(), password })
          )
        } else {
          localStorage.removeItem(REMEMBER_LOGIN_KEY)
        }
      } else if (mode === 'register') {
        const res = await register(username.trim(), email.trim(), password, role)
        if (res.pending) {
          // 需审批：留在登录页并提示
          setMode('login')
          setNotice(res.message)
          setUsername('')
          setEmail('')
          setPassword('')
        }
      } else if (mode === 'forgot') {
        const res = await api.requestPasswordReset(email.trim())
        setMode('login')
        setEmail('')
        setNotice(res.message)
      } else if (mode === 'reset') {
        if (password !== confirmPassword) {
          throw new Error('两次输入的新密码不一致')
        }
        const res = await api.resetPassword(resetToken, password)
        setMode('login')
        setResetToken('')
        setPassword('')
        setConfirmPassword('')
        setSearchParams({}, { replace: true })
        setNotice(res.message)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '操作失败，请重试')
    } finally {
      setLoading(false)
    }
  }

  async function handleDemo(demoEmail: string, demoPassword: string) {
    setError('')
    setNotice('')
    setLoading(true)
    try {
      await login(demoEmail, demoPassword)
    } catch (err) {
      setError(err instanceof Error ? err.message : '演示账号登录失败')
    } finally {
      setLoading(false)
    }
  }

  function switchMode(m: Mode) {
    setMode(m)
    setError('')
    setNotice('')
    setPassword('')
    setConfirmPassword('')
    if (m !== 'reset') {
      setResetToken('')
      setSearchParams({}, { replace: true })
    }
  }

  const titleText =
    mode === 'register' ? '加入你的部门' : mode === 'forgot' ? '找回密码' : mode === 'reset' ? '设置新密码' : '欢迎回来'
  const descText =
    mode === 'register'
      ? '选择你的角色，即刻参与协作'
      : mode === 'forgot'
        ? '输入邮箱，系统会发送密码重置链接'
        : mode === 'reset'
          ? '请输入新密码完成账号恢复'
          : '登录后继续推进团队议题'
  const submitText =
    mode === 'register'
      ? '注册并进入'
      : mode === 'forgot'
        ? '发送重置邮件'
        : mode === 'reset'
          ? '重置密码'
          : '进入工作台'

  return (
    <div className="relative min-h-screen overflow-hidden bg-[#f3f5fb] dark:bg-[#070b15]">
      {/* ===== 背景氛围：点阵网格 + 极光光束 + 慢速光斑 ===== */}
      <div className="pointer-events-none absolute inset-0 [background-image:radial-gradient(circle,rgba(100,116,139,0.22)_1px,transparent_1px)] [background-size:26px_26px] [mask-image:radial-gradient(ellipse_70%_60%_at_50%_40%,black_20%,transparent_100%)] dark:[background-image:radial-gradient(circle,rgba(148,163,184,0.16)_1px,transparent_1px)]" />
      <div className="pointer-events-none absolute -top-40 left-1/2 h-[34rem] w-[80rem] -translate-x-1/2 rotate-[-8deg] bg-gradient-to-r from-violet-600/25 via-indigo-500/15 to-sky-500/25 blur-3xl dark:from-violet-600/20 dark:via-indigo-500/10 dark:to-sky-500/20" />
      <div className="pointer-events-none absolute -left-32 top-1/3 h-96 w-96 animate-blob rounded-full bg-violet-500/20 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-40 -right-24 h-[28rem] w-[28rem] animate-blob rounded-full bg-sky-500/20 blur-3xl [animation-delay:-5s]" />
      <div className="pointer-events-none absolute left-1/2 top-2/3 h-72 w-72 animate-blob rounded-full bg-fuchsia-500/15 blur-3xl [animation-delay:-9s]" />

      {/* 主题切换 */}
      <button
        onClick={toggle}
        className="icon-btn fixed right-5 top-5 z-20"
        title={theme === 'dark' ? '切换到亮色模式' : '切换到暗色模式'}
      >
        {theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
      </button>

      <div className="relative z-10 mx-auto flex min-h-screen max-w-6xl items-center px-6 py-12 lg:items-stretch lg:py-10">
        {/* ===== 左侧品牌区 ===== */}
        <div className="hidden flex-1 pr-14 lg:flex lg:min-h-[680px] lg:flex-col lg:justify-center">
          <div className="animate-fade-up mb-7 flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-600 to-sky-500 shadow-glow">
              <Zap size={24} className="text-white" fill="currentColor" />
            </div>
            <span className="text-2xl font-bold tracking-tight">
              <span className="gradient-text">{APP_NAME}</span>
            </span>
            <span className="ml-1 rounded-full border border-slate-200/80 bg-white/60 px-2.5 py-1 text-[11px] font-semibold text-slate-500 backdrop-blur dark:border-slate-700 dark:bg-slate-800/50 dark:text-slate-400">
              {APP_TAGLINE}
            </span>
          </div>

          <h1 className="animate-fade-up mb-3 text-4xl font-extrabold leading-[1.2] tracking-tight xl:text-5xl [animation-delay:60ms]">
            {APP_HERO_TITLE}
          </h1>
          <p className="animate-fade-up mb-9 max-w-md text-[15px] leading-relaxed text-slate-500 dark:text-slate-400 [animation-delay:120ms]">
            {APP_HERO_SUBTITLE}
          </p>

          <div className="animate-fade-up mb-10 pr-6 [animation-delay:180ms]">
            <BoardPreview />
          </div>

          <div className="animate-fade-up grid grid-cols-3 gap-3 [animation-delay:240ms]">
            {FEATURES.map((f) => (
              <div
                key={f.title}
                className="rounded-2xl border border-slate-200/70 bg-white/55 px-3.5 py-3 backdrop-blur transition hover:border-violet-400/40 dark:border-slate-800 dark:bg-slate-900/40"
              >
                <div className="mb-1.5 flex h-7 w-7 items-center justify-center rounded-lg bg-violet-500/10 text-violet-500 ring-1 ring-violet-500/20 dark:text-violet-400">
                  {f.icon}
                </div>
                <p className="text-[13px] font-bold">{f.title}</p>
                <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">{f.desc}</p>
              </div>
            ))}
          </div>
        </div>

        {/* ===== 右侧表单卡片（渐变描边玻璃卡） ===== */}
        <div className="flex flex-1 justify-center lg:min-h-[680px] lg:items-center lg:justify-end">
          <div className="animate-fade-up w-full max-w-md rounded-3xl bg-gradient-to-b from-violet-500/40 via-slate-300/40 to-sky-500/30 p-px shadow-2xl shadow-violet-900/10 dark:from-violet-500/40 dark:via-slate-600/30 dark:to-sky-500/30 dark:shadow-black/40 [animation-delay:100ms]">
            <div className="flex rounded-[calc(1.5rem-1px)] bg-white/85 p-8 backdrop-blur-2xl dark:bg-slate-900/85 lg:min-h-[640px] lg:flex-col">
              <div className="mb-7 flex items-center gap-2.5 lg:hidden">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-sky-500">
                  <Zap size={18} className="text-white" fill="currentColor" />
                </div>
                <span className="text-lg font-bold">
                  <span className="gradient-text">{APP_NAME}</span>
                </span>
              </div>

              <div
                className={
                  mode === 'login' && !cfg.demo_mode
                    ? 'flex flex-1 flex-col justify-between'
                    : cfg.demo_mode
                      ? ''
                      : 'lg:my-auto'
                }
              >
                <div>
                  <h2 className="mb-1 text-xl font-bold">
                    {titleText}
                  </h2>
                  <p className="mb-6 text-sm text-slate-500 dark:text-slate-400">
                    {descText}
                  </p>

                  {(mode === 'login' || mode === 'register') ? (
                    <div className="mb-6 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800/80">
                      {(['login', 'register'] as Mode[]).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => switchMode(m)}
                          className={`rounded-lg py-2 text-sm font-semibold transition ${
                            mode === m
                              ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white'
                              : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
                          }`}
                        >
                          {m === 'login' ? '登录' : '注册'}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="mb-6 text-sm font-semibold text-violet-500 transition hover:text-violet-600"
                      onClick={() => switchMode('login')}
                    >
                      返回登录
                    </button>
                  )}

                  <form onSubmit={handleSubmit} className="space-y-4">
                    {mode === 'login' && (
                      <div>
                        <label className="mb-1.5 block text-xs font-semibold text-slate-500 dark:text-slate-400">
                          账号
                        </label>
                        <div className="relative">
                          <UserRound
                            size={15}
                            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                          />
                          <input
                            className="input-field pl-10"
                            placeholder="邮箱或用户名"
                            value={account}
                            onChange={(e) => setAccount(e.target.value)}
                            required
                          />
                        </div>
                      </div>
                    )}

                    {mode === 'forgot' && (
                      <div>
                        <label className="mb-1.5 block text-xs font-semibold text-slate-500 dark:text-slate-400">
                          邮箱
                        </label>
                        <div className="relative">
                          <Mail
                            size={15}
                            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                          />
                          <input
                            className="input-field pl-10"
                            type="email"
                            placeholder="请输入注册邮箱"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            required
                          />
                        </div>
                      </div>
                    )}

                    {mode === 'register' && (
                      <>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="mb-1.5 block text-xs font-semibold text-slate-500 dark:text-slate-400">
                          用户名
                        </label>
                        <div className="relative">
                          <UserRound
                            size={15}
                            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                          />
                          <input
                            className="input-field pl-10"
                            placeholder="2-50 个字符"
                            value={username}
                            onChange={(e) => setUsername(e.target.value)}
                            required
                            minLength={2}
                            maxLength={50}
                          />
                        </div>
                      </div>
                      <div>
                        <label className="mb-1.5 block text-xs font-semibold text-slate-500 dark:text-slate-400">
                          邮箱
                        </label>
                        <div className="relative">
                          <Mail
                            size={15}
                            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                          />
                          <input
                            className="input-field pl-10"
                            type="email"
                            placeholder="you@example.com"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            required
                          />
                        </div>
                      </div>
                    </div>
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-slate-500 dark:text-slate-400">
                        我的角色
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
                      </>
                    )}

                    {(mode === 'login' || mode === 'register' || mode === 'reset') && (
                      <div>
                        <label className="mb-1.5 block text-xs font-semibold text-slate-500 dark:text-slate-400">
                          {mode === 'reset' ? '新密码' : '密码'}
                        </label>
                        <div className="relative">
                          <KeyRound
                            size={15}
                            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                          />
                          <input
                            className="input-field pl-10"
                            type="password"
                            placeholder={mode === 'register' || mode === 'reset' ? '至少 6 位' : '请输入密码'}
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            required
                            minLength={6}
                          />
                        </div>
                        {mode === 'login' && (
                          <div className="mt-2 flex items-center justify-between gap-3">
                            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
                              <input
                                type="checkbox"
                                checked={rememberLogin}
                                onChange={(e) => {
                                  setRememberLogin(e.target.checked)
                                  if (!e.target.checked) localStorage.removeItem(REMEMBER_LOGIN_KEY)
                                }}
                                className="h-3.5 w-3.5 rounded border-slate-300 text-violet-600 focus:ring-violet-500 dark:border-slate-600"
                              />
                              记住账号和密码
                            </label>
                            <button
                              type="button"
                              className="shrink-0 text-xs font-semibold text-violet-500 transition hover:text-violet-600"
                              onClick={() => switchMode('forgot')}
                            >
                              忘记密码？
                            </button>
                          </div>
                        )}
                      </div>
                    )}

                    {mode === 'reset' && (
                      <div>
                        <label className="mb-1.5 block text-xs font-semibold text-slate-500 dark:text-slate-400">
                          确认新密码
                        </label>
                        <div className="relative">
                          <KeyRound
                            size={15}
                            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                          />
                          <input
                            className="input-field pl-10"
                            type="password"
                            placeholder="再次输入新密码"
                            value={confirmPassword}
                            onChange={(e) => setConfirmPassword(e.target.value)}
                            required
                            minLength={6}
                          />
                        </div>
                      </div>
                    )}

                {notice && (
                  <div className="rounded-xl border border-emerald-500/30 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
                    {notice}
                  </div>
                )}
                {error && (
                  <div className="rounded-xl border border-rose-500/30 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-600 dark:bg-rose-500/10 dark:text-rose-400">
                    {error}
                  </div>
                )}
                {mode === 'register' && cfg.require_approval && (
                  <p className="flex items-center gap-1.5 text-xs text-amber-600 dark:text-amber-400">
                    <ShieldCheck size={13} />
                    本系统已开启注册审批，提交后需管理员通过才能登录使用。
                  </p>
                )}

                <button type="submit" className="btn-primary group w-full" disabled={loading}>
                  {loading ? (
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                  ) : (
                    <ArrowRight
                      size={16}
                      className="transition-transform group-hover:translate-x-0.5"
                    />
                  )}
                  {submitText}
                </button>
                  </form>
                </div>

                {mode === 'login' && !cfg.demo_mode && <LoginFlowPanel />}
              </div>

              {/* 演示账号快捷登录：仅演示模式显示，生产模式隐藏 */}
              {cfg.demo_mode && (
                <>
                  <div className="my-5 flex items-center gap-3 text-xs text-slate-400">
                    <div className="h-px flex-1 bg-slate-200 dark:bg-slate-700" />
                    或选择一个角色快速体验
                    <div className="h-px flex-1 bg-slate-200 dark:bg-slate-700" />
                  </div>

                  <div className="grid grid-cols-4 gap-2">
                    {DEMO_ACCOUNTS.map((d) => (
                      <button
                        key={d.email}
                        type="button"
                        disabled={loading}
                        onClick={() => handleDemo(d.email, d.password)}
                        className={`flex flex-col items-center gap-1 rounded-xl border px-1.5 py-2.5 transition-all hover:-translate-y-0.5 hover:shadow-glow disabled:opacity-50 ${
                          d.admin
                            ? 'border-violet-400/50 bg-violet-500/5 hover:border-violet-500 dark:border-violet-500/40'
                            : 'border-slate-200 bg-white/60 hover:border-violet-400/60 dark:border-slate-700 dark:bg-slate-800/40 dark:hover:border-violet-500/50'
                        }`}
                      >
                        <span
                          className={`flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br text-xs font-bold text-white ${d.avatar}`}
                        >
                          {d.admin ? <ShieldCheck size={14} /> : d.name.slice(1, 2)}
                        </span>
                        <span className="text-xs font-semibold">{d.label}</span>
                        <span className="text-[10px] text-slate-400">{d.name}</span>
                      </button>
                    ))}
                  </div>
                  <p className="mt-3 text-center text-xs text-slate-400 dark:text-slate-500">
                    角色账号密码 demo123 · 管理员 admin123 · 多开浏览器体验协作提醒
                  </p>
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 页脚 */}
      <p className="absolute inset-x-0 bottom-4 z-10 text-center text-xs text-slate-400/80 dark:text-slate-600">
        {APP_NAME} · {APP_TAGLINE} · 让团队协作更清晰
      </p>
    </div>
  )
}
