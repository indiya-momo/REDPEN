import { describe, expect, it } from 'vitest';
import { formatPrintedPageText } from '../../lib/printedPageDisplay.js';
import { buildPrintPageIndex } from './printPageIndex.js';
import {
  classifyTocTitle,
  expandTocRawLine,
  filterPagesForTocBodyCheck,
  parseTocBodyExcludePages,
  isTocHangulSpacingMismatch,
  normalizeTocLine,
  parseTocBodyEntries,
  parseTocBodyText,
  parseTrailingTocPage,
  diffTocWithPdfOutline,
  runTocBodyCheck,
  tocTitleSimilarity,
} from './tocBodyCheck.js';

describe('tocBodyCheck', () => {
  it('목차 줄에서 끝 페이지 번호를 제거한다', () => {
    expect(normalizeTocLine('제1장 서론 15')).toBe('제1장 서론');
    expect(normalizeTocLine('서론 …… 99')).toBe('서론');
  });

  it('일치 · 누락 · 불일치로 분류한다', () => {
    const pages = [
      {
        pageNum: 1,
        text: '앞글 제1장 서론 뒤쪽 본문',
      },
    ];
    const toc = '제1장 서론\n없는 장제목';
    const groups = runTocBodyCheck(pages, toc);
    expect(groups.map((g) => g.tocStatus)).toEqual(['match', 'missing']);
    expect(groups[0].label).toBe('제1장 서론');
    expect(groups[0].instances[0]?.pageNum).toBe(1);
    expect(groups[1].instances).toHaveLength(0);
  });

  it('classifyTocTitle', () => {
    expect(classifyTocTitle('보여 준다', [])).toBe('missing');
    expect(
      classifyTocTitle('보여 준다', [
        {
          matchedText: '보여 준다',
          find: '',
          replace: '',
          suggestedText: '',
          pageNum: 1,
          index: 0,
        },
      ]),
    ).toBe('match');
    expect(
      classifyTocTitle('보여 준다', [
        {
          matchedText: '보여준다',
          find: '',
          replace: '',
          suggestedText: '',
          pageNum: 1,
          index: 0,
        },
      ]),
    ).toBe('mismatch');
    expect(tocTitleSimilarity('보여 준다', '보여준다')).toBe(1);
    expect(isTocHangulSpacingMismatch('보여 준다', '보여준다')).toBe(true);
    expect(isTocHangulSpacingMismatch('보여 준다', '보여 든다')).toBe(false);
    expect(
      classifyTocTitle('보여 준다', [
        {
          matchedText: '보여 든다',
          find: '',
          replace: '',
          suggestedText: '',
          pageNum: 1,
          index: 0,
        },
      ]),
    ).toBe('mismatch');
  });

  it('parseTocBodyText — 빈 줄·중복 제거', () => {
    expect(parseTocBodyText('  a\n\na\nb  ')).toEqual(['a', 'b']);
  });

  it('띄어쓰기만 다른 한글 제목은 검사 결과 불일치', () => {
    const groups = runTocBodyCheck(
      [{ pageNum: 10, text: '…보여준다…' }],
      '보여 준다 10',
    );
    expect(groups[0]?.tocStatus).toBe('mismatch');
    expect(groups[0]?.instances[0]?.matchedText).toBe('보여준다');
  });

  it('CHAPTER 2. — 본문에 와·가운뎃점이 있어도 분위기 경제를 찾는다', () => {
    const pages = [
      {
        pageNum: 34,
        text: 'CHAPTER 2.\n분위기와 경제\n본문',
      },
    ];
    const groups = runTocBodyCheck(pages, 'CHAPTER 2. 분위기 경제', null, '18-24');
    expect(groups[0]?.tocStatus).not.toBe('missing');
    expect(groups[0]?.instances[0]?.pageNum).toBe(34);
  });

  it('CHAPTER 1. — 장 번호 마침표 토큰이 깨지지 않고 본문 2줄을 찾는다', () => {
    const pages = [
      {
        pageNum: 27,
        text: 'CHAPTER 1.\n경제왕국\n본문',
      },
    ];
    const groups = runTocBodyCheck(pages, 'CHAPTER 1. 경제왕국', null, '18-24');
    expect(groups[0]?.tocStatus).toBe('match');
    expect(groups[0]?.instances[0]?.pageNum).toBe(27);
  });

  it('로마 숫자 Ⅰ(I)·마침표·줄바꿈 차이는 표기 차이 — 비교할 다른 항목이 없으면 일치', () => {
    const pages = [
      {
        pageNum: 25,
        text: 'PART I\n경제는 분위기다\n본문',
      },
    ];
    const groups = runTocBodyCheck(pages, 'PART Ⅰ. 경제는 분위기다 25');
    expect(groups[0]?.tocStatus).toBe('match');
    expect(groups[0]?.instances[0]?.pageNum).toBe(25);
    expect(groups[0]?.instances[0]?.matchedText).toContain('PART I');
  });

  it('경제왕국 — PDF 띄어쓰기(경제 왕국)도 찾는다', () => {
    const pages = [{ pageNum: 28, text: '경제 왕국 만들기\n본문' }];
    const groups = runTocBodyCheck(
      pages,
      '경제왕국 만들기  28┃경제는 분위기다 30',
      null,
      '18-23',
    );
    expect(groups.find((g) => g.label === '경제왕국 만들기')?.tocStatus).not.toBe(
      'missing',
    );
    expect(
      groups.find((g) => g.label === '경제왕국 만들기')?.instances[0]?.pageNum,
    ).toBe(28);
  });

  it('펼침면 왼쪽 6·오른쪽 7쪽 — 목차 7쪽도 검색 대상', () => {
    const label = (s) => formatPrintedPageText(s, 0, true, 999, 1, true);
    expect(label(4)).toBe('6-7');
    const groups = runTocBodyCheck(
      [{ pageNum: 4, text: '추천의 글\n본문' }],
      '추천의 글 7',
      null,
      null,
      label,
    );
    expect(groups[0]?.tocStatus).toBe('match');
    expect(groups[0]?.instances[0]?.pageNum).toBe(4);
  });

  it('실제 목차 15항목 형식 — 앞쪽 글·PART·┃ 항목을 찾는다', () => {
    const toc = `추천의 글 7
여는 글 11
감수의 글 경제 왕국의 성문 앞에서 15
PART 1 경제는 분위기다 24
CHAPTER 1  경제왕국 27
경제왕국 만들기  28┃경제는 분위기다 30`;
    const pages = [
      { pageNum: 7, text: '추천의 글\n본문' },
      { pageNum: 11, text: '여는 글\n본문' },
      { pageNum: 15, text: '감수의 글\n경제 왕국의 성문 앞에서' },
      { pageNum: 24, text: 'PART I\n경제는 분위기다' },
      { pageNum: 27, text: 'CHAPTER 1.\n경제왕국' },
      { pageNum: 28, text: '경제왕국 만들기' },
      { pageNum: 30, text: '경제는 분위기다\n본문' },
    ];
    const groups = runTocBodyCheck(pages, toc, null, '18-23');
    const byLabel = Object.fromEntries(groups.map((g) => [g.label, g]));
    expect(byLabel['추천의 글']?.tocStatus).toBe('match');
    expect(byLabel['여는 글']?.tocStatus).toBe('match');
    expect(byLabel['감수의 글 경제 왕국의 성문 앞에서']?.tocStatus).toBe(
      'match',
    );
    expect(byLabel['경제왕국 만들기']?.tocStatus).toBe('match');
    expect(byLabel['경제는 분위기다']?.tocStatus).toBe('match');
    expect(byLabel['경제는 분위기다']?.instances[0]?.pageNum).toBe(30);
    expect(
      groups.filter((g) => g.tocStatus === 'missing').length,
    ).toBeLessThanOrEqual(2);
  });

  it('짧은 제목 — 목차 줄 쪽수(30) 이후 본문을 쓰고 앞쪽(24-25) 목차판은 무시', () => {
    const toc = '경제왕국 만들기  28┃경제는 분위기다 30';
    const pages = [
      { pageNum: 24, text: 'PART I\n경제는 분위기다\n앞쪽' },
      { pageNum: 30, text: '경제는 분위기다\n본문 시작' },
    ];
    const groups = runTocBodyCheck(pages, toc, null, '18-23');
    const econ = groups.find((g) => g.label === '경제는 분위기다');
    expect(econ?.tocStatus).toBe('match');
    expect(econ?.instances).toHaveLength(1);
    expect(econ?.instances[0]?.pageNum).toBe(30);
  });

  it('┃(박스 세로선)으로 한 줄에 여러 항목을 나눈다', () => {
    expect(
      parseTocBodyEntries(
        '경제왕국 만들기  28┃경제는 분위기다 30',
      ).map((e) => [e.title, e.tocPage]),
    ).toEqual([
      ['경제왕국 만들기', 28],
      ['경제는 분위기다', 30],
    ]);
    expect(
      parseTocBodyEntries(
        '분위기와 시장  34┃경제순환 모형도  35┃기름값과 기분  37',
      ).map((e) => e.title),
    ).toEqual(['분위기와 시장', '경제순환 모형도', '기름값과 기분']);
  });

  it('│ 제거 — 본문에는 세로선이 없다', () => {
    expect(normalizeTocLine('감수의 글│경제 왕국의 성문 앞에서 15')).toBe(
      '감수의 글 경제 왕국의 성문 앞에서',
    );
    expect(expandTocRawLine('감수의 글│경제 왕국의 성문 앞에서 15')).toEqual([
      '감수의 글',
      '경제 왕국의 성문 앞에서',
      '감수의 글 경제 왕국의 성문 앞에서',
    ]);
  });

  it('한 줄에 페이지가 둘 있으면 │ 또는 공백으로 항목을 나눈다', () => {
    expect(expandTocRawLine('경제 왕국 만들기  26│경제는 분위기다  29')).toEqual([
      '경제 왕국 만들기',
      '경제는 분위기다',
    ]);
    expect(expandTocRawLine('경제 왕국 만들기  26 경제는 분위기다  29')).toEqual([
      '경제 왕국 만들기',
      '경제는 분위기다',
    ]);
    expect(
      parseTocBodyEntries('경제 왕국 만들기  26 경제는 분위기다  29').map((e) => [
        e.title,
        e.tocPage,
      ]),
    ).toEqual([
      ['경제 왕국 만들기', 26],
      ['경제는 분위기다', 29],
    ]);
  });

  it('본문 시작 페이지 이후만 검색한다', () => {
    const pages = [
      { pageNum: 1, text: '목차에만 있는 제목' },
      { pageNum: 10, text: '본문 제1장 서론 시작' },
    ];
    const groups = runTocBodyCheck(pages, '제1장 서론', 10);
    expect(groups[0]?.tocStatus).toBe('match');
    expect(groups[0]?.instances[0]?.pageNum).toBe(10);
    expect(
      filterPagesForTocBodyCheck(pages, 10, null, buildPrintPageIndex([1, 10])),
    ).toHaveLength(1);
  });

  it('parseTocBodyExcludePages — 단일·범위·목록', () => {
    expect([...parseTocBodyExcludePages('18')]).toEqual([18]);
    expect([...parseTocBodyExcludePages('18-20')]).toEqual([18, 19, 20]);
    expect([...parseTocBodyExcludePages('17, 19')]).toEqual([17, 19]);
    expect([...parseTocBodyExcludePages('18~22쪽')]).toEqual([
      18, 19, 20, 21, 22,
    ]);
  });

  it('목차판 제외는 쪽 대장 기준 — 목차 인쇄 쪽이 하나라도 실린 장만 뺀다', () => {
    // 파일 9→18-19, 10→20-21, 11→22-23, 12→24-25
    const label = (s) => `${s * 2}-${s * 2 + 1}`;
    const pages = [8, 9, 10, 11, 12].map((pageNum) => ({ pageNum, text: '' }));
    const index = buildPrintPageIndex(
      pages.map((p) => p.pageNum),
      label,
    );
    expect(
      filterPagesForTocBodyCheck(pages, null, '18-23', index).map(
        (p) => p.pageNum,
      ),
    ).toEqual([8, 12]);
  });

  it('목차 제외는 인쇄 쪽 번호 기준 — 28쪽 본문 파일 페이지는 남긴다', () => {
    const shift = 8;
    const anchor = 11;
    const label = (s) => formatPrintedPageText(s, shift, true, 999, anchor, true);
    expect(label(10)).toBe('18-19');
    expect(label(11)).toBe('28-29');
    expect(label(12)).toBe('30-31');
    const pages = [10, 11].map((pageNum) => ({ pageNum, text: '' }));
    expect(
      filterPagesForTocBodyCheck(
        pages,
        null,
        '18-23',
        buildPrintPageIndex([10, 11], label),
      ).map((p) => p.pageNum),
    ).toEqual([11]);

    const toc = '경제왕국 만들기  28┃경제는 분위기다 30';
    const groups = runTocBodyCheck(
      [
        { pageNum: 10, text: '경제왕국 만들기 28 경제는 분위기다 30' },
        { pageNum: 11, text: '경제왕국 만들기' },
        { pageNum: 12, text: '경제는 분위기다' },
      ],
      toc,
      null,
      '18-23',
      label,
    );
    expect(groups.find((g) => g.label === '경제왕국 만들기')?.tocStatus).toBe(
      'match',
    );
    const econ = groups.find((g) => g.label === '경제는 분위기다');
    expect(econ?.tocStatus).toBe('match');
    expect(econ?.instances[0]?.pageNum).toBe(12);
  });

  it('목차 쪽이 아닌 곳에서만 찾으면 불일치 예상(쪽수 다름)', () => {
    const groups = runTocBodyCheck(
      [
        { pageNum: 30, text: '다른 글\n본문' },
        { pageNum: 34, text: '경제는 분위기다\n본문' },
      ],
      '경제는 분위기다 30',
    );
    expect(groups[0]?.tocStatus).toBe('mismatch');
    expect(groups[0]?.tocMismatchReason).toBe('page-differs');
    expect(groups[0]?.tocListedPage).toBe(30);
    expect(groups[0]?.tocFoundPrintLabel).toBe('34');
    expect(groups[0]?.instances[0]?.pageNum).toBe(34);
  });

  it('목차 쪽 밖에서는 가까운 장부터 — 거리가 같으면 뒤쪽 먼저', () => {
    const groups = runTocBodyCheck(
      [
        { pageNum: 10, text: '서론\n앞' },
        { pageNum: 18, text: '서론\n뒤' },
        { pageNum: 22, text: '서론\n먼 뒤' },
      ],
      '서론 14',
    );
    expect(groups[0]?.instances[0]?.pageNum).toBe(18);
  });

  it('PDF 목차 페이지 범위는 검색에서 제외하고 본문 쪽만 검증한다', () => {
    const pages = [
      {
        pageNum: 18,
        text: 'PART Ⅰ. 경제는 분위기다 … 목차 …',
      },
      {
        pageNum: 24,
        text: 'PART I\n경제는 분위기다\n본문',
      },
    ];
    const both = runTocBodyCheck(pages, 'PART Ⅰ. 경제는 분위기다 24');
    expect(both[0]?.instances[0]?.pageNum).toBe(24);

    const withExclude = runTocBodyCheck(
      pages,
      'PART Ⅰ. 경제는 분위기다 24',
      null,
      '18',
    );
    expect(withExclude[0]?.tocStatus).toBe('match');
    expect(withExclude[0]?.instances[0]?.pageNum).toBe(24);

    const withPrintExclude = runTocBodyCheck(
      [
        { pageNum: 24, text: 'PART Ⅰ. 경제는 분위기다' },
        { pageNum: 30, text: 'PART I\n경제는 분위기다' },
      ],
      'PART Ⅰ. 경제는 분위기다 30',
      null,
      '18',
    );
    expect(withPrintExclude[0]?.instances[0]?.pageNum).toBe(30);

    const tocOnly = runTocBodyCheck(
      [{ pageNum: 24, text: 'PART Ⅰ. 경제는 분위기다' }],
      'PART Ⅰ. 경제는 분위기다 24',
    );
    expect(tocOnly[0]?.tocStatus).toBe('match');

    const tocOnlyExcluded = runTocBodyCheck(
      [{ pageNum: 18, text: 'PART Ⅰ. 경제는 분위기다' }],
      'PART Ⅰ. 경제는 분위기다 24',
      null,
      '18',
    );
    expect(tocOnlyExcluded[0]?.tocStatus).toBe('missing');
  });

  it('목차판(18-23)만 제외하고 앞쪽 본문(7·15쪽 등)은 검색한다', () => {
    const pages = [
      { pageNum: 7, text: '추천의 글\n본문' },
      { pageNum: 15, text: '감수의 글\n경제 왕국' },
      { pageNum: 20, text: 'PART Ⅰ. 경제는 분위기다 … 목차 …' },
      { pageNum: 30, text: 'PART I\n경제는 분위기다' },
    ];
    const groups = runTocBodyCheck(
      pages,
      `추천의 글 7
감수의 글 15
PART Ⅰ. 경제는 분위기다 30`,
      null,
      '18-23',
    );
    const rec = groups.find((g) => g.label === '추천의 글');
    const preface = groups.find((g) => g.label === '감수의 글');
    const part = groups.find((g) => g.label === 'PART Ⅰ. 경제는 분위기다');
    expect(rec?.tocStatus).toBe('match');
    expect(rec?.instances[0]?.pageNum).toBe(7);
    expect(preface?.tocStatus).toBe('match');
    expect(preface?.instances[0]?.pageNum).toBe(15);
    expect(part?.instances[0]?.pageNum).toBe(30);
  });

  it('│ 합친 제목으로 본문 일치', () => {
    const pages = [
      {
        pageNum: 15,
        text: '감수의 글 경제 왕국의 성문 앞에서 본문이 이어진다.',
      },
    ];
    const groups = runTocBodyCheck(
      pages,
      '감수의 글│경제 왕국의 성문 앞에서 15',
    );
    const merged = groups.find((g) => g.label === '감수의 글 경제 왕국의 성문 앞에서');
    expect(merged?.tocStatus).toBe('match');
  });

  it('한 줄 목차 — 본문 줄바꿈이 있어도 일치', () => {
    const pages = [
      {
        pageNum: 15,
        text: '감수의 글\n경제 왕국의 성문 앞에서\n본문',
      },
    ];
    const groups = runTocBodyCheck(
      pages,
      '감수의 글 경제 왕국의 성문 앞에서 15',
    );
    expect(groups).toHaveLength(1);
    expect(groups[0].label).toBe('감수의 글 경제 왕국의 성문 앞에서');
    expect(groups[0].tocStatus).toBe('match');
    expect(groups[0].instances[0]?.pageNum).toBe(15);
  });

  it('목차 쪽수 페이지를 우선하고, 없으면 본문 전체를 검색한다', () => {
    const pages = [
      { pageNum: 3, text: '감수의 글 경제 왕국의 성문 앞에서' },
      { pageNum: 15, text: '감수의 글\n경제 왕국의 성문 앞에서' },
    ];
    const groups = runTocBodyCheck(
      pages,
      '감수의 글 경제 왕국의 성문 앞에서 15',
    );
    expect(groups[0].tocStatus).toBe('match');
    expect(groups[0].instances[0]?.pageNum).toBe(15);

    const fallback = runTocBodyCheck(
      [{ pageNum: 9, text: '감수의 글\n경제 왕국의 성문 앞에서' }],
      '감수의 글 경제 왕국의 성문 앞에서 15',
      null,
      null,
      (file) => String(file + 6),
    );
    expect(fallback[0].tocStatus).toBe('match');
    expect(fallback[0].instances[0]?.pageNum).toBe(9);
  });

  it('PDF 음절이 줄마다 쪼개져도 한글 제목을 찾는다', () => {
    const pages = [
      {
        pageNum: 15,
        text: '감\n수\n의\n글\n경제\n왕국\n의\n성문\n앞\n에서',
      },
    ];
    const groups = runTocBodyCheck(
      pages,
      '감수의 글 경제 왕국의 성문 앞에서 15',
    );
    expect(groups[0].tocStatus).toBe('match');
  });

  it('parseTrailingTocPage — 전각 쪽수', () => {
    expect(parseTrailingTocPage('서론 １５')).toBe(15);
    expect(parseTocBodyEntries('감수의 글 15')[0].tocPage).toBe(15);
  });

  it('줄바꿈으로 끊긴 목차 행을 이어 붙인다', () => {
    const entries = parseTocBodyEntries(`분위기와 시장  32 내 그럴 줄 알았
다!  37 불확실성의 케이크  40`);
    expect(entries.some((e) => e.title.includes('알았 다!'))).toBe(true);
    expect(entries.some((e) => e.title === '다!')).toBe(false);
  });

  it('실제 목차 형식 — 여러 항목 파싱', () => {
    const toc = `추천의 글 7
여는 글 11
감수의 글 경제 왕국의 성문 앞에서 15
PART 1 경제는 분위기다
CHAPTER 1  경제 왕국
경제 왕국 만들기  26 경제는 분위기다  29`;
    const entries = parseTocBodyEntries(toc);
    expect(entries.map((e) => e.title)).toEqual([
      '추천의 글',
      '여는 글',
      '감수의 글 경제 왕국의 성문 앞에서',
      'PART 1 경제는 분위기다',
      'CHAPTER 1 경제 왕국',
      '경제 왕국 만들기',
      '경제는 분위기다',
    ]);
    expect(entries[0].tocPage).toBe(7);
    expect(entries[6].tocPage).toBe(29);
  });

  it('│ 목차 — 본문 줄바꿈이 있어도 합친 제목 일치', () => {
    const pages = [
      {
        pageNum: 15,
        text: '감수의 글\n경제 왕국의 성문 앞에서 본문',
      },
    ];
    const groups = runTocBodyCheck(
      pages,
      '감수의 글│경제 왕국의 성문 앞에서 15',
    );
    const merged = groups.find((g) => g.label === '감수의 글 경제 왕국의 성문 앞에서');
    expect(merged?.tocStatus).toBe('match');
  });

  it('제목 후보 줄에서만 검색 — 본문 부분문자열은 무시', () => {
    let text = '';
    const items = [];
    const itemRefs = [];
    const addLine = (str, size, y) => {
      const start = text.length;
      items.push({ str, transform: [size, 0, 0, size, 40, y] });
      itemRefs.push({ start, end: start + str.length, itemIndex: items.length - 1 });
      text += `${str}\n`;
    };
    addLine('제1장 서론의 배경 설명', 10, 100);
    addLine('제1장 서론', 18, 70);
    const pages = [{ pageNum: 1, text, items, itemRefs }];
    const groups = runTocBodyCheck(pages, '제1장 서론');
    expect(groups[0]?.tocStatus).toBe('match');
    expect(groups[0]?.instances[0]?.matchedText).toBe('제1장 서론');
    expect(groups[0]?.instances[0]?.index).toBe(14);
  });

  it('본문 인용만 있으면 일치가 아니라 불일치(소제목 없음)로 표시한다', () => {
    let text = '';
    const items = [];
    const itemRefs = [];
    const addLine = (str, size, y) => {
      const start = text.length;
      items.push({ str, transform: [size, 0, 0, size, 48, y] });
      itemRefs.push({ start, end: start + str.length, itemIndex: items.length - 1 });
      text += `${str}\n`;
    };
    addLine('불확실성의 케이크는 경제에서 자주 쓰인다', 10, 150);
    const pages = [{ pageNum: 42, text, items, itemRefs }];
    const groups = runTocBodyCheck(pages, '불확실성의 케이크 42');
    expect(groups[0]?.tocStatus).toBe('mismatch');
    expect(groups[0]?.tocMismatchReason).toBe('body-mention-only');
  });

  it('소제목 줄을 본문 첫 문장보다 우선해 하이라이트한다', () => {
    let text = '';
    const items = [];
    const itemRefs = [];
    const addLine = (str, size, y) => {
      const start = text.length;
      items.push({ str, transform: [size, 0, 0, size, 48, y] });
      itemRefs.push({ start, end: start + str.length, itemIndex: items.length - 1 });
      text += `${str}\n`;
    };
    addLine('불확실성의 케이크', 13, 180);
    addLine('불확실성의 케이크는 경제에서 자주 쓰인다', 10, 150);
    const pages = [{ pageNum: 43, text, items, itemRefs }];
    const groups = runTocBodyCheck(pages, '불확실성의 케이크 43');
    expect(groups[0]?.tocStatus).toBe('match');
    expect(groups[0]?.instances[0]?.index).toBe(0);
    expect(groups[0]?.instances[0]?.matchedText).toBe('불확실성의 케이크');
  });

  it('diffTocWithPdfOutline — 목차에 없는 PDF 제목 후보', () => {
    const entries = parseTocBodyEntries('제1장 서론');
    const headings = [
      {
        id: '1:0',
        pageNum: 1,
        text: '제1장 서론',
        startIndex: 20,
        fontSize: 18,
      },
      {
        id: '2:0',
        pageNum: 2,
        text: '숨은 장제',
        startIndex: 0,
        fontSize: 18,
      },
    ];
    const { outlineOnly } = diffTocWithPdfOutline(entries, headings);
    expect(outlineOnly.map((h) => h.text)).toEqual(['숨은 장제']);
  });

  it('제목 줄 오매칭이어도 본문 전체에서 다시 찾는다', () => {
    const pages = [
      {
        pageNum: 1,
        text: '제1장\n제1장 서론 본문\n',
        items: [
          { str: '제1장', transform: [18, 0, 0, 18, 40, 100] },
          { str: '제1장 서론 본문', transform: [10, 0, 0, 10, 40, 70] },
        ],
        itemRefs: [],
      },
    ];
    const groups = runTocBodyCheck(pages, '제1장 서론');
    expect(groups[0]?.tocStatus).toBe('match');
    expect(groups[0]?.instances[0]?.matchedText).toContain('제1장 서론');
  });

  // ③ 제목 속 숫자는 제목의 일부
  it('Chapter 10 — 장 번호는 쪽 번호가 아니라 제목의 일부', () => {
    expect(
      parseTocBodyEntries('Chapter 10 돌아온 불황 경제학 265').map((e) => [
        e.title,
        e.tocPage,
      ]),
    ).toEqual([['Chapter 10 돌아온 불황 경제학', 265]]);
    expect(
      parseTocBodyEntries('PART 2  돈의 세계  45').map((e) => [e.title, e.tocPage]),
    ).toEqual([['PART 2 돈의 세계', 45]]);
    expect(parseTocBodyEntries('CHAPTER 3').map((e) => e.tocPage)).toEqual([null]);
  });

  // ② 기호·로마 숫자 표기
  it('콜론이 본문에서 줄바꿈으로 바뀌어도 같은 제목으로 찾는다', () => {
    const groups = runTocBodyCheck(
      [{ pageNum: 50, text: 'Chapter\n2\n경고를 무시하다\n라틴아메리카의 위기\n본문' }],
      'Chapter 2 경고를 무시하다: 라틴아메리카의 위기 50',
    );
    expect(groups[0]?.tocStatus).toBe('match');
    expect(groups[0]?.instances[0]?.pageNum).toBe(50);
  });

  it('기호 표기가 책 안에서 일관되면 모두 일치, 섞이면 소수 쪽만 불일치 예상', () => {
    const pages = [
      { pageNum: 10, text: '하나 둘\n본문' },
      { pageNum: 20, text: '셋 넷\n본문' },
      { pageNum: 30, text: '다섯: 여섯\n본문' },
    ];
    const consistent = runTocBodyCheck(pages, '하나: 둘 10\n셋: 넷 20');
    expect(consistent.map((g) => g.tocStatus)).toEqual(['match', 'match']);

    const mixed = runTocBodyCheck(pages, '하나: 둘 10\n셋: 넷 20\n다섯: 여섯 30');
    const byLabel = Object.fromEntries(mixed.map((g) => [g.label, g]));
    expect(byLabel['하나: 둘']?.tocStatus).toBe('match');
    expect(byLabel['셋: 넷']?.tocStatus).toBe('match');
    expect(byLabel['다섯: 여섯']?.tocStatus).toBe('mismatch');
    expect(byLabel['다섯: 여섯']?.tocMismatchReason).toBe('notation-inconsistent');
    expect(byLabel['다섯: 여섯']?.tocNotationLabel).toBe('콜론');
  });

  it('로마 숫자 Ⅰ/I 표기도 책 안에서 섞이면 소수 쪽만 불일치 예상', () => {
    const pages = [
      { pageNum: 10, text: 'PART I\n하나\n본문' },
      { pageNum: 20, text: 'PART II\n둘\n본문' },
      { pageNum: 30, text: 'PART Ⅲ\n셋\n본문' },
    ];
    const groups = runTocBodyCheck(
      pages,
      'PART Ⅰ 하나 10\nPART Ⅱ 둘 20\nPART Ⅲ 셋 30',
    );
    const byLabel = Object.fromEntries(groups.map((g) => [g.label, g]));
    expect(byLabel['PART Ⅰ 하나']?.tocStatus).toBe('match');
    expect(byLabel['PART Ⅱ 둘']?.tocStatus).toBe('match');
    expect(byLabel['PART Ⅲ 셋']?.tocStatus).toBe('mismatch');
    expect(byLabel['PART Ⅲ 셋']?.tocNotationLabel).toBe('로마 숫자');
  });

  it('제목 바깥 문장부호(말줄임 등)는 찾은 글자에 넣지 않는다', () => {
    const groups = runTocBodyCheck([{ pageNum: 10, text: '…보여 준다…' }], '보여 준다 10');
    expect(groups[0]?.instances[0]?.matchedText).toBe('보여 준다');
  });

  // ① 제목 줄 떼기 — 펼침면 반대쪽 같은 높이 본문과 묶지 않는다
  it('펼침면 — 왼쪽 쪽 제목 줄은 오른쪽 쪽 같은 높이 본문과 따로 뗀다', () => {
    const items = [
      { str: '경제 왕국 만들기', width: 78, transform: [11.5, 0, 0, 11.5, 91, 550] },
      { str: '통화정책 성을 책임지는 곳은', width: 260, transform: [10.5, 0, 0, 10.5, 105, 526] },
      { str: '성 가까이에 대포를 발사한다.', width: 128, transform: [10.5, 0, 0, 10.5, 544, 547] },
      { str: '반대로 포탄이 성문 앞에서', width: 300, transform: [10.5, 0, 0, 10.5, 544, 610] },
    ];
    const text = '경제 왕국 만들기\n통화정책 성을 책임지는 곳은\n반대로 포탄이 성문 앞에서\n성 가까이에 대포를 발사한다.';
    const starts = [0, 10, 41, 26];
    const itemRefs = items.map((it, itemIndex) => ({
      itemIndex,
      start: starts[itemIndex],
      end: starts[itemIndex] + it.str.length,
    }));
    const groups = runTocBodyCheck(
      [{ pageNum: 24, text, items, itemRefs }],
      '경제 왕국 만들기 24',
    );
    expect(groups[0]?.tocStatus).toBe('match');
    expect(groups[0]?.tocMismatchReason).toBeUndefined();
  });

  it('두 줄 큰 글씨 장 제목(Chapter 2 / 제목)은 한 제목으로 본다', () => {
    const items = [
      { str: 'Chapter', width: 35, transform: [11, 0, 0, 11, 113, 545] },
      { str: '2', width: 8, transform: [16, 0, 0, 16, 151, 544] },
      { str: '경고를 무시하다', width: 123, transform: [20, 0, 0, 20, 111, 512] },
      { str: '라틴아메리카의 위기', width: 110, transform: [14, 0, 0, 14, 111, 492] },
      { str: '낱말연상놀이를 한다고 가정해보자.', width: 300, transform: [10.5, 0, 0, 10.5, 111, 450] },
      { str: '상대는 머릿속에 첫 번째로 떠오르는 것을 말하는 놀이다.', width: 300, transform: [10.5, 0, 0, 10.5, 111, 430] },
    ];
    let pos = 0;
    const itemRefs = items.map((it, itemIndex) => {
      const ref = { itemIndex, start: pos, end: pos + it.str.length };
      pos += it.str.length + 1;
      return ref;
    });
    const text = items.map((it) => it.str).join('\n');
    const groups = runTocBodyCheck(
      [{ pageNum: 50, text, items, itemRefs }],
      'Chapter 2 경고를 무시하다: 라틴아메리카의 위기 50',
    );
    expect(groups[0]?.tocStatus).toBe('match');
  });
});

describe('목차 줄바꿈·제목 줄 우선·대소문자', () => {
  it('줄바꿈으로 끊긴 항목은 이어 붙이고, 줄 맨 앞 숫자는 앞 항목 쪽 번호', () => {
    const toc = '서론 10┃내가 그럴\n줄 알았다! 34┃미\n국 화폐의 역사 49┃하나 더\n92┃끝 95';
    const entries = parseTocBodyEntries(toc);
    expect(entries.map((e) => [e.title, e.tocPage])).toEqual([
      ['서론', 10],
      ['내가 그럴줄 알았다!', 34],
      ['미국 화폐의 역사', 49],
      ['하나 더', 92],
      ['끝', 95],
    ]);
    expect(entries[1].titleAlts).toEqual(['내가 그럴 줄 알았다!']);
  });

  it('장 제목 줄은 앞뒤 항목과 잇지 않는다', () => {
    const entries = parseTocBodyEntries('CHAPTER 1. 경제 왕국\n왕국의 주인 24');
    expect(entries.map((e) => e.title)).toEqual(['CHAPTER 1. 경제 왕국', '왕국의 주인']);
  });

  it('이은 항목은 붙여 쓴 것·띄어 쓴 것 중 본문과 맞는 쪽으로 찾는다', () => {
    const groups = runTocBodyCheck(
      [{ pageNum: 34, text: '내가 그럴 줄 알았다!\n본문' }],
      '서론 10┃내가 그럴\n줄 알았다! 34',
    );
    const g = groups.find((x) => x.tocListedPage === 34);
    expect(g?.label).toBe('내가 그럴 줄 알았다!');
    expect(g?.tocStatus).toBe('match');
  });

  it('제목 줄로 나온 것을 목차 쪽 본문 언급보다 먼저 잡는다', () => {
    const mk = (str, y, fs, x = 91) => ({ str, width: str.length * fs, transform: [fs, 0, 0, fs, x, y] });
    const page = (pageNum, items) => {
      let pos = 0;
      const itemRefs = items.map((it, itemIndex) => {
        const r = { itemIndex, start: pos, end: pos + it.str.length };
        pos += it.str.length + 1;
        return r;
      });
      return { pageNum, text: items.map((i) => i.str).join('\n'), items, itemRefs };
    };
    const groups = runTocBodyCheck(
      [
        page(10, [mk('여기서 인구구조를 말한다.', 500, 10)]),
        page(11, [mk('인구구조', 600, 16), mk('본문이 이어진다.', 560, 10)]),
      ],
      '인구구조 10',
    );
    expect(groups[0]?.instances[0]?.pageNum).toBe(11);
    expect(groups[0]?.tocMismatchReason).toBe('page-differs');
  });

  it('대문자·소문자만 다르면 일치 + 통일 권장', () => {
    const groups = runTocBodyCheck(
      [{ pageNum: 100, text: 'CHAPTER 6\nGDP와 경제\n본문' }],
      'chapter 6. GDP와 경제 100',
    );
    expect(groups[0]?.tocStatus).toBe('match');
    expect(groups[0]?.tocAdvice).toBe('case');
    expect(groups[0]?.tocAdviceDetail).toEqual({ toc: 'chapter', body: 'CHAPTER' });
  });
});

describe('자간 넓힌 제목·머리말', () => {
  it('글자마다 한 칸 띄운 제목(자간 효과)은 일치', () => {
    const groups = runTocBodyCheck(
      [{ pageNum: 47, text: '안내편\n5 단 계 로  익 히 는  퍼 셉 션  활 용 법\n본문' }],
      '5단계로 익히는 퍼셉션 활용법',
    );
    expect(groups[0]?.tocStatus).toBe('match');
  });

  it('보통 띄어쓰기 차이는 계속 불일치', () => {
    const groups = runTocBodyCheck([{ pageNum: 10, text: '보여준다\n본문' }], '보여 준다 10');
    expect(groups[0]?.tocStatus).toBe('mismatch');
  });

  it('목차 맨 앞 머리말(대담)이 본문 제목에 없으면 일치 + 수정 권고', () => {
    const groups = runTocBodyCheck(
      [{ pageNum: 252, text: '대담\n혼다 데쓰야\n인지도가 높은데\n팔리지 않는 건 왜일까?\n본문' }],
      '대담 인지도가 높은데 팔리지 않는 건 왜일까? 252',
    );
    expect(groups[0]?.label).toBe('대담 인지도가 높은데 팔리지 않는 건 왜일까?');
    expect(groups[0]?.tocStatus).toBe('match');
    expect(groups[0]?.tocAdvice).toBe('prefix');
    expect(groups[0]?.tocAdviceDetail?.toc).toBe('대담');
  });
});

it('자간 넓힌 제목 끝 물음표(할 까 ?)도 제목에 넣는다', () => {
  const groups = runTocBodyCheck([{ pageNum: 19, text: '왜  퍼 셉 션 에  주 목 해 야  할 까 ?\n본문' }], '왜 퍼셉션에 주목해야 할까?');
  expect(groups[0]?.instances[0]?.matchedText.endsWith('?')).toBe(true);
  expect(groups[0]?.tocStatus).toBe('match');
});

describe('지면 쪽 번호 기준', () => {
  const mk = (str, x, y, fs = 10) => ({ str, width: str.length * fs * 0.6, transform: [fs, 0, 0, fs, x, y] });
  const page = (pageNum, items) => {
    let pos = 0;
    const itemRefs = items.map((it, itemIndex) => {
      const r = { itemIndex, start: pos, end: pos + it.str.length };
      pos += it.str.length + 1;
      return r;
    });
    return { pageNum, text: items.map((i) => i.str).join('\n'), items, itemRefs };
  };

  it('단면 — 지면 쪽 번호(파일 쪽 −2)로 비교하고, 한 쪽 틀리면 쪽수 다름', () => {
    const pages = [1, 2, 3, 4, 5, 6].map((n) =>
      page(n, [
        mk(n === 4 ? '경고를 무시하다' : '본문 글', 100, 500, n === 4 ? 20 : 10),
        mk('본문 이어짐', 100, 300),
        mk(String(n - 2), 200, 80),
      ]),
    );
    // 「쪽 맞추기」 설정이 틀려도(파일 쪽 그대로) 지면 번호가 이긴다
    const ok = runTocBodyCheck(pages, '경고를 무시하다 2', null, undefined, (p) => String(p));
    expect(ok[0]?.tocStatus).toBe('match');
    expect(ok[0]?.tocPageBasis).toBe('folio');
    expect(ok[0]?.tocPageBasisDiffers).toBe(true);
    const off = runTocBodyCheck(pages, '경고를 무시하다 3');
    expect(off[0]?.tocMismatchReason).toBe('page-differs');
    expect(off[0]?.tocFoundPrintLabel).toBe('2');
  });

  it('펼침면 — 제목이 오른쪽 면에 있으면 왼쪽 쪽수와 다르다', () => {
    const pages = [1, 2, 3, 4].map((n) =>
      page(n, [
        mk(n === 3 ? '분위기 경제' : '본문 글', n === 3 ? 600 : 100, 500, n === 3 ? 20 : 10),
        mk('본문 이어짐', 100, 300),
        mk(String(2 * n), 200, 80),
        mk(String(2 * n + 1), 700, 80),
      ]),
    );
    expect(runTocBodyCheck(pages, '분위기 경제 7')[0]?.tocStatus).toBe('match');
    const off = runTocBodyCheck(pages, '분위기 경제 6');
    expect(off[0]?.tocMismatchReason).toBe('page-differs');
    expect(off[0]?.tocFoundPrintLabel).toBe('7');
  });
});

describe('목차 한 줄 = 제목 + 덧붙은 말', () => {
  it('제목은 제목 줄, 덧붙은 말(유물 이름)은 같은 쪽 설명에 있으면 일치', () => {
    const groups = runTocBodyCheck(
      [{ pageNum: 18, text: '신라인의 텔레파시\n본문 글이 이어진다.\n토우 장식 항아리\n신라 5세기' }],
      '신라인의 텔레파시 토우 장식 항아리 18',
    );
    expect(groups[0]?.tocStatus).toBe('match');
    expect(groups[0]?.tocAdvice).toBeUndefined();
    expect(groups[0]?.label).toBe('신라인의 텔레파시 토우 장식 항아리');
  });

  it('덧붙은 말이 그 쪽에 없으면 일치 + 수정 권고', () => {
    const groups = runTocBodyCheck(
      [{ pageNum: 58, text: '책임감의 무게\n본문 글이 이어진다.' }],
      '책임감의 무게 금관 58',
    );
    expect(groups[0]?.tocStatus).toBe('match');
    expect(groups[0]?.tocAdvice).toBe('suffix');
    expect(groups[0]?.tocAdviceDetail?.toc).toBe('금관');
  });
});

describe('눈에 보이는 줄·기호', () => {
  const mk = (str, x, y, fs) => ({ str, width: str.length * fs, transform: [fs, 0, 0, fs, x, y] });
  it('글 순서에서 흩어진 두 줄 제목도 눈에 보이는 줄로 찾는다', () => {
    const items = [
      mk('무화과말벌과', 181, 587, 17),
      mk('본문 첫 줄이 이어진다.', 570, 590, 10),
      mk('무화과나무', 181, 561, 17),
      mk('본문 둘째 줄이 이어진다.', 570, 570, 10),
      mk('본문 셋째 줄이 이어진다.', 570, 550, 10),
    ];
    // PDF 글 순서: 제목 낱말 사이에 본문이 끼어 있다
    const order = [0, 1, 3, 2, 4];
    let pos = 0;
    const itemRefs = [];
    const parts = [];
    for (const i of order) {
      itemRefs.push({ itemIndex: i, start: pos, end: pos + items[i].str.length });
      parts.push(items[i].str);
      pos += items[i].str.length + 1;
    }
    const groups = runTocBodyCheck([{ pageNum: 84, text: parts.join('\n'), items, itemRefs }], '무화과말벌과 무화과나무 84');
    expect(groups[0]?.tocStatus).toBe('match');
    expect(groups[0]?.tocAdvice).toBeUndefined();
  });

  it('목록에 없는 기호(●)도 있어도 없어도 되는 표시', () => {
    const groups = runTocBodyCheck([{ pageNum: 10, text: '2장\n인류의 문명을 열다\n본문' }], '2장 ● 인류의 문명을 열다');
    expect(groups[0]?.tocStatus).toBe('match');
  });

  it('○○○처럼 같은 기호가 이어진 덩어리는 내용 — 빠지면 수정 권고', () => {
    const g = runTocBodyCheck([{ pageNum: 27, text: '경제\n본문' }], '경제= ○○○ 27')[0];
    expect(g?.tocAdvice).toBe('suffix');
    expect(g?.tocAdviceDetail?.toc).toBe('○○○');
    expect(runTocBodyCheck([{ pageNum: 27, text: '경제= ○○○\n본문' }], '경제= ○○○ 27')[0]?.tocStatus).toBe('match');
  });
});

describe('세이노 — 글머리 표시·부록 이름표·같은 괄호', () => {
  it('여러 줄 앞에 반복되는 「2022」(• 가 글자로 뽑힌 것)는 지운다', () => {
    const toc = ['가 제목 10', '나 제목 20', '다 제목 30', '라 제목 40', '마 제목 50'].map((t) => `2022 ${t}`).join('\n');
    expect(parseTocBodyEntries(toc).map((e) => e.title)).toEqual(['가 제목', '나 제목', '다 제목', '라 제목', '마 제목']);
  });

  it('「부록 1 | 제목 · 724」는 한 항목, 쪽 724', () => {
    const e = parseTocBodyEntries('부록 1 | 세이노를 만나다 · 724');
    expect(e).toEqual([{ title: '부록 1 세이노를 만나다', tocPage: 724 }]);
  });

  it('본문에 통째로 없는 목차 뒷부분(날짜 괄호)은 괄호 표기 방식으로 세지 않는다', () => {
    const pages = [];
    const lines = [];
    for (let i = 0; i < 4; i += 1) {
      pages.push({ pageNum: 10 + i, text: `글 ${i}번\n본문 내용` });
      lines.push(`글 ${i}번 (2001년) ${10 + i}`);
    }
    pages.push({ pageNum: 20, text: '영업 (1)\n본문' });
    lines.push('영업 (1) 20');
    const g = runTocBodyCheck(pages, lines.join('\n')).find((x) => x.label.startsWith('영업'));
    expect(g?.tocStatus).toBe('match');
  });
});
