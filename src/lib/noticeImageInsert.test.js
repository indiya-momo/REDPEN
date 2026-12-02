import { describe, expect, it } from 'vitest';
import {
  buildNoticeImageMarkdown,
  insertNoticeSnippet,
} from './noticeImageInsert.js';

describe('buildNoticeImageMarkdown', () => {
  it('대체 글과 주소를 그림 문법으로 만든다', () => {
    expect(buildNoticeImageMarkdown('안내도', 'https://example.com/a.png')).toBe(
      '![안내도](https://example.com/a.png)',
    );
  });

  it('대괄호는 빼고, 빈 대체 글은 이미지로 둔다', () => {
    expect(buildNoticeImageMarkdown('[x]', '/notices/a.png')).toBe(
      '![x](/notices/a.png)',
    );
    expect(buildNoticeImageMarkdown('  ', '/notices/a.png')).toBe(
      '![이미지](/notices/a.png)',
    );
  });
});

describe('insertNoticeSnippet', () => {
  it('커서 위치에 넣고 앞뒤에 줄을 나눈다', () => {
    const result = insertNoticeSnippet('앞뒤', '![a](/n.png)', 1, 1, 4000);
    expect(result).toEqual({
      ok: true,
      text: '앞\n![a](/n.png)\n뒤',
      selectionStart: 15,
      selectionEnd: 15,
    });
  });

  it('본문 길이 한도를 넘기면 넣지 않는다', () => {
    const result = insertNoticeSnippet('가', '![a](/n.png)', 1, 1, 5);
    expect(result.ok).toBe(false);
  });
});
