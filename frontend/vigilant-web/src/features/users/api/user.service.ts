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
    const response = await api.get<{ data: User[] | User[] }>("/api/v1/users");
    // Supporting both wrapped `{ data: [] }` and bare `[]` representations temporarily across environments
    return Array.isArray(response.data) ? response.data : response.data.data;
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
