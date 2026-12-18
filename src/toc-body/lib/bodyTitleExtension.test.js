import { describe, expect, it } from 'vitest';
import { findBodyTitleExtension } from './tocBodyCheck.js';

describe('findBodyTitleExtension', () => {
  const page = (text) => ({ pageNum: 1, text });
  const inst = (text, matchedText) => ({
    pageNum: 1,
    index: text.indexOf(matchedText),
    matchedText,
  });

  it('본문 제목 줄이 목차보다 길면 목차 글자와 본문 줄을 돌려준다', () => {
    const text = 'CHAPTER\n제3장 \n바다풍경 \n';
    expect(findBodyTitleExtension(page(text), inst(text, '제3장 \n바다'))).toEqual({
      toc: '바다',
      body: '바다풍경',
    });
  });

  it('제목 줄이 목차와 같으면 null', () => {
    const text = '제1장 \n산책 \n아침에 나가';
    expect(findBodyTitleExtension(page(text), inst(text, '제1장 \n산책'))).toBeNull();
  });

  it('본문 문장 속 언급은 null', () => {
    const text = '숲과 강에 대해서는 앞에서 말했다.';
    expect(findBodyTitleExtension(page(text), inst(text, '숲과 강'))).toBeNull();
    const mid = '이 장은 숲과 강을';
    expect(findBodyTitleExtension(page(mid), inst(mid, '숲과 강'))).toBeNull();
  });

  it('띄어 쓴 덧말은 다른 제목일 수 있어 null', () => {
    expect(findBodyTitleExtension(page('이사철 준비물'), inst('이사철 준비물', '이사'))).toBeNull();
    expect(findBodyTitleExtension(page('바다 풍경'), inst('바다 풍경', '바다'))).toBeNull();
  });
});
