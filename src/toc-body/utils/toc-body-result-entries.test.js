import { describe, expect, it } from 'vitest';
import {
  buildTocBodyResultSections,
  countTocBodyTabFindings,
  isTocAdviceGroup,
  tocAdviceTagLabels,
} from './toc-body-result-entries.js';

function group(tocStatus, extra = {}) {
  return {
    find: `toc-body:${tocStatus}:${extra.label ?? tocStatus}`,
    label: extra.label ?? tocStatus,
    tocStatus,
    instances: extra.instances ?? [{ pageNum: 1 }],
    ...extra,
  };
}

describe('buildTocBodyResultSections', () => {
  it('순서는 일치 · 누락 · 수정 권고 · 면주(하시라)이고, 불일치 예상은 수정 권고에 든다', () => {
    const sections = buildTocBodyResultSections([
      group('mismatch', { label: '불일치' }),
      group('match', { label: '권고', tocAdvice: 'suffix' }),
      group('missing', { label: '없음' }),
      group('match', { label: '맞음' }),
      group('match', { label: '대소문자', tocAdvice: 'case' }),
      group('missing', {
        label: '1장 제목',
        tocHashira: true,
        hashiraIssue: 'absent',
        instances: [],
      }),
    ]);
    expect(sections.map((s) => s.label)).toEqual([
      '일치',
      '누락',
      '수정 권고',
      '면주(하시라)',
    ]);
    expect(sections.find((s) => s.id === 'match')?.groups.map((g) => g.label)).toEqual([
      '맞음',
      '대소문자',
    ]);
    const advice = sections.find((s) => s.id === 'advice')?.groups ?? [];
    expect(advice.map((g) => g.label)).toEqual(['불일치', '권고']);
    expect(advice.map((g) => g.tocStatus)).toEqual(['mismatch', 'match']);
    expect(
      sections.find((s) => s.id === 'hashira')?.groups.map((g) => g.label),
    ).toEqual(['1장 제목']);
  });

  it('불일치 예상은 까닭과 관계없이 수정 권고에 든다', () => {
    expect(isTocAdviceGroup(group('mismatch'))).toBe(true);
    expect(isTocAdviceGroup(group('mismatch', { tocMismatchReason: 'page-differs' }))).toBe(true);
    expect(isTocAdviceGroup(group('match', { tocAdvice: 'case' }))).toBe(false);
  });
});

describe('tocAdviceTagLabels', () => {
  it('까닭마다 표시를 하나씩 붙인다', () => {
    expect(tocAdviceTagLabels(group('mismatch', { tocMismatchReason: 'page-differs' }))).toEqual([
      '쪽수 다름',
    ]);
    expect(tocAdviceTagLabels(group('mismatch'))).toEqual(['글자 다름']);
    expect(tocAdviceTagLabels(group('match', { tocAdvice: 'prefix' }))).toEqual(['머리말']);
    expect(
      tocAdviceTagLabels(
        group('match', {
          tocAdvice: 'suffix',
          tocAdviceDetail: { toc: '(2008년 10월 11일)', body: '2008. 10. 11.', kind: 'date-format' },
        }),
      ),
    ).toEqual(['날짜 형식']);
    expect(tocAdviceTagLabels(group('match', { tocAdvice: 'suffix' }))).toEqual(['뒷부분']);
  });
});

describe('countTocBodyTabFindings', () => {
  it('누락도 한 카드로 세어 목차 항목 합과 같고, 면주는 빼 둔다', () => {
    const sections = buildTocBodyResultSections([
      group('match', { label: '맞음' }),
      group('missing', { label: '없음', instances: [] }),
      group('mismatch', { label: '다름' }),
      group('missing', {
        label: '1장',
        tocHashira: true,
        hashiraIssue: 'absent',
        instances: [{ pageNum: 1 }],
      }),
    ]);
    expect(countTocBodyTabFindings(sections)).toBe(3);
  });
});
