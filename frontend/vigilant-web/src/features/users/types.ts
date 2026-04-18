export interface User {
  id: string;
  employeeId: string;
  firstName: string;
  lastName: string;
  email: string;
  role: "ADMIN" | "INVESTIGATOR" | "MLE" | "OPS";
  accountStatus: "ACTIVE" | "INACTIVE" | "SUSPENDED";
  requiresPasswordChange: boolean;
  avatarUrl?: string | null;
  lastLoginAt?: string | null;
  createdAt: string;
}

export interface CreateUserRequest {
  firstName: string;
  lastName: string;
  emailPrefix: string;
  role: "ADMIN" | "INVESTIGATOR" | "MLE" | "OPS";
}

export interface AdminUpdateUserRequest {
  firstName: string;
  lastName: string;
  role: "ADMIN" | "INVESTIGATOR" | "MLE" | "OPS";
  accountStatus: "ACTIVE" | "INACTIVE" | "SUSPENDED";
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
