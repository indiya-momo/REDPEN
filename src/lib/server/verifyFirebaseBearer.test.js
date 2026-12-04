import { describe, expect, it } from 'vitest';
import {
  parseBearerToken,
  verifyFirebaseBearer,
} from './verifyFirebaseBearer.js';

describe('parseBearerToken', () => {
  it('Bearer 토큰을 뽑는다', () => {
    expect(parseBearerToken('Bearer abc.def')).toBe('abc.def');
  });

  it('없으면 빈 문자열', () => {
    expect(parseBearerToken(undefined)).toBe('');
    expect(parseBearerToken('Basic x')).toBe('');
  });
});

describe('verifyFirebaseBearer', () => {
  it('헤더가 없으면 401', async () => {
    const r = await verifyFirebaseBearer({ headers: {} });
    expect(r).toEqual({ ok: false, status: 401, error: 'UNAUTHENTICATED' });
  });

  it('검증 실패면 401', async () => {
    const r = await verifyFirebaseBearer(
      { headers: { authorization: 'Bearer bad' } },
      {
        verifyIdToken: async () => {
          throw new Error('invalid');
        },
      },
    );
    expect(r.ok).toBe(false);
    expect(r.status).toBe(401);
  });

  it('검증 성공이면 ok', async () => {
    const r = await verifyFirebaseBearer(
      { headers: { authorization: 'Bearer good' } },
      { verifyIdToken: async () => ({ uid: 'u1' }) },
    );
    expect(r).toEqual({ ok: true });
  });
});
