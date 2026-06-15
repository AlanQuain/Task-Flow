import { useEffect, useMemo, useState, type FormEvent, type KeyboardEvent } from 'react'
import { X } from 'lucide-react'
import { api } from '../api'
import { useAuth } from '../context/AuthContext'
import { useRoles } from '../context/RolesContext'
import { useToast } from '../context/ToastContext'
import {
  COLOR_THEMES,
  LABEL_PRESETS,
  PRIORITY_META,
  type Issue,
  type Milestone,
  type Priority,
  type Project,
  type Role,
  type UserBrief,
} from '../types'
import { memberOptionLabel, Modal, Spinner, TagChip } from './ui'
import { DateField, FancySelect, ReqMark } from './Select'
import RichText from './RichText'
import { createIssueRoleOptions } from '../utils/issuePermissions'

const PRIORITIES: Priority[] = ['low', 'medium', 'high', 'urgent']

interface Props {
  /** 编辑模式传入议题；创建模式为 null */
  issue: Issue | null
  defaultRole: Role
  /** 创建时默认归属项目（来自顶栏全局项目选择器） */
  defaultProjectId?: number | null
  existingTags: string[]
  onClose: () => void
  onSaved: () => void
}

export default function IssueModal({
  issue,
  defaultRole,
  defaultProjectId = null,
  existingTags,
  onClose,
  onSaved,
}: Props) {
  const { toast } = useToast()
  const { user } = useAuth()
  const { roles, meta } = useRoles()
  const isEdit = issue !== null
  const roleOptions = useMemo(() => createIssueRoleOptions(user, roles), [user, roles])

  const [title, setTitle] = useState(issue?.title ?? '')
  const [description, setDescription] = useState(issue?.description ?? '')
  const [role, setRole] = useState<Role>(issue?.current_role ?? defaultRole)
  const [assigneeId, setAssigneeId] = useState<number | null>(issue?.assignee?.id ?? null)
  const [milestoneId, setMilestoneId] = useState<number | null>(issue?.milestone?.id ?? null)
  const [projectId, setProjectId] = useState<number | null>(
    issue?.project?.id ?? defaultProjectId
  )
  const [priority, setPriority] = useState<Priority>(issue?.priority ?? 'medium')
  const [dueDate, setDueDate] = useState(issue?.due_date ? issue.due_date.slice(0, 10) : '')
  const [startDate, setStartDate] = useState(
    issue?.start_date ? issue.start_date.slice(0, 10) : ''
  )
  const [tags, setTags] = useState<string[]>(issue?.tags ?? [])
  const [tagDraft, setTagDraft] = useState('')
  const [members, setMembers] = useState<UserBrief[]>([])
  const [milestones, setMilestones] = useState<Milestone[]>([])
  const [projects, setProjects] = useState<Project[]>([])
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!isEdit) {
      api.users().then(setMembers).catch(() => {})
    }
    api.milestones().then(setMilestones).catch(() => {})
    api.projects().then(setProjects).catch(() => {})
  }, [isEdit])

  useEffect(() => {
    if (isEdit || roleOptions.length === 0 || roleOptions.some((r) => r.key === role)) return
    setRole(roleOptions[0].key)
    setAssigneeId(null)
  }, [isEdit, role, roleOptions])

  const milestoneOptions = useMemo(
    () =>
      milestones.filter(
        (m) => m.status === 'active' || m.id === (issue?.milestone?.id ?? -1)
      ),
    [milestones, issue]
  )
  const projectOptions = useMemo(
    () =>
      projects.filter(
        (p) => p.status === 'active' || p.id === (issue?.project?.id ?? -1)
      ),
    [projects, issue]
  )

  const roleMembers = useMemo(
    () => members.filter((m) => m.role === role),
    [members, role]
  )
  const suggestions = useMemo(
    () => existingTags.filter((t) => !tags.includes(t) && !t.includes('::')).slice(0, 8),
    [existingTags, tags]
  )

  function toggleTag(t: string) {
    setTags((prev) =>
      prev.includes(t) ? prev.filter((x) => x !== t) : prev.length < 10 ? [...prev, t] : prev
    )
  }

  function addTag(raw: string) {
    const t = raw.trim().replace(/,/g, '')
    if (t && !tags.includes(t) && tags.length < 10) setTags([...tags, t])
    setTagDraft('')
  }

  function handleTagKey(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault()
      addTag(tagDraft)
    } else if (e.key === 'Backspace' && !tagDraft && tags.length) {
      setTags(tags.slice(0, -1))
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!title.trim()) return
    setSaving(true)
    try {
      if (isEdit && issue) {
        await api.updateIssue(issue.id, {
          title: title.trim(),
          description: description.trim(),
          priority,
          tags,
          due_date: dueDate ? `${dueDate}T18:00:00` : null,
          start_date: startDate ? `${startDate}T09:00:00` : null,
          milestone_id: milestoneId,
          project_id: projectId,
        })
        toast('success', '议题已更新')
      } else {
        await api.createIssue({
          title: title.trim(),
          description: description.trim(),
          priority,
          tags,
          due_date: dueDate ? `${dueDate}T18:00:00` : null,
          start_date: startDate ? `${startDate}T09:00:00` : null,
          role,
          assignee_id: assigneeId,
          milestone_id: milestoneId,
          project_id: projectId,
        })
        toast('success', `议题已创建到「${meta(role).name}」队列`)
      }
      onSaved()
      onClose()
    } catch (err) {
      toast('error', err instanceof Error ? err.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal onClose={onClose} width="max-w-2xl">
      <div className="mb-5 flex items-center justify-between">
        <h3 className="text-lg font-bold">{isEdit ? '编辑议题' : '新建议题'}</h3>
        <button className="icon-btn h-8 w-8" onClick={onClose} title="关闭">
          <X size={16} />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="mb-1.5 block text-xs font-semibold text-slate-500 dark:text-slate-400">
            标题<ReqMark />
          </label>
          <input
            className="input-field"
            placeholder="议题要解决什么问题？"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={200}
            autoFocus
            required
          />
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-semibold text-slate-500 dark:text-slate-400">
            描述
          </label>
          <RichText value={description} onChange={setDescription} />
        </div>

        {!isEdit && (
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-500 dark:text-slate-400">
              初始队列（由哪个角色先处理）
            </label>
            <div className="grid grid-cols-3 gap-2">
              {roleOptions.map((r) => {
                const m = meta(r.key)
                const selected = role === r.key
                return (
                  <button
                    key={r.key}
                    type="button"
                    onClick={() => {
                      setRole(r.key)
                      setAssigneeId(null)
                    }}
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
        )}

        {!isEdit && (
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-500 dark:text-slate-400">
              负责人（可留空，由{meta(role).name}成员认领）
            </label>
            <FancySelect
              value={assigneeId === null ? '' : String(assigneeId)}
              onChange={(v) => setAssigneeId(v === '' ? null : Number(v))}
              className="w-full"
              minWidth={200}
              searchable
              searchPlaceholder="搜索负责人姓名或用户名"
              options={[
                { value: '', label: '待认领' },
                ...roleMembers.map((m) => ({
                  value: String(m.id),
                  label: memberOptionLabel(m),
                  searchText: `${m.display_name} ${m.username}`,
                })),
              ]}
            />
          </div>
        )}

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-500 dark:text-slate-400">
              所属项目
            </label>
            <FancySelect
              value={projectId === null ? '' : String(projectId)}
              onChange={(v) => setProjectId(v === '' ? null : Number(v))}
              className="w-full"
              minWidth={180}
              options={[
                { value: '', label: '未分配' },
                ...projectOptions.map((p) => ({
                  value: String(p.id),
                  label: p.name,
                  dotClass: (COLOR_THEMES[p.color] ?? COLOR_THEMES.slate).dot,
                })),
              ]}
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-500 dark:text-slate-400">
              关联里程碑
            </label>
            <FancySelect
              value={milestoneId === null ? '' : String(milestoneId)}
              onChange={(v) => setMilestoneId(v === '' ? null : Number(v))}
              className="w-full"
              minWidth={180}
              options={[
                { value: '', label: '不关联' },
                ...milestoneOptions.map((m) => ({ value: String(m.id), label: m.title })),
              ]}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-500 dark:text-slate-400">
              开始日期（甘特图）
            </label>
            <DateField value={startDate} onChange={setStartDate} />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-500 dark:text-slate-400">
              截止日期
            </label>
            <DateField value={dueDate} onChange={setDueDate} min={startDate || undefined} />
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-semibold text-slate-500 dark:text-slate-400">
            优先级
          </label>
          <div className="grid grid-cols-4 gap-2">
            {PRIORITIES.map((p) => {
              const pm = PRIORITY_META[p]
              const selected = priority === p
              return (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPriority(p)}
                  className={`flex items-center justify-center gap-1.5 rounded-xl border py-2 text-sm font-medium transition ${
                    selected
                      ? `${pm.pill} border-transparent`
                      : 'border-slate-200 text-slate-500 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800'
                  }`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${pm.dot}`} />
                  {pm.label}
                </button>
              )
            })}
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-semibold text-slate-500 dark:text-slate-400">
            标签（预设规范标签 + 自由标签）
          </label>
          <p className="mb-1.5 rounded-lg bg-slate-100/80 px-2.5 py-1.5 text-[11px] leading-relaxed text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
            提示：输入 <code className="rounded bg-violet-500/15 px-1 font-mono text-violet-600 dark:text-violet-300">分类::取值</code>（如 <code className="rounded bg-emerald-500/15 px-1 font-mono text-emerald-600 dark:text-emerald-300">平台::Web</code>）即可创建「分类标签」，显示为双色胶囊；直接输入文字则为普通标签。也可点下方预设一键添加。
          </p>
          <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-2 transition focus-within:border-violet-500 focus-within:ring-2 focus-within:ring-violet-500/30 dark:border-slate-700 dark:bg-slate-800/70">
            {tags.map((t) => (
              <TagChip key={t} tag={t} onRemove={() => setTags(tags.filter((x) => x !== t))} />
            ))}
            <input
              className="min-w-[100px] flex-1 bg-transparent py-0.5 text-sm outline-none placeholder:text-slate-400"
              placeholder={tags.length ? '' : '如 平台::Web，回车添加；或在下方选择规范标签'}
              value={tagDraft}
              onChange={(e) => setTagDraft(e.target.value)}
              onKeyDown={handleTagKey}
              onBlur={() => tagDraft && addTag(tagDraft)}
            />
          </div>

          {/* GitLab 式 Scoped Labels 预设：贴合团队研发流转标准 */}
          <div className="mt-2.5 space-y-1.5 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
            {LABEL_PRESETS.map((group) => (
              <div key={group.scope} className="flex flex-wrap items-center gap-1.5">
                <span className="w-12 shrink-0 text-[11px] font-semibold text-slate-400">
                  {group.scope}
                </span>
                {group.values.map((v) => {
                  const full = `${group.scope}::${v}`
                  const selected = tags.includes(full)
                  return (
                    <button
                      key={v}
                      type="button"
                      onClick={() => toggleTag(full)}
                      className={`rounded-md px-2 py-0.5 text-[11px] font-medium transition ${
                        selected
                          ? 'bg-violet-600 text-white shadow-sm'
                          : 'border border-slate-200 text-slate-500 hover:border-violet-400 hover:text-violet-500 dark:border-slate-700 dark:text-slate-400'
                      }`}
                    >
                      {v}
                    </button>
                  )
                })}
              </div>
            ))}
          </div>

          {suggestions.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {suggestions.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => addTag(t)}
                  className="rounded-md border border-slate-200 px-2 py-0.5 text-xs text-slate-500 transition hover:border-violet-400 hover:text-violet-500 dark:border-slate-700 dark:text-slate-400"
                >
                  + {t}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex justify-end gap-3 pt-2">
          <button type="button" className="btn-ghost" onClick={onClose}>
            取消
          </button>
          <button type="submit" className="btn-primary" disabled={saving || !title.trim()}>
            {saving && <Spinner />}
            {isEdit ? '保存修改' : '创建议题'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
