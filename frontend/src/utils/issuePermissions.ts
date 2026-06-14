import type { Issue, Role, RoleInfo, User } from '../types'

export function isProductRole(user: User | null): boolean {
  return user?.role === 'product'
}

export function isAcceptanceRole(user: User | null, roles: RoleInfo[]): boolean {
  if (!user) return false
  return roles.some((role) => role.key === user.role && role.can_complete)
}

export function canCreateIssueForRole(
  user: User | null,
  roles: RoleInfo[],
  role: Role
): boolean {
  if (!user) return false
  if (user.is_admin || isProductRole(user)) return true
  if (isAcceptanceRole(user, roles)) return role !== 'product'
  return role === user.role
}

export function createIssueRoleOptions(user: User | null, roles: RoleInfo[]): RoleInfo[] {
  return roles.filter((role) => canCreateIssueForRole(user, roles, role.key))
}

export function canTransferIssue(
  user: User | null,
  roles: RoleInfo[],
  issue: Pick<Issue, 'current_role'>
): boolean {
  if (!user) return false
  if (user.is_admin || isProductRole(user) || isAcceptanceRole(user, roles)) return true
  return issue.current_role === user.role
}

export function transferIssueRoleOptions(
  user: User | null,
  roles: RoleInfo[],
  issue: Pick<Issue, 'current_role'>
): RoleInfo[] {
  if (!canTransferIssue(user, roles, issue)) return []
  return roles.filter((role) => role.key !== issue.current_role)
}
