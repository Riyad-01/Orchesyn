import { describe, it, expect } from 'vitest';
import {
  sslczConfig, buildSessionParams, createGatewaySession, decideValidation,
  SSLCZ_SANDBOX_BASE, SSLCZ_LIVE_BASE,
} from './sslcommerz';

const sandbox = sslczConfig({});

describe('sslczConfig', () => {
  it('defaults to the public sandbox test store', () => {
    expect(sandbox).toEqual({ storeId: 'testbox', storePasswd: 'qwerty', base: SSLCZ_SANDBOX_BASE, live: false });
  });
  it('live mode without real creds is a hard error', () => {
    expect(() => sslczConfig({ SSLCZ_LIVE: '1' })).toThrow(/requires/);
  });
  it('live mode with creds targets securepay', () => {
    const c = sslczConfig({ SSLCZ_LIVE: '1', SSLCZ_STORE_ID: 's', SSLCZ_STORE_PASSWD: 'p' });
    expect(c.base).toBe(SSLCZ_LIVE_BASE);
    expect(c.live).toBe(true);
  });
});

describe('buildSessionParams', () => {
  const input = {
    tranId: 'osyn_abc12345', amountBdt: 1150, productName: 'OsynLearn paid (monthly)',
    customerName: 'Riyad', customerEmail: 'r@example.com', origin: 'https://osynlearn-bd.surge.sh',
  };
  it('builds a BDT-only, validator-friendly payload', () => {
    const p = buildSessionParams(input, sandbox);
    expect(p.currency).toBe('BDT');
    expect(p.total_amount).toBe('1150');
    expect(p.tran_id).toBe('osyn_abc12345');
    expect(p.success_url).toContain('/api/billing/sslcommerz/return');
    expect(p.ipn_url).toContain('/api/billing/sslcommerz/ipn');
    expect(p.product_profile).toBe('non-physical-goods');
  });
  it('rejects amounts under the gateway minimum', () => {
    expect(() => buildSessionParams({ ...input, amountBdt: 5 }, sandbox)).toThrow(/>= 10/);
  });
  it('rejects tran_ids over the 30-char gateway limit', () => {
    expect(() => buildSessionParams({ ...input, tranId: 'x'.repeat(31) }, sandbox)).toThrow(/30/);
  });
});

describe('createGatewaySession', () => {
  it('returns the hosted checkout URL on SUCCESS', async () => {
    const fake = (async () => new Response(JSON.stringify({
      status: 'SUCCESS', sessionkey: 'K1', GatewayPageURL: 'https://sandbox.sslcommerz.com/EasyCheckOut/K1',
    }))) as typeof fetch;
    const s = await createGatewaySession({ a: '1' }, sandbox, fake);
    expect(s).toEqual({ ok: true, sessionKey: 'K1', gatewayUrl: 'https://sandbox.sslcommerz.com/EasyCheckOut/K1' });
  });
  it('surfaces the gateway failure reason', async () => {
    const fake = (async () => new Response(JSON.stringify({ status: 'FAILED', failedreason: 'store deactive' }))) as typeof fetch;
    const s = await createGatewaySession({}, sandbox, fake);
    expect(s.ok).toBe(false);
    expect(s.failedReason).toBe('store deactive');
  });
});

describe('decideValidation — the only thing that can mark a payment paid', () => {
  const expected = { tranId: 'osyn_abc12345', amountBdt: 1150 };
  const good = { status: 'VALID', tran_id: 'osyn_abc12345', currency_type: 'BDT', currency_amount: '1150.00' };

  it('accepts VALID with matching tran_id, currency and full amount', () => {
    expect(decideValidation(good, expected)).toEqual({ paid: true, reason: 'validator confirmed' });
  });
  it('accepts VALIDATED (revalidation replay) too', () => {
    expect(decideValidation({ ...good, status: 'VALIDATED' }, expected).paid).toBe(true);
  });
  it('rejects anything else the gateway says', () => {
    expect(decideValidation({ ...good, status: 'INVALID_TRANSACTION' }, expected).paid).toBe(false);
  });
  it('rejects a val_id that belongs to a different checkout', () => {
    expect(decideValidation({ ...good, tran_id: 'osyn_other' }, expected).paid).toBe(false);
  });
  it('rejects short payment', () => {
    const d = decideValidation({ ...good, currency_amount: '115.00' }, expected);
    expect(d.paid).toBe(false);
    expect(d.reason).toContain('amount short');
  });
  it('rejects wrong currency', () => {
    expect(decideValidation({ ...good, currency_type: 'USD' }, expected).paid).toBe(false);
  });
  it('rejects a missing validator response', () => {
    expect(decideValidation({}, expected).paid).toBe(false);
  });
});
