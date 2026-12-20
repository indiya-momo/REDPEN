import { describe, expect, it } from 'vitest';
import { appendLayoutMark } from './addLayoutMark.js';

describe('조판 표시 앞 문맥', () => {
  it('줄 머리 들여쓰기의 앞 문맥은 앞 줄 제목을 끌어오지 않는다', () => {
    const page = { text: '감수자 추천의 글\n아기의 생각과 마음을 읽는' };
    const marks = appendLayoutMark([], { pageNum: 1, index: 10, kind: 'indent' }, page);
    expect(marks?.at(-1)?.after).toBe('아기의');
    expect(marks?.at(-1)?.before).toBe('');
  });

  it('줄바꿈·행갈이의 앞 문맥도 같은 줄 안에서만 잡는다', () => {
    const page = { text: '앞 줄 끝\n둘째 줄 첫 낱말' };
    const marks = appendLayoutMark([], { pageNum: 1, index: 6, kind: 'paraSplit' }, page);
    expect(marks?.at(-1)?.after).toBe('둘째');
    expect(marks?.at(-1)?.before).toBe('');
  });
});
