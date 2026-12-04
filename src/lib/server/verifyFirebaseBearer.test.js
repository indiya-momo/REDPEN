import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  parseBearerToken,
  verifyFirebaseBearer,
} from './verifyFirebaseBearer.js';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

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
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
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
    expect(log).toHaveBeenCalledTimes(1);
    expect(log.mock.calls[0][0]).toBe('[verifyFirebaseBearer:verify]');
    expect(String(log.mock.calls[0][1])).toContain('invalid');
    expect(JSON.stringify(log.mock.calls[0])).not.toContain('Bearer bad');
  });

  it('검증 실패 로그에 토큰·private_key 를 넣지 않는다', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const err = new Error(
      'aud mismatch eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.aaa.bbb "private_key":"-----BEGIN PRIVATE KEY-----\\nabc\\n-----END PRIVATE KEY-----\\n"',
    );
    err.code = 'auth/argument-error';
    const r = await verifyFirebaseBearer(
      { headers: { authorization: 'Bearer eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.aaa.bbb' } },
      { verifyIdToken: async () => { throw err; } },
    );
    expect(r.status).toBe(401);
    const line = String(log.mock.calls[0][1]);
    expect(log.mock.calls[0][0]).toBe('[verifyFirebaseBearer:verify]');
    expect(line).toContain('auth/argument-error');
    expect(line).toContain('aud mismatch');
    expect(line).not.toMatch(/eyJhbGciOiJSUzI1Ni/);
    expect(line).not.toContain('BEGIN PRIVATE KEY');
    expect(line).toContain('[redacted-jwt]');
    expect(line).toContain('"private_key":"[redacted]"');
  });

  it('서비스 계정 JSON 파싱 실패는 init 접두어로 남긴다', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.stubEnv('FIREBASE_SERVICE_ACCOUNT', '{');
    vi.stubEnv('FIREBASE_CLIENT_EMAIL', '');
    vi.stubEnv('FIREBASE_PRIVATE_KEY', '');
    const r = await verifyFirebaseBearer({
      headers: { authorization: 'Bearer tok' },
    });
    expect(r).toEqual({ ok: false, status: 401, error: 'UNAUTHENTICATED' });
    expect(log.mock.calls[0][0]).toBe('[verifyFirebaseBearer:init]');
    expect(String(log.mock.calls[0][1])).toMatch(/JSON|Unexpected/i);
    expect(JSON.stringify(log.mock.calls[0])).not.toContain('Bearer tok');
  });

  it('검증 성공이면 ok', async () => {
    const r = await verifyFirebaseBearer(
      { headers: { authorization: 'Bearer good' } },
      { verifyIdToken: async () => ({ uid: 'u1' }) },
    );
    expect(r).toEqual({ ok: true });
  });
});
