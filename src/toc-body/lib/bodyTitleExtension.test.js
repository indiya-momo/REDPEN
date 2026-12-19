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

  it('두 줄 제목을 줄 끝 빈칸 없이 찾아도 끝 글자를 덧글자로 보지 않는다', () => {
    const text = 'RENT\n산책과 \n바다풍경 \n아침에 나가';
    const at = { pageNum: 1, index: text.indexOf('산책과'), matchedText: '산책과 바다풍경' };
    expect(findBodyTitleExtension(page(text), at)).toBeNull();
    // 진짜로 글자가 더 붙은 두 줄 제목은 그대로 알린다
    const longer = 'RENT\n산책과 \n바다풍경화 \n아침에 나가';
    const at2 = { pageNum: 1, index: longer.indexOf('산책과'), matchedText: '산책과 바다풍경' };
    expect(findBodyTitleExtension(page(longer), at2)).toEqual({ toc: '바다풍경', body: '바다풍경화' });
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
