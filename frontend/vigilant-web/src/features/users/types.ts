export type UserRole = "ADMIN" | "INVESTIGATOR" | "MLE" | "OPS";
export type AccountStatus = "ACTIVE" | "INACTIVE" | "SUSPENDED";
export type TenantScope = "global" | "cc" | "ieee" | "vigilant_ecommerce";

export interface UserProductivity {
  alertsResolved: number;
  avgResolutionTimeMs: number;
  lastActiveAt: string;
}

export interface User {
  id: string;
  employeeId: string;
  firstName: string;
  lastName: string;
  email: string;
  role: UserRole;
  accountStatus: AccountStatus;
  tenant_scope: TenantScope;
  requiresPasswordChange: boolean;
  avatarUrl?: string | null;
  lastLoginAt?: string | null;
  createdAt: string;
  productivity?: UserProductivity;
}

export interface CreateUserRequest {
  firstName: string;
  lastName: string;
  emailPrefix: string;
  role: UserRole;
  tenant_scope?: TenantScope;
}

export interface AdminUpdateUserRequest {
  firstName: string;
  lastName: string;
  role: UserRole;
  accountStatus: AccountStatus;
  tenant_scope: TenantScope;
  avatarUrl?: string | null;
}

export interface UpdateMeRequest {
  firstName: string;
  lastName: string;
  phoneNumber?: string;
  avatarUrl?: string | null;
}

export interface UpdatePasswordRequest {
  newPassword: string;
}
