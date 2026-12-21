'use client';

import { create } from 'zustand';
import { apiGet, apiPatch, apiPost, clearCartSession, getCartSession, tokenStore } from '@/lib/api';
import { Address, AddressInput, User } from '@/lib/types';

interface AuthResponse {
  user: User;
  accessToken: string;
  refreshToken: string;
}

interface RegisterPayload {
  name: string;
  email: string;
  phone: string;
  password: string;
  address?: AddressInput;
}

interface AuthState {
  user: User | null;
  addresses: Address[];
  /** True until the first `hydrate()` finishes, so guards do not flash. */
  initialising: boolean;
  busy: boolean;

  hydrate: () => Promise<void>;
  login: (email: string, password: string) => Promise<User>;
  register: (payload: RegisterPayload) => Promise<User>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  updateProfile: (payload: { name?: string; phone?: string }) => Promise<void>;
  setAddresses: (addresses: Address[]) => void;
}

/**
 * After signing in we hand the guest cart session to the API so anything the
 * shopper customised before logging in follows them into their account.
 */
async function adoptGuestWork() {
  const sessionId = getCartSession();
  if (!sessionId) return;
  try {
    await apiPost('/api/cart/merge', { sessionId });
  } catch {
    // A missing guest cart is perfectly normal — nothing to merge.
  }
  clearCartSession();
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  addresses: [],
  initialising: true,
  busy: false,

  async hydrate() {
    if (!tokenStore.access) {
      set({ user: null, addresses: [], initialising: false });
      return;
    }
    try {
      const profile = await apiGet<User & { addresses: Address[] }>('/api/auth/me');
      set({ user: profile, addresses: profile.addresses ?? [], initialising: false });
    } catch {
      tokenStore.clear();
      set({ user: null, addresses: [], initialising: false });
    }
  },

  async login(email, password) {
    set({ busy: true });
    try {
      const result = await apiPost<AuthResponse>('/api/auth/login', { email, password }, { anonymous: true });
      tokenStore.set(result.accessToken, result.refreshToken);
      await adoptGuestWork();
      await get().refreshProfile();
      return result.user;
    } finally {
      set({ busy: false });
    }
  },

  async register(payload) {
    set({ busy: true });
    try {
      const result = await apiPost<AuthResponse>('/api/auth/register', payload, { anonymous: true });
      tokenStore.set(result.accessToken, result.refreshToken);
      await adoptGuestWork();
      await get().refreshProfile();
      return result.user;
    } finally {
      set({ busy: false });
    }
  },

  async logout() {
    try {
      await apiPost('/api/auth/logout', { refreshToken: tokenStore.refresh });
    } catch {
      // Signing out locally matters more than the server round-trip.
    }
    tokenStore.clear();
    set({ user: null, addresses: [] });
  },

  async refreshProfile() {
    try {
      const profile = await apiGet<User & { addresses: Address[] }>('/api/auth/me');
      set({ user: profile, addresses: profile.addresses ?? [] });
    } catch {
      set({ user: null, addresses: [] });
    }
  },

  async updateProfile(payload) {
    const user = await apiPatch<User>('/api/auth/me', payload);
    set({ user });
  },

  setAddresses(addresses) {
    set({ addresses });
  },
}));
