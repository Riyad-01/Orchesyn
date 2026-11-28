/**
 * SSLCommerz gateway integration (bKash / Nagad / Rocket / cards, in taka).
 *
 * MASTERPLAN Phase 0, Move 3: "own the wallet". Design rules inherited from
 * the billing architecture:
 *   - The client checkout screen is decoration. Entitlements change ONLY after
 *     a server-to-server call to the SSLCommerz VALIDATOR API confirms the
 *     payment (never trust the browser redirect or client-side "success").
 *   - Sandbox by default. Live mode requires explicit env configuration
 *     (SSLCZ_LIVE=1 + real store credentials) — a deliberate release step.
 *
 * Public sandbox test store (documented by SSLCommerz, not a secret):
 * store_id "testbox" / store_passwd "qwerty".
 */

export interface SslczConfig {
  storeId: string;
  storePasswd: string;
  base: string; // gateway origin
  live: boolean;
}

export const SSLCZ_SANDBOX_BASE = 'https://sandbox.sslcommerz.com';
export const SSLCZ_LIVE_BASE = 'https://securepay.sslcommerz.com';

/** Resolve config from env. Live mode without real creds is a hard error. */
export function sslczConfig(env: Record<string, string | undefined> = process.env): SslczConfig {
  const live = env.SSLCZ_LIVE === '1';
  const storeId = env.SSLCZ_STORE_ID ?? (live ? '' : 'testbox');
  const storePasswd = env.SSLCZ_STORE_PASSWD ?? (live ? '' : 'qwerty');
  if (live && (!storeId || !storePasswd)) {
    throw new Error('SSLCZ_LIVE=1 requires SSLCZ_STORE_ID and SSLCZ_STORE_PASSWD');
  }
  return { storeId, storePasswd, base: live ? SSLCZ_LIVE_BASE : SSLCZ_SANDBOX_BASE, live };
}

export interface SessionInput {
  /** our checkout id — becomes tran_id, ties gateway events back to the session */
  tranId: string;
  /** whole-taka amount; SSLCommerz only makes sense in BDT */
  amountBdt: number;
  productName: string;
  customerName: string;
  customerEmail: string;
  /** absolute origin for redirect URLs, e.g. https://osynlearn-bd.surge.sh */
  origin: string;
}

/** Pure + testable: the exact form fields posted to the gateway. */
export function buildSessionParams(input: SessionInput, cfg: SslczConfig): Record<string, string> {
  if (!Number.isFinite(input.amountBdt) || input.amountBdt < 10) {
    throw new Error('amountBdt must be a finite number >= 10 (SSLCommerz minimum)');
  }
  if (!input.tranId || input.tranId.length > 30) {
    throw new Error('tranId required, max 30 chars (SSLCommerz limit)');
  }
  return {
    store_id: cfg.storeId,
    store_passwd: cfg.storePasswd,
    total_amount: String(input.amountBdt),
    currency: 'BDT',
    tran_id: input.tranId,
    success_url: `${input.origin}/api/billing/sslcommerz/return?outcome=success`,
    fail_url: `${input.origin}/api/billing/sslcommerz/return?outcome=fail`,
    cancel_url: `${input.origin}/api/billing/sslcommerz/return?outcome=cancel`,
    ipn_url: `${input.origin}/api/billing/sslcommerz/ipn`,
    shipping_method: 'NO',
    product_name: input.productName,
    product_category: 'Education',
    product_profile: 'non-physical-goods',
    cus_name: input.customerName || 'OsynLearn learner',
    cus_email: input.customerEmail || 'unknown@osynlearn.example',
    cus_add1: 'Bangladesh',
    cus_city: 'Dhaka',
    cus_country: 'Bangladesh',
    cus_phone: '01700000000',
  };
}

export interface GatewaySession {
  ok: boolean;
  sessionKey?: string;
  gatewayUrl?: string;
  failedReason?: string;
}

/** POST the session request; returns the hosted-checkout URL the user visits. */
export async function createGatewaySession(
  params: Record<string, string>,
  cfg: SslczConfig,
  fetchImpl: typeof fetch = fetch,
): Promise<GatewaySession> {
  const res = await fetchImpl(`${cfg.base}/gwprocess/v4/api.php`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(params).toString(),
  });
  if (!res.ok) return { ok: false, failedReason: `gateway http ${res.status}` };
  const data = (await res.json()) as {
    status?: string; sessionkey?: string; GatewayPageURL?: string; failedreason?: string;
  };
  if (data.status !== 'SUCCESS' || !data.GatewayPageURL) {
    return { ok: false, failedReason: data.failedreason || `status ${data.status ?? 'unknown'}` };
  }
  return { ok: true, sessionKey: data.sessionkey, gatewayUrl: data.GatewayPageURL };
}

export interface ValidatorResponse {
  status?: string; // VALID | VALIDATED | INVALID_TRANSACTION | ...
  tran_id?: string;
  amount?: string;
  currency_type?: string;
  currency_amount?: string;
  val_id?: string;
  bank_tran_id?: string;
  card_issuer?: string;
}

/** Server-to-server proof call. This is the ONLY thing that can mark a payment paid. */
export async function fetchValidation(
  valId: string,
  cfg: SslczConfig,
  fetchImpl: typeof fetch = fetch,
): Promise<ValidatorResponse> {
  const qs = new URLSearchParams({
    val_id: valId, store_id: cfg.storeId, store_passwd: cfg.storePasswd,
    format: 'json', v: '1',
  });
  const res = await fetchImpl(`${cfg.base}/validator/api/validationserverAPI.php?${qs}`);
  if (!res.ok) return { status: `http ${res.status}` };
  return (await res.json()) as ValidatorResponse;
}

export interface ValidationDecision {
  paid: boolean;
  reason: string;
}

/** Pure + testable: does the validator response prove THIS checkout was paid in full? */
export function decideValidation(
  resp: ValidatorResponse,
  expected: { tranId: string; amountBdt: number },
): ValidationDecision {
  if (resp.status !== 'VALID' && resp.status !== 'VALIDATED') {
    return { paid: false, reason: `validator status ${resp.status ?? 'missing'}` };
  }
  if (resp.tran_id !== expected.tranId) {
    return { paid: false, reason: 'tran_id mismatch' };
  }
  if (resp.currency_type && resp.currency_type !== 'BDT') {
    return { paid: false, reason: `unexpected currency ${resp.currency_type}` };
  }
  const paidAmount = Number(resp.currency_amount ?? resp.amount ?? 'NaN');
  if (!Number.isFinite(paidAmount) || paidAmount + 1e-6 < expected.amountBdt) {
    return { paid: false, reason: `amount short: got ${resp.currency_amount ?? resp.amount}, want ${expected.amountBdt}` };
  }
  return { paid: true, reason: 'validator confirmed' };
}
