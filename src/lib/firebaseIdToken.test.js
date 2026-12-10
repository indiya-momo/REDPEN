import { describe, expect, it, vi, beforeEach } from 'vitest';

const getFirebaseAuth = vi.fn();

vi.mock('./firebaseAuth.js', () => ({
  getFirebaseAuth: () => getFirebaseAuth(),
}));

describe('getFirebaseIdToken', () => {
  beforeEach(() => {
    getFirebaseAuth.mockReset();
  });

  it('authStateReady 뒤에 currentUser를 읽는다', async () => {
    const order = [];
    const user = {
      getIdToken: vi.fn(async (force) => {
        order.push(`token:${Boolean(force)}`);
        return 'id-tok';
      }),
    };
    getFirebaseAuth.mockReturnValue({
      authStateReady: async () => {
        order.push('ready');
      },
      currentUser: user,
      onAuthStateChanged: vi.fn(),
    });
    const { getFirebaseIdToken } = await import('./firebaseIdToken.js');
    await expect(getFirebaseIdToken()).resolves.toBe('id-tok');
    expect(order).toEqual(['ready', 'token:false']);
  });

  it('authStateReady가 없으면 onAuthStateChanged 첫 호출을 기다린다', async () => {
    const order = [];
    const user = {
      getIdToken: vi.fn(async () => {
        order.push('token');
        return 'id-tok';
      }),
    };
    getFirebaseAuth.mockReturnValue({
      currentUser: user,
      onAuthStateChanged: (cb) => {
        order.push('subscribe');
        queueMicrotask(() => {
          order.push('emit');
          cb(user);
        });
        return () => {
          order.push('unsub');
        };
      },
    });
    const { getFirebaseIdToken } = await import('./firebaseIdToken.js');
    await expect(getFirebaseIdToken()).resolves.toBe('id-tok');
    expect(order).toEqual(['subscribe', 'emit', 'unsub', 'token']);
  });

  it('forceRefresh면 getIdToken(true)를 부른다', async () => {
    const user = {
      getIdToken: vi.fn(async () => 'fresh'),
    };
    getFirebaseAuth.mockReturnValue({
      authStateReady: async () => {},
      currentUser: user,
    });
    const { getFirebaseIdToken } = await import('./firebaseIdToken.js');
    await expect(getFirebaseIdToken(true)).resolves.toBe('fresh');
    expect(user.getIdToken).toHaveBeenCalledWith(true);
  });

  it('로그아웃이면 빈 문자열', async () => {
    getFirebaseAuth.mockReturnValue({
      authStateReady: async () => {},
      currentUser: null,
    });
    const { getFirebaseIdToken } = await import('./firebaseIdToken.js');
    await expect(getFirebaseIdToken()).resolves.toBe('');
  });
});
