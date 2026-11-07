import type { ApiPermission } from '../types/mentoramp-api'

const rolePermissions: Record<string, readonly ApiPermission[]> = {
  admin: [
    'projects:read', 'projects:write', 'registries:read', 'registries:write',
    'imports:read', 'imports:write', 'imports:approve', 'models:approve',
    'runs:read', 'runs:execute',
  ],
  actuary: [
    'projects:read', 'registries:read', 'registries:write', 'imports:read',
    'imports:write', 'imports:approve', 'models:approve', 'runs:read', 'runs:execute',
  ],
  model_developer: [
    'projects:read', 'registries:read', 'registries:write', 'imports:read',
    'imports:write', 'runs:read', 'runs:execute',
  ],
  reviewer: [
    'projects:read', 'registries:read', 'imports:read', 'imports:approve',
    'models:approve', 'runs:read',
  ],
  read_only: ['projects:read', 'registries:read', 'imports:read', 'runs:read'],
}

export const hasPermission = (roles: string[], permission: ApiPermission) =>
  roles.some(role => rolePermissions[role.toLowerCase()]?.includes(permission))

export const canImportData = (roles: string[]) => hasPermission(roles, 'imports:write')

export const canWriteRegistries = (roles: string[]) => hasPermission(roles, 'registries:write')

export const canSubmitRuns = (roles: string[]) => hasPermission(roles, 'runs:execute')

export const canReviewData = (roles: string[]) => hasPermission(roles, 'imports:approve')

export const canApproveModels = (roles: string[]) => hasPermission(roles, 'models:approve')

export const canApproveExpectedResults = (roles: string[]) =>
  canApproveModels(roles) || canWriteRegistries(roles)

export const canSupersedeExpectedResults = (roles: string[]) =>
  canApproveExpectedResults(roles) || canImportData(roles)

export const canEditProjectSettings = (roles: string[]) => hasPermission(roles, 'projects:write')
