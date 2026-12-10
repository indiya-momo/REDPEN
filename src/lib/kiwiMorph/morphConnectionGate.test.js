import { describe, expect, it, beforeEach } from 'vitest';
import {
  clearMorphConnectionFailure,
  isMorphConnectionFailed,
  markMorphConnectionFailure,
  takeMorphConnectionFailure,
} from './morphConnectionGate.js';

describe('morphConnectionGate', () => {
  beforeEach(() => {
    clearMorphConnectionFailure();
  });

  it('take는 읽고 끈다', () => {
    markMorphConnectionFailure();
    expect(isMorphConnectionFailed()).toBe(true);
    expect(takeMorphConnectionFailure()).toBe(true);
    expect(isMorphConnectionFailed()).toBe(false);
    expect(takeMorphConnectionFailure()).toBe(false);
  });
});
