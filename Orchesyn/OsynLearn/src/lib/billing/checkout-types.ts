import type { Currency } from '@/lib/billing/plans';

/**
 * Checkout session shape, shared by the API routes and server-side billing
 * helpers. Lives in lib (not under app/api) so the static export — which
 * temporarily moves src/app/api aside — still typechecks.
 */
export interface CheckoutSession {
  id: string;
  userId: string;
  offer: string;
  currency: Currency;
  amountLabel: string;
  status: 'pending' | 'succeeded' | 'failed' | 'refunded' | 'cancelled';
  createdAt: string;
}
