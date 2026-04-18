import { api } from "@/lib/api";
import type { LoginFormData, AuthResponse } from "../types";

export const authService = {
  login: async (data: LoginFormData): Promise<AuthResponse> => {
    const response = await api.post<AuthResponse>("/api/v1/auth/login", data);
    return response.data;
  },
};
