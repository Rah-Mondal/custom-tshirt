'use client';

import { create } from 'zustand';
import { apiDelete, apiGet, apiPatch, apiPost } from '@/lib/api';
import { Cart, OrderTotals } from '@/lib/types';

interface AddToCartInput {
  productId: number;
  size: string;
  quantity?: number;
  colorId?: number | null;
  customizationUuid?: string | null;
  templateId?: number | null;
}

interface CartState {
  cart: Cart | null;
  loading: boolean;
  /** Item id currently being mutated, so only that row shows a spinner. */
  pendingItemId: number | null;
  couponCode: string;
  couponError: string | null;

  fetch: (options?: { silent?: boolean }) => Promise<void>;
  add: (input: AddToCartInput) => Promise<void>;
  setQuantity: (itemId: number, quantity: number) => Promise<void>;
  remove: (itemId: number) => Promise<void>;
  clear: () => Promise<void>;
  applyCoupon: (code: string) => Promise<OrderTotals>;
  removeCoupon: () => Promise<void>;
  reset: () => void;
}

export const useCartStore = create<CartState>((set, get) => ({
  cart: null,
  loading: false,
  pendingItemId: null,
  couponCode: '',
  couponError: null,

  async fetch(options) {
    if (!options?.silent) set({ loading: true });
    try {
      const code = get().couponCode;
      const cart = await apiGet<Cart>('/api/cart', { query: { coupon: code || undefined } });
      set({ cart, couponError: cart.totals.couponMessage ?? null });
    } catch {
      set({ cart: null });
    } finally {
      set({ loading: false });
    }
  },

  async add(input) {
    const cart = await apiPost<Cart>('/api/cart/items', {
      productId: input.productId,
      size: input.size,
      quantity: input.quantity ?? 1,
      colorId: input.colorId ?? null,
      customizationUuid: input.customizationUuid ?? null,
      templateId: input.templateId ?? null,
    });
    set({ cart });
  },

  async setQuantity(itemId, quantity) {
    set({ pendingItemId: itemId });
    try {
      const cart = await apiPatch<Cart>(`/api/cart/items/${itemId}`, { quantity });
      set({ cart });
    } finally {
      set({ pendingItemId: null });
    }
  },

  async remove(itemId) {
    set({ pendingItemId: itemId });
    try {
      const cart = await apiDelete<Cart>(`/api/cart/items/${itemId}`);
      set({ cart });
    } finally {
      set({ pendingItemId: null });
    }
  },

  async clear() {
    const cart = await apiDelete<Cart>('/api/cart');
    set({ cart, couponCode: '', couponError: null });
  },

  async applyCoupon(code) {
    const result = await apiPost<{ coupon: { code: string }; totals: OrderTotals }>('/api/cart/coupon', {
      code,
    });
    set({ couponCode: result.coupon.code, couponError: null });
    await get().fetch({ silent: true });
    return result.totals;
  },

  async removeCoupon() {
    set({ couponCode: '', couponError: null });
    await get().fetch({ silent: true });
  },

  reset() {
    set({ cart: null, couponCode: '', couponError: null, pendingItemId: null });
  },
}));
