import { CheckoutSession } from './types';

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void; on: (event: string, handler: (payload: unknown) => void) => void };
  }
}

const SCRIPT_SRC = 'https://checkout.razorpay.com/v1/checkout.js';

let scriptPromise: Promise<boolean> | null = null;

/** Loads the Razorpay widget once and caches the result. */
export function loadRazorpayScript(): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (window.Razorpay) return Promise.resolve(true);
  if (scriptPromise) return scriptPromise;

  scriptPromise = new Promise<boolean>((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${SCRIPT_SRC}"]`);
    if (existing) {
      existing.addEventListener('load', () => resolve(true));
      existing.addEventListener('error', () => resolve(false));
      return;
    }
    const script = document.createElement('script');
    script.src = SCRIPT_SRC;
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => {
      scriptPromise = null;
      resolve(false);
    };
    document.body.appendChild(script);
  });

  return scriptPromise;
}

export interface RazorpaySuccess {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

export interface OpenCheckoutHandlers {
  onSuccess: (response: RazorpaySuccess) => void;
  onDismiss: () => void;
  onFailure: (reason: { code?: string; description?: string }) => void;
}

/**
 * Opens the hosted Razorpay widget for a server-created order.
 * Nothing here is trusted — the backend re-verifies the signature before the
 * order is marked paid.
 */
export async function openRazorpayCheckout(
  session: CheckoutSession,
  handlers: OpenCheckoutHandlers,
): Promise<void> {
  const ready = await loadRazorpayScript();
  if (!ready || !window.Razorpay) {
    handlers.onFailure({
      description: 'Could not load the payment window. Check your connection and try again.',
    });
    return;
  }

  const checkout = new window.Razorpay({
    key: session.keyId,
    amount: session.amountInPaise,
    currency: session.currency,
    name: session.name,
    description: session.description,
    order_id: session.razorpayOrderId,
    prefill: session.prefill,
    notes: session.notes,
    theme: { color: session.themeColor },
    modal: {
      ondismiss: handlers.onDismiss,
      escape: true,
    },
    handler: (response: unknown) => handlers.onSuccess(response as RazorpaySuccess),
  });

  checkout.on('payment.failed', (payload: unknown) => {
    const error = (payload as { error?: { code?: string; description?: string } })?.error;
    handlers.onFailure({ code: error?.code, description: error?.description });
  });

  checkout.open();
}
