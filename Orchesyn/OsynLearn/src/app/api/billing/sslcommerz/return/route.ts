import { NextResponse } from 'next/server';
import { processGatewayCallback } from '@/lib/server/sslcommerz-callback';

export const dynamic = 'force-dynamic';

/**
 * Browser lands here after the hosted checkout (success/fail/cancel URLs).
 * The redirect itself proves nothing — we re-validate server-side exactly like
 * the IPN, then send the user to /pricing with an honest outcome flag.
 */
export async function POST(req: Request) {
  const form = Object.fromEntries((await req.formData()).entries()) as Record<string, string>;
  const result = await processGatewayCallback(form);
  const flag =
    result.outcome === 'paid' || result.outcome === 'already-paid' ? 'success'
    : result.outcome === 'cancelled' ? 'cancelled'
    : 'failed';
  return NextResponse.redirect(new URL(`/pricing?payment=${flag}`, req.url), 303);
}

/** Some gateway flows GET the cancel URL. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const outcome = url.searchParams.get('outcome') === 'cancel' ? 'cancelled' : 'failed';
  return NextResponse.redirect(new URL(`/pricing?payment=${outcome}`, req.url), 303);
}
