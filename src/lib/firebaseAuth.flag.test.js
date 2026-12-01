import { describe, expect, it } from 'vitest';
import { isFirebaseAuthConfigured } from './firebaseAuth.js';

describe('isFirebaseAuthConfigured', () => {
  it('export는 boolean이다 (함수로 부르면 TypeError)', () => {
    expect(typeof isFirebaseAuthConfigured).toBe('boolean');
  });
});
