export type UserRole = 'ADMIN' | 'INVESTIGATOR' | 'MLE' | 'OPS';

export type AccountStatus = 'ACTIVE' | 'SUSPENDED';

export interface User {
  id: string;
  employeeId: string;
  firstName: string;
  lastName: string;
  email: string;
  phoneNumber?: string;
  avatarUrl?: string;
  role: UserRole;
  accountStatus: AccountStatus;
  requiresPasswordChange: boolean;
  lastLoginAt?: string;
  createdAt: string;
}

export interface LoginResponse {
  token: string;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface CreateUserRequest {
  firstName: string;
  lastName: string;
  emailPrefix: string;
  role: UserRole;
}

export interface ChangePasswordRequest {
  newPassword: string;
}