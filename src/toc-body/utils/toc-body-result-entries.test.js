import { describe, expect, it } from 'vitest';
import {
  buildTocBodyResultSections,
  tocAdviceChipLabel,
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
  it('순서는 일치 · 누락 · 수정 권고 · 불일치 예상이다', () => {
    const sections = buildTocBodyResultSections([
      group('mismatch', { label: '불일치' }),
      group('match', { label: '권고', tocAdvice: 'suffix' }),
      group('missing', { label: '없음' }),
      group('match', { label: '맞음' }),
    ]);
    expect(sections.map((s) => s.id)).toEqual([
      'match',
      'missing',
      'advice',
      'mismatch',
    ]);
    expect(sections.map((s) => s.label)).toEqual([
      '일치',
      '누락',
      '수정 권고',
      '불일치 예상',
    ]);
    expect(sections.find((s) => s.id === 'match')?.groups.map((g) => g.label)).toEqual([
      '맞음',
    ]);
    expect(sections.find((s) => s.id === 'advice')?.groups.map((g) => g.label)).toEqual([
      '권고',
    ]);
  });
});

describe('tocAdviceChipLabel', () => {
  it('날짜 꼴 수정 권고는 「날짜 형식」이다', () => {
    expect(
      tocAdviceChipLabel(
        group('match', {
          tocAdvice: 'suffix',
          tocAdviceDetail: { toc: '2008년 10월 11일', body: '' },
        }),
      ),
    ).toBe('날짜 형식');
  });

  it('날짜가 아니면 칩을 붙이지 않는다', () => {
    expect(
      tocAdviceChipLabel(
        group('match', {
          tocAdvice: 'prefix',
          tocAdviceDetail: { toc: '대담', body: '' },
        }),
      ),
    ).toBeNull();
  });
});
