import { afterEach, describe, expect, it } from 'vitest';
import {
  beginGuestEntry,
  endGuestEntry,
  guestEntryAllowsCheckAndResults,
  guestEntryAllowsDemoPdfAutoLoad,
  guestEntryAllowsWorkspaceStay,
  guestEntryDemoPdfAllowedForUid,
  guestEntrySkipsAnonymousRulePersist,
  isGuestEntryActive,
  locationRequestsGuestEntry,
  readUtmParams,
  stripEnterFromSearch,
} from './guestEntrySession.js';

describe('guestEntrySession', () => {
  afterEach(() => {
    endGuestEntry();
  });

  it('begin/end로 입장 플래그를 켠다·끈다', () => {
    expect(isGuestEntryActive()).toBe(false);
    beginGuestEntry();
    expect(isGuestEntryActive()).toBe(true);
    expect(guestEntryAllowsWorkspaceStay()).toBe(true);
    expect(guestEntryAllowsDemoPdfAutoLoad()).toBe(true);
    expect(guestEntryAllowsCheckAndResults()).toBe(true);
    endGuestEntry();
    expect(isGuestEntryActive()).toBe(false);
    expect(guestEntryAllowsWorkspaceStay()).toBe(false);
  });

  it('입장 샘플은 uid가 없으면 연다', () => {
    beginGuestEntry();
    expect(guestEntryDemoPdfAllowedForUid('', true)).toBe(true);
  });

  it('입장 샘플은 uid가 있으면 열지 않는다', () => {
    beginGuestEntry();
    expect(guestEntryDemoPdfAllowedForUid('user-1', true)).toBe(false);
  });

  it('authReady 거짓 + uid 비어 있음 → 열지 않는다', () => {
    beginGuestEntry();
    expect(guestEntryDemoPdfAllowedForUid('', false)).toBe(false);
  });

  it('?enter=1 만 입장 주소로 본다', () => {
    expect(locationRequestsGuestEntry('?enter=1')).toBe(true);
    expect(locationRequestsGuestEntry('enter=1')).toBe(true);
    expect(locationRequestsGuestEntry('?enter=0')).toBe(false);
    expect(locationRequestsGuestEntry('')).toBe(false);
  });

  it('enter를 지우기 전에 utm만 읽고, 지운 뒤에도 utm은 남긴다', () => {
    const search = '?enter=1&utm_source=ad&utm_campaign=spring&ref=skip';
    expect(readUtmParams(search)).toEqual({
      utm_source: 'ad',
      utm_campaign: 'spring',
    });
    expect(stripEnterFromSearch(search)).toBe(
      '?utm_source=ad&utm_campaign=spring&ref=skip',
    );
  });

  it('입장 중·종료 직후에는 uid 없는 기준 저장을 건너뛴다', () => {
    beginGuestEntry();
    expect(guestEntrySkipsAnonymousRulePersist('')).toBe(true);
    expect(guestEntrySkipsAnonymousRulePersist('user-1')).toBe(false);
    endGuestEntry();
    expect(isGuestEntryActive()).toBe(false);
    expect(guestEntrySkipsAnonymousRulePersist('')).toBe(true);
  });
});
