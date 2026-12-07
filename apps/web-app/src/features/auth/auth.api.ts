import { ApiError, apiFetch } from '@/lib/api-client';
import type { AuthUser, LoginRequest, RegisterRequest } from './auth.types';

export async function getCurrentUser(): Promise<AuthUser | null> {
  try {
    return await apiFetch<AuthUser>('/api/auth/me');
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      return null;
    }
    throw error;
  }
}

export function login(payload: LoginRequest): Promise<AuthUser> {
  return apiFetch<AuthUser>('/api/auth/login', {
    method: 'POST',
    body: payload,
  });
}

export function register(payload: RegisterRequest): Promise<AuthUser> {
  return apiFetch<AuthUser>('/api/auth/register', {
    method: 'POST',
    body: payload,
  });
}

export async function logout(): Promise<void> {
  await apiFetch<undefined>('/api/auth/logout', {
    method: 'POST',
  });
}
