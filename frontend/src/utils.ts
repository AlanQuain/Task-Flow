import type { Issue } from './types'

export function displayName(u: { username: string; display_name?: string }): string {
  return u.display_name && u.display_name.trim() ? u.display_name : u.username
}

export function richTextPreview(html: string): string {
  if (!html) return ''
  if (typeof DOMParser === 'undefined') {
    return html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()
  }
  const doc = new DOMParser().parseFromString(html, 'text/html')
  return (doc.body.textContent ?? '').replace(/\s+/g, ' ').trim()
}

function startOfDay(d: Date): number {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
}

export function formatDate(iso: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  const now = new Date()
  const year = d.getFullYear() === now.getFullYear() ? '' : `${d.getFullYear()}年`
  return `${year}${d.getMonth() + 1}月${d.getDate()}日`
}

export function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime()
  const minutes = Math.floor(diff / 60000)
  if (minutes < 1) return '刚刚'
  if (minutes < 60) return `${minutes} 分钟前`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} 小时前`
  const days = Math.floor(hours / 24)
  if (days < 7) return `${days} 天前`
  return formatDate(iso)
}

export type DueState = 'overdue' | 'today' | 'normal'

export function dueState(issue: Issue): DueState | null {
  if (!issue.due_date) return null
  if (issue.status === 'closed') return 'normal'
  const due = startOfDay(new Date(issue.due_date))
  const today = startOfDay(new Date())
  if (due < today) return 'overdue'
  if (due === today) return 'today'
  return 'normal'
}

export function dueLabel(issue: Issue): string {
  const state = dueState(issue)
  if (state === 'overdue') return `已逾期 · ${formatDate(issue.due_date)}`
  if (state === 'today') return '今天到期'
  return formatDate(issue.due_date)
}

export function isOverdue(issue: Issue): boolean {
  return dueState(issue) === 'overdue'
}
