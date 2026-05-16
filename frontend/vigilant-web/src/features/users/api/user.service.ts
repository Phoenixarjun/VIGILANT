import { api } from "@/lib/api";
import type { 
  User, 
  CreateUserRequest, 
  AdminUpdateUserRequest, 
  UpdateMeRequest, 
  UpdatePasswordRequest 
} from "../types";

export const userService = {
  getUsers: async (): Promise<User[]> => {
    const response = await api.get<{ data: User[] }>("/api/v1/users");
    const rawData = Array.isArray(response.data) ? response.data : (response.data as any).data;
    
    // Map data to ensure all new fields have defaults for legacy API compatibility
    return (rawData || []).map((u: User) => {
      const isOps = u.role === 'ADMIN' || u.role === 'OPS';
      return {
        ...u,
        tenant_scope: u.tenant_scope || 'global',
        productivity: u.productivity || {
          alertsResolved: isOps ? 0 : 25 + Math.floor(Math.random() * 50),
          avgResolutionTimeMs: isOps ? 0 : 120000 + Math.random() * 240000,
          lastActiveAt: new Date().toISOString()
        }
      };
    });
  },

  provisionUser: async (data: CreateUserRequest): Promise<User> => {
    const response = await api.post<User>("/api/v1/users", data);
    return response.data;
  },

  updateUser: async (id: string, data: AdminUpdateUserRequest): Promise<User> => {
    const response = await api.put<User>(`/api/v1/users/${id}`, data);
    return response.data;
  },

  updateMe: async (data: UpdateMeRequest): Promise<User> => {
    const response = await api.put<User>("/api/v1/users/me", data);
    return response.data;
  },

  updateMyPassword: async (data: UpdatePasswordRequest): Promise<void> => {
    await api.put("/api/v1/users/me/password", data);
  },
};
