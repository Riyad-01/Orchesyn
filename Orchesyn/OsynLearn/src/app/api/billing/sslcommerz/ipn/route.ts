import { NextResponse } from 'next/server';
import { processGatewayCallback } from '@/lib/server/sslcommerz-callback';

export const dynamic = 'force-dynamic';

/** Server-to-server IPN from SSLCommerz. Validated against the validator API. */
export async function POST(req: Request) {
  const form = Object.fromEntries((await req.formData()).entries()) as Record<string, string>;
  const result = await processGatewayCallback(form);
  const status = result.outcome === 'unknown-checkout' ? 404 : 200;
  return NextResponse.json({ ok: result.outcome === 'paid' || result.outcome === 'already-paid', ...result }, { status });
}
