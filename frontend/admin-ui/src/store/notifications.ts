'use client';

import { create } from 'zustand';
import { io, Socket } from 'socket.io-client';
import { SOCKET_URL, apiGet, apiPost, tokenStore } from '@/lib/api';
import { AdminNotification } from '@/lib/types';

interface NotificationState {
  items: AdminNotification[];
  unreadCount: number;
  connected: boolean;
  socket: Socket | null;
  /** Set when a brand new order lands, so the UI can play a chime/toast once. */
  lastIncoming: { orderNumber: string; customerName: string; grandTotal: number } | null;

  fetch: () => Promise<void>;
  connect: () => void;
  disconnect: () => void;
  markRead: (ids: number[]) => Promise<void>;
  markAllRead: () => Promise<void>;
  clearIncoming: () => void;
}

export const useNotificationStore = create<NotificationState>((set, get) => ({
  items: [],
  unreadCount: 0,
  connected: false,
  socket: null,
  lastIncoming: null,

  async fetch() {
    try {
      const result = await apiGet<{ items: AdminNotification[]; unreadCount: number }>(
        '/api/admin/notifications',
        { query: { limit: 40 } },
      );
      set({ items: result.items, unreadCount: result.unreadCount });
    } catch {
      // The bell is non-critical — a failed poll should not break the page.
    }
  },

  /**
   * Opens the socket so new orders appear without a refresh.
   * The token is sent in the handshake; the server joins us to the admin room.
   */
  connect() {
    if (get().socket) return;
    const token = tokenStore.access;
    if (!token) return;

    const socket = io(SOCKET_URL, {
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 10,
      reconnectionDelay: 2000,
    });

    socket.on('connect', () => set({ connected: true }));
    socket.on('disconnect', () => set({ connected: false }));
    socket.on('connect_error', () => set({ connected: false }));

    socket.on('notification:new', (payload: AdminNotification) => {
      set((state) => ({
        items: [payload, ...state.items].slice(0, 50),
        unreadCount: state.unreadCount + 1,
      }));
    });

    socket.on(
      'order:new',
      (payload: { orderNumber: string; customerName: string; grandTotal: number }) => {
        set({ lastIncoming: payload });
      },
    );

    set({ socket });
  },

  disconnect() {
    const socket = get().socket;
    if (socket) {
      socket.removeAllListeners();
      socket.disconnect();
    }
    set({ socket: null, connected: false });
  },

  async markRead(ids) {
    if (!ids.length) return;
    set((state) => ({
      items: state.items.map((item) => (ids.includes(item.id) ? { ...item, isRead: true } : item)),
      unreadCount: Math.max(0, state.unreadCount - ids.length),
    }));
    await apiPost('/api/admin/notifications/read', { ids }).catch(() => undefined);
  },

  async markAllRead() {
    set((state) => ({
      items: state.items.map((item) => ({ ...item, isRead: true })),
      unreadCount: 0,
    }));
    await apiPost('/api/admin/notifications/read-all').catch(() => undefined);
  },

  clearIncoming() {
    set({ lastIncoming: null });
  },
}));
