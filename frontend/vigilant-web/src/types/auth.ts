export type UserRole = 'ADMIN' | 'INVESTIGATOR' | 'MLE' | 'OPS';

export interface User {
  id: string;
  email: string;
  role: UserRole;
  createdAt: string;
}

export interface LoginResponse {
  token: string;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface RegisterRequest {
  email: string;
  password: string;
  role: UserRole;
}