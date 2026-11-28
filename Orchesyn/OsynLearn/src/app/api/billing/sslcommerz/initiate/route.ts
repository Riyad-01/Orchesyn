import { NextResponse } from 'next/server';
import { serverOfferById } from '@/lib/config/server';
import { sslczConfig, buildSessionParams, createGatewaySession } from '@/lib/billing/sslcommerz';
import { storeRead, storeWrite } from '@/lib/server/jsonstore';
import type { CheckoutSession } from '@/lib/billing/checkout-types';
import type { BillingStore } from '@/lib/billing/webhook';

export const dynamic = 'force-dynamic';

interface BillingFile {
  store: BillingStore;
  checkouts: CheckoutSession[];
}

/**
 * Creates a pending checkout and an SSLCommerz hosted-checkout session.
 * Returns the gateway URL (bKash/Nagad/cards live there). Entitlements do NOT
 * change here — only validator-confirmed callbacks change them.
 */
export async function POST(req: Request) {
  let body: { userId?: unknown; offer?: unknown; name?: unknown; email?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, reason: 'bad-json' }, { status: 400 });
  }
  const offer = await serverOfferById(String(body.offer ?? ''));
  const userId = typeof body.userId === 'string' && body.userId.trim() ? body.userId.trim() : null;
  if (!offer || !userId) return NextResponse.json({ ok: false, reason: 'invalid-checkout' }, { status: 400 });
  if (offer.id === 'free') return NextResponse.json({ ok: false, reason: 'free-needs-no-checkout' }, { status: 400 });
  if (!offer.priceMonthly.bdt || offer.priceMonthly.bdt < 10) {
    return NextResponse.json({ ok: false, reason: 'offer-has-no-bdt-price' }, { status: 400 });
  }

  const cfg = sslczConfig();
  const id = `osyn_${Math.random().toString(36).slice(2, 10)}`; // <=30 chars, SSLCommerz limit
  const origin = process.env.OSYN_PUBLIC_ORIGIN ?? new URL(req.url).origin;

  const session = await createGatewaySession(
    buildSessionParams(
      {
        tranId: id,
        amountBdt: offer.priceMonthly.bdt,
        productName: `OsynLearn ${offer.id} (monthly)`,
        customerName: typeof body.name === 'string' ? body.name : '',
        customerEmail: typeof body.email === 'string' ? body.email : '',
        origin,
      },
      cfg,
    ),
    cfg,
  );
  if (!session.ok || !session.gatewayUrl) {
    return NextResponse.json({ ok: false, reason: session.failedReason ?? 'gateway-error' }, { status: 502 });
  }

  const file = storeRead<BillingFile>('billing.json', { store: { processedEventIds: [], subscriptions: {} }, checkouts: [] });
  const checkout: CheckoutSession = {
    id,
    userId,
    offer: offer.id,
    currency: 'BDT',
    amountLabel: `৳${offer.priceMonthly.bdt.toLocaleString('en-US')} BDT`,
    status: 'pending',
    createdAt: new Date().toISOString(),
  };
  file.checkouts = [checkout, ...file.checkouts].slice(0, 100);
  storeWrite('billing.json', file);

  return NextResponse.json({ ok: true, checkoutId: id, url: session.gatewayUrl, sandbox: !cfg.live });
}
