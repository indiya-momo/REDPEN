import { describe, expect, it, beforeEach } from 'vitest';
import {
  clearMorphConnectionFailure,
  isMorphConnectionFailed,
  markMorphConnectionFailure,
  noteEmptyMorphTokens,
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

  it('토큰 없는 줄 표시도 같은 실패로 합산한다', () => {
    noteEmptyMorphTokens();
    expect(isMorphConnectionFailed()).toBe(true);
    expect(takeMorphConnectionFailure()).toBe(true);
  });
});
