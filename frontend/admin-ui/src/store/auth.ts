'use client';

import { create } from 'zustand';
import { apiGet, apiPost, tokenStore } from '@/lib/api';
import { AdminUser } from '@/lib/types';

interface AuthResponse {
  user: AdminUser;
  accessToken: string;
  refreshToken: string;
}

interface AuthState {
  user: AdminUser | null;
  /** True until the first hydrate finishes, so the guard does not flash. */
  initialising: boolean;
  busy: boolean;

  hydrate: () => Promise<void>;
  login: (email: string, password: string) => Promise<AdminUser>;
  logout: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  initialising: true,
  busy: false,

  async hydrate() {
    if (!tokenStore.access) {
      set({ user: null, initialising: false });
      return;
    }
    try {
      const profile = await apiGet<AdminUser>('/api/auth/me');
      // A customer account must never get into the admin panel.
      if (profile.role !== 'admin' && profile.role !== 'staff') {
        tokenStore.clear();
        set({ user: null, initialising: false });
        return;
      }
      set({ user: profile, initialising: false });
    } catch {
      tokenStore.clear();
      set({ user: null, initialising: false });
    }
  },

  async login(email, password) {
    set({ busy: true });
    try {
      // This endpoint refuses accounts without a staff/admin role.
      const result = await apiPost<AuthResponse>(
        '/api/auth/admin/login',
        { email, password },
        { anonymous: true },
      );
      tokenStore.set(result.accessToken, result.refreshToken);
      set({ user: result.user });
      return result.user;
    } finally {
      set({ busy: false });
    }
  },

  async logout() {
    try {
      await apiPost('/api/auth/logout', { refreshToken: tokenStore.refresh });
    } catch {
      // Clearing locally matters more than the server round-trip.
    }
    tokenStore.clear();
    set({ user: null });
  },
}));
