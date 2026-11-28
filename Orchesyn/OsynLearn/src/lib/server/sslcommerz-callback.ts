/**
 * Shared processor for SSLCommerz callbacks (browser return + server IPN).
 *
 * Proof chain: callback carries val_id -> we call the VALIDATOR API ourselves
 * -> decideValidation checks status/tran_id/currency/amount against OUR
 * checkout record -> only then a 'checkout.succeeded' event is applied
 * (idempotent by val_id, so return + IPN double-delivery is harmless).
 */
import { applyEvent, type BillingEvent, type BillingStore } from '@/lib/billing/webhook';
import { offerById } from '@/lib/billing/plans';
import { sslczConfig, fetchValidation, decideValidation } from '@/lib/billing/sslcommerz';
import { storeRead, storeWrite } from '@/lib/server/jsonstore';
import type { CheckoutSession } from '@/app/api/billing/checkout/route';

interface BillingFile {
  store: BillingStore;
  checkouts: CheckoutSession[];
}

const read = (): BillingFile =>
  storeRead<BillingFile>('billing.json', { store: { processedEventIds: [], subscriptions: {} }, checkouts: [] });

export interface CallbackResult {
  outcome: 'paid' | 'already-paid' | 'rejected' | 'failed' | 'cancelled' | 'unknown-checkout';
  detail: string;
  checkoutId?: string;
}

export async function processGatewayCallback(form: Record<string, string>): Promise<CallbackResult> {
  const tranId = form.tran_id ?? '';
  const file = read();
  const checkout = file.checkouts.find((c) => c.id === tranId);
  if (!checkout) return { outcome: 'unknown-checkout', detail: `no checkout ${tranId || '(missing tran_id)'}` };

  const gwStatus = (form.status ?? '').toUpperCase();
  if (gwStatus === 'CANCELLED') {
    checkout.status = 'cancelled';
    storeWrite('billing.json', file);
    return { outcome: 'cancelled', detail: 'user cancelled at gateway', checkoutId: checkout.id };
  }
  if (gwStatus === 'FAILED') {
    checkout.status = 'failed';
    storeWrite('billing.json', file);
    return { outcome: 'failed', detail: 'gateway reported failure', checkoutId: checkout.id };
  }

  const valId = form.val_id ?? '';
  if (!valId) return { outcome: 'rejected', detail: 'no val_id — cannot verify', checkoutId: checkout.id };

  const offer = offerById(checkout.offer);
  if (!offer) return { outcome: 'rejected', detail: `unknown offer ${checkout.offer}`, checkoutId: checkout.id };

  const cfg = sslczConfig();
  const validation = await fetchValidation(valId, cfg);
  const decision = decideValidation(validation, { tranId: checkout.id, amountBdt: offer.priceMonthly.bdt });
  if (!decision.paid) {
    checkout.status = 'failed';
    storeWrite('billing.json', file);
    return { outcome: 'rejected', detail: decision.reason, checkoutId: checkout.id };
  }

  const event: BillingEvent = {
    id: `sslcz_${valId}`, // idempotency key — same val_id never applies twice
    type: 'checkout.succeeded',
    userId: checkout.userId,
    offer: checkout.offer,
    chargeId: validation.bank_tran_id ?? valId,
    periodEnd: new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString(),
    currency: 'BDT',
    amount: offer.priceMonthly.bdt,
    at: new Date().toISOString(),
  };
  const result = applyEvent(file.store, event);
  file.store = result.store;
  checkout.status = 'succeeded';
  storeWrite('billing.json', file);
  return {
    outcome: result.applied ? 'paid' : 'already-paid',
    detail: `validator confirmed ৳${offer.priceMonthly.bdt} via ${validation.card_issuer ?? 'gateway'}`,
    checkoutId: checkout.id,
  };
}
