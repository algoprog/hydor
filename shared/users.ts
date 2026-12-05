// Multi-user accounts, roles, capabilities, and per-resource permission levels shared by the server and web app.

export type UserRole = 'admin' | 'member' | 'viewer';

export type ResourceKind = 'project' | 'page' | 'file' | 'folder' | 'app' | 'session';

export type PermissionLevel = 'view' | 'comment' | 'edit' | 'manage';

export const PERM_RANK: Record<PermissionLevel, number> = {
  view: 1,
  comment: 2,
  edit: 3,
  manage: 4,
};

export interface UserCapabilities {
  canCreateProjects?: boolean;
  canRunApps?: boolean;
  canUseAgents?: boolean;
  canRunCommands?: boolean;
  monthlyBudgetUsd?: number | null;
}

export interface UserView {
  id: string;
  username: string;
  displayName: string;
  role: UserRole;
  capabilities: UserCapabilities;
  disabled: boolean;
  createdAt: number;
  lastSeen?: number;
  monthSpendUsd?: number;
  grantCount?: number;
  isOwner?: boolean;
}

export interface ResourceGrant {
  id: string;
  userId: string;
  username?: string;
  displayName?: string;
  resourceKind: ResourceKind;
  resourceId: string;
  level: PermissionLevel;
  grantedBy: string;
  createdAt: number;
}

export interface AuthStateUser {
  id: string;
  username: string;
  displayName: string;
  role: UserRole;
  capabilities: UserCapabilities;
  isOwner: boolean;
}

export const DEFAULT_CAPABILITIES: Record<UserRole, UserCapabilities> = {
  admin: {
    canCreateProjects: true,
    canRunApps: true,
    canUseAgents: true,
    canRunCommands: true,
    monthlyBudgetUsd: null,
  },
  member: {
    canCreateProjects: true,
    canRunApps: true,
    canUseAgents: false,
    canRunCommands: false,
    monthlyBudgetUsd: 10,
  },
  viewer: {
    canCreateProjects: false,
    canRunApps: false,
    canUseAgents: false,
    canRunCommands: false,
    monthlyBudgetUsd: 0,
  },
};

export const USER_ROLES: readonly UserRole[] = ['admin', 'member', 'viewer'];
export const RESOURCE_KINDS: readonly ResourceKind[] = ['project', 'page', 'file', 'folder', 'app', 'session'];
export const PERMISSION_LEVELS: readonly PermissionLevel[] = ['view', 'comment', 'edit', 'manage'];

/** Whether `actual` meets or exceeds `required` permission level. */
export function hasLevel(actual: PermissionLevel | null | undefined, required: PermissionLevel): boolean {
  if (!actual) return false;
  return (PERM_RANK[actual] ?? 0) >= PERM_RANK[required];
}

/** Returns the higher of two permission levels, or null if neither is set. */
export function maxLevel(a: PermissionLevel | null | undefined, b: PermissionLevel | null | undefined): PermissionLevel | null {
  if (!a) return b ?? null;
  if (!b) return a;
  return PERM_RANK[a] >= PERM_RANK[b] ? a : b;
}

/** Merges explicit capability overrides with a role's defaults. */
export function normalizeCapabilities(role: UserRole, overrides?: UserCapabilities | null): UserCapabilities {
  const base = DEFAULT_CAPABILITIES[role] ?? DEFAULT_CAPABILITIES.viewer;
  if (!overrides) return { ...base };
  return {
    canCreateProjects: overrides.canCreateProjects ?? base.canCreateProjects,
    canRunApps: overrides.canRunApps ?? base.canRunApps,
    canUseAgents: overrides.canUseAgents ?? base.canUseAgents,
    canRunCommands: overrides.canRunCommands ?? base.canRunCommands,
    monthlyBudgetUsd: overrides.monthlyBudgetUsd === undefined ? base.monthlyBudgetUsd : overrides.monthlyBudgetUsd,
  };
}
