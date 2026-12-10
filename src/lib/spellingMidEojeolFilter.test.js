import { describe, expect, it } from 'vitest';
import { pruneSpellingHitsCutMidEojeol } from './spellingMidEojeolFilter.js';

const NOUN = '표준국어대사전 등재(명사)';
const PRONOUN = '표준국어대사전 등재(대명사)';
const VERB = '표준국어대사전 등재(동사 · 형용사)';

function page(pageNum, text) {
  return { pageNum, text };
}

function hit(pageNum, text, needle, extra = {}) {
  return {
    pageNum,
    index: text.indexOf(needle),
    matchedText: needle,
    ...extra,
  };
}

function group(dividerLabel, instances) {
  return {
    find: '시간 제한',
    replace: '시간제한',
    dividerLabel,
    instances,
  };
}

describe('pruneSpellingHitsCutMidEojeol', () => {
  it('어절 중간에서 끊긴 명사 지적을 뺀다', () => {
    const text = '처음에는 엄마의 태내에서 시간 영양을 섭취한다.\n';
    const p = page(91, text);
    const mid = hit(91, text, '시간 영');
    const groups = [group(NOUN, [mid])];
    expect(pruneSpellingHitsCutMidEojeol(groups, [p])).toEqual([]);
  });

  it('줄바꿈만 이은 어절 중간(경제 전\\n반)도 뺀다', () => {
    const text = '산업 경제 전\r\n반의 불황\n';
    const p = page(102, text);
    const mid = {
      pageNum: 102,
      index: text.indexOf('경제 전'),
      matchedText: '경제 전',
    };
    const groups = [group(NOUN, [mid])];
    expect(pruneSpellingHitsCutMidEojeol(groups, [p])).toEqual([]);
  });

  it('남은 글자가 조사뿐이면 남긴다', () => {
    const text = '벽의 시간 표를 보았다.\n';
    const p = page(1, text);
    const inst = hit(1, text, '시간 표');
    const groups = [group(NOUN, [inst])];
    expect(pruneSpellingHitsCutMidEojeol(groups, [p])[0].instances).toEqual([
      inst,
    ]);
  });

  it('어절 끝에서 맞은 지적은 남긴다', () => {
    const text = '이보다 더 오래 잔다 ( 9.9 시간 대  8.8 시간).\n';
    const p = page(171, text);
    const inst = hit(171, text, '시간 대');
    const groups = [group(NOUN, [inst])];
    expect(pruneSpellingHitsCutMidEojeol(groups, [p])[0].instances).toEqual([
      inst,
    ]);
  });

  it('시간 대변처럼 조사 아닌 남은 글자는 뺀다', () => {
    const text = '혼자 밤 시간 대변  낮 시간 대변\n';
    const p = page(223, text);
    const a = hit(223, text, '시간 대');
    const b = {
      pageNum: 223,
      index: text.lastIndexOf('시간 대'),
      matchedText: '시간 대',
    };
    const groups = [group(NOUN, [a, b])];
    expect(pruneSpellingHitsCutMidEojeol(groups, [p])).toEqual([]);
  });

  it('동사·형용사 등재 묶음은 건드리지 않는다', () => {
    const text = '그럴 듯하고 보였다.\n';
    const p = page(2, text);
    const inst = hit(2, text, '그럴 듯');
    const groups = [group(VERB, [inst])];
    expect(pruneSpellingHitsCutMidEojeol(groups, [p])[0].instances).toEqual([
      inst,
    ]);
  });

  it('대명사 등재 묶음의 중간 끊김은 뺀다', () => {
    const text = '이 것들을 모았다.\n';
    const p = page(3, text);
    const inst = hit(3, text, '이 것');
    const groups = [group(PRONOUN, [inst])];
    expect(pruneSpellingHitsCutMidEojeol(groups, [p])).toEqual([]);
  });

  it('이음 인스턴스는 건드리지 않는다', () => {
    const text = '시간 영양을 섭취한다.\n';
    const p = page(91, text);
    const joined = hit(91, text, '시간 영', {
      pageBoundaryJoin: { pairId: 'p', role: 'head', otherPageNum: 92 },
    });
    const groups = [group(NOUN, [joined])];
    expect(pruneSpellingHitsCutMidEojeol(groups, [p])[0].instances).toEqual([
      joined,
    ]);
  });

  it('page.text를 바꾸지 않는다', () => {
    const text = '시간 영양을 섭취한다.\n';
    const p = page(91, text);
    pruneSpellingHitsCutMidEojeol(
      [group(NOUN, [hit(91, text, '시간 영')])],
      [p],
    );
    expect(p.text).toBe(text);
  });
});
