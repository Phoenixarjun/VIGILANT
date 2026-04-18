import { create } from 'zustand';
import Cookies from 'js-cookie';
import { api } from '@/lib/api';
import { authService } from '@/features/auth/api/auth.service';
import type { User, LoginRequest, ChangePasswordRequest } from '@/types/auth';

interface AuthState {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  isInitialized: boolean;
  error: string | null;
  login: (credentials: LoginRequest) => Promise<boolean>;
  logout: () => void;
  clearError: () => void;
  fetchCurrentUser: () => Promise<void>;
  updatePassword: (newPassword: string) => Promise<void>;
  updateRequiresPasswordChange: (value: boolean) => void;
  initializeAuth: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  isAuthenticated: false,
  isLoading: false,
  isInitialized: false,
  error: null,

  login: async (credentials: LoginRequest) => {
    set({ isLoading: true, error: null });
    try {
      // Temporary cast LoginRequest to LoginFormData since they are identical
      const response = await authService.login({
        email: credentials.email,
        password: credentials.password
      });
      const token = response.token;
      
      Cookies.set('auth_token', token, { expires: 1, path: '/' });
      
      await get().fetchCurrentUser();
      
      set({ isAuthenticated: true, isLoading: false });
      return get().user?.requiresPasswordChange ?? false;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Login failed';
      set({ error: message, isLoading: false });
      throw error;
    }
  },

  logout: () => {
    Cookies.remove('auth_token');
    set({ user: null, isAuthenticated: false, error: null });
    window.location.href = '/login';
  },

  clearError: () => set({ error: null }),

  fetchCurrentUser: async () => {
    try {
      const response = await api.get<User>('/api/v1/users/me');
      set({ user: response.data });
    } catch (error) {
      set({ user: null });
    }
  },

  updatePassword: async (newPassword: string) => {
    set({ isLoading: true, error: null });
    try {
      await api.put('/api/v1/users/me/password', { newPassword } as ChangePasswordRequest);
      set({ 
        user: get().user ? { ...get().user!, requiresPasswordChange: false } : null,
        isLoading: false 
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Password update failed';
      set({ error: message, isLoading: false });
      throw error;
    }
  },

  updateRequiresPasswordChange: (value: boolean) => {
    set({ 
      user: get().user ? { ...get().user!, requiresPasswordChange: value } : null 
    });
  },

  initializeAuth: async () => {
    const token = Cookies.get('auth_token');
    if (!token) {
      set({ isInitialized: true, user: null, isAuthenticated: false });
      return;
    }

    try {
      const response = await api.get<User>('/api/v1/users/me');
      set({ user: response.data, isAuthenticated: true });
    } catch {
      Cookies.remove("auth_token");
      set({ user: null, isAuthenticated: false });
    } finally {
      set({ isInitialized: true });
    }
  },
}));
