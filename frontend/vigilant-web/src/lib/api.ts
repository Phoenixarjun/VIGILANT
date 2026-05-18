import Cookies from 'js-cookie';
import axios, { type AxiosError, type InternalAxiosRequestConfig } from 'axios';
import { env } from '@/config/env';

export const api = axios.create({
  baseURL: env.NEXT_PUBLIC_API_GATEWAY_URL,
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use(
  async (config: InternalAxiosRequestConfig) => {
    let token: string | undefined;

    if (typeof window === 'undefined') {
      // Server-side: use next/headers
      try {
        const { cookies } = await import('next/headers');
        const cookieStore = await cookies();
        token = cookieStore.get('auth_token')?.value;
      } catch (error) {
        console.error('Error accessing server-side cookies:', error);
      }
    } else {
      // Client-side: use js-cookie
      token = Cookies.get('auth_token');
    }

    if (token && config.headers) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error: AxiosError) => {
    return Promise.reject(error);
  }
);

api.interceptors.response.use(
  (response) => response,
  (error: AxiosError) => {
    const status = error.response?.status;
    
    if (status === 401) {
      Cookies.remove('auth_token');
      if (typeof window !== 'undefined') {
        const currentPath = window.location.pathname;
        if (currentPath !== '/login') {
          window.location.href = '/login';
        }
      }
    }
    
    let message = 'An error occurred';
    
    if (error.response?.data && typeof error.response.data === 'object') {
      const data = error.response.data as Record<string, unknown>;
      if ('message' in data && typeof data.message === 'string') {
        message = data.message;
      }
    } else if (error.message) {
      message = error.message;
    }
    
    if (status === 401) {
      message = 'Invalid email or password';
    } else if (status === 403) {
      message = 'Access denied';
    } else if (!message || message === 'An error occurred') {
      message = 'Request failed. Please try again.';
    }
    
    return Promise.reject(new Error(message));
  }
);