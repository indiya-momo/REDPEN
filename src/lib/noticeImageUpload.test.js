import { describe, expect, it } from 'vitest';
import {
  altFromNoticeImageFileName,
  noticeImageContentType,
  noticeImageStoragePath,
  validateNoticeImageFile,
} from './noticeImageUpload.js';

describe('validateNoticeImageFile', () => {
  it('png는 통과한다', () => {
    expect(
      validateNoticeImageFile({
        name: 'a.png',
        type: 'image/png',
        size: 12,
      }),
    ).toEqual({ ok: true });
  });

  it('확장자만 있어도 jpeg로 본다', () => {
    expect(noticeImageContentType({ name: 'shot.JPG', type: '' })).toBe(
      'image/jpeg',
    );
  });

  it('pdf는 거절한다', () => {
    expect(
      validateNoticeImageFile({
        name: 'a.pdf',
        type: 'application/pdf',
        size: 12,
      }).ok,
    ).toBe(false);
  });

  it('5MB를 넘기면 거절한다', () => {
    expect(
      validateNoticeImageFile({
        name: 'a.png',
        type: 'image/png',
        size: 5 * 1024 * 1024 + 1,
      }).ok,
    ).toBe(false);
  });
});

describe('noticeImageStoragePath', () => {
  it('uid 폴더 아래 시각과 안전한 이름을 붙인다', () => {
    expect(noticeImageStoragePath('uid-1', 'map shot.png', 1700000000000)).toBe(
      'notice-images/uid-1/1700000000000-map_shot.png',
    );
  });
});

describe('altFromNoticeImageFileName', () => {
  it('확장자를 뺀 이름을 쓴다', () => {
    expect(altFromNoticeImageFileName('map.png')).toBe('map');
  });
});
