import { describe, expect, it } from 'vitest';
import { formatPrintedPageText } from '../../lib/printedPageDisplay.js';
import {
  buildTocPageHighlights,
  tocHighlightCoveredByManual,
} from '../hooks/useTocBodyHighlights.js';
import { buildPrintPageIndex } from './printPageIndex.js';
import {
  classifyTocTitle,
  tocBodyMismatchKind,
  expandTocRawLine,
  filterPagesForTocBodyCheck,
  extractTocTextFromPdfPages,
  isTocListingEntry,
  parseTocBodyExcludePages,
  isTocHangulSpacingMismatch,
  normalizeTocLine,
  parseTocBodyEntries,
  parseTocBodyStartPage,
  parseTocBodyText,
  parseTrailingTocPage,
  diffTocWithPdfOutline,
  runTocBodyCheck,
  tocResultDisplayPage,
  tocResultPageNumber,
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
    expect(tocBodyMismatchKind('3) 국민 기타여행 총량', '3) 국민 기타여행총량')).toBe(
      '띄어쓰기',
    );
    expect(tocBodyMismatchKind('3) 국민 기타여행총량', '3) 국민 기타여행 총량')).toBe(
      '붙여쓰기',
    );
    expect(tocBodyMismatchKind('보여 준다', '보여 든다')).toBe('이표기');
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

  it('본문 시작 페이지에 마이너스를 넣으면 그 인쇄 쪽부터 본다', () => {
    expect(parseTocBodyStartPage('-1')).toBe(-1);
    expect(parseTocBodyStartPage('-')).toBe(null);
    const index = buildPrintPageIndex([1, 2, 3], (n) =>
      n === 1 ? '-4--3' : n === 2 ? '-2--1' : '1-2',
    );
    const pages = [
      { pageNum: 1, text: '표지' },
      { pageNum: 2, text: '목차' },
      { pageNum: 3, text: '제1장 서론' },
    ];
    expect(
      filterPagesForTocBodyCheck(pages, '-1', null, index).map((p) => p.pageNum),
    ).toEqual([2, 3]);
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

  it('목차에 적힌 첫 쪽 앞의 장은 검색하지 않는다', () => {
    const pages = [
      { pageNum: 1, text: '들어가는 말\n표지' },
      { pageNum: 6, text: '들어가는 말\n판권' },
      { pageNum: 7, text: '들어가는 말\n본문' },
    ];
    const groups = runTocBodyCheck(pages, '들어가는 말 7');
    expect(groups[0]?.tocStatus).toBe('match');
    expect(groups[0]?.instances[0]?.pageNum).toBe(7);
  });

  it('parseTocBodyExcludePages — 단일·범위·목록', () => {
    expect([...parseTocBodyExcludePages('18')]).toEqual([18]);
    expect([...parseTocBodyExcludePages('18-20')]).toEqual([18, 19, 20]);
    expect([...parseTocBodyExcludePages('17, 19')]).toEqual([17, 19]);
    expect([...parseTocBodyExcludePages('18~22쪽')]).toEqual([
      18, 19, 20, 21, 22,
    ]);
    expect([...parseTocBodyExcludePages('-4--1')]).toEqual([-4, -3, -2, -1]);
  });

  it('목차 -4--1은 그 인쇄 쪽이 실린 장에서 뽑는다', () => {
    const pages = [
      { pageNum: 2, text: 'CONTENTS\nPART\n한국 관광산업' },
      { pageNum: 3, text: 'PART\n외래관광객 방한관광 동향' },
      { pageNum: 4, text: '본문' },
    ];
    const label = (n) => (n === 2 ? '-4--3' : n === 3 ? '-2--1' : '1-2');
    expect(extractTocTextFromPdfPages(pages, '-4--1', label)).toBe(
      'CONTENTS\nPART\n한국 관광산업\nPART\n외래관광객 방한관광 동향',
    );
  });

  it('목차 페이지 PDF 글에서 목차 글을 뽑는다', () => {
    const pages = [
      { pageNum: 1, text: '표지' },
      { pageNum: 2, text: '제1장 서론 15' },
      { pageNum: 3, text: '제2장 본론 40' },
      { pageNum: 4, text: '제1장 서론\n본문' },
    ];
    expect(extractTocTextFromPdfPages(pages, '2-3')).toBe(
      '제1장 서론 15\n제2장 본론 40',
    );
  });

  it('글자 y가 다르면 목차 글을 한 줄로 잇지 않는다', () => {
    const glyph = (str, x, y) => ({
      str,
      transform: [10, 0, 0, 10, x, y],
      width: str.length * 10,
    });
    const pages = [
      {
        pageNum: 2,
        text: '6) 해외 여행지 구매 항목별 지출 비중 국민 국내관광 동향 57',
        items: [
          glyph('6) 해외 여행지 구매 항목별 지출 비중 57', 50, 500),
          glyph('국민 국내관광 동향', 50, 470),
          glyph('1. 국민여행조사 주요결과 58', 50, 440),
        ],
      },
    ];
    expect(extractTocTextFromPdfPages(pages, '2')).toBe(
      '6) 해외 여행지 구매 항목별 지출 비중 57\n국민 국내관광 동향\n1. 국민여행조사 주요결과 58',
    );
    const titles = parseTocBodyEntries(
      extractTocTextFromPdfPages(pages, '2'),
      { joinAcrossLines: false },
    ).map((e) => e.title);
    expect(
      titles.some(
        (t) => t.includes('지출 비중') && t.includes('국민 국내관광'),
      ),
    ).toBe(false);
    expect(titles).toContain('6) 해외 여행지 구매 항목별 지출 비중');
    expect(titles).toContain('국민 국내관광 동향');
    expect(titles).toContain('1. 국민여행조사 주요결과');
  });

  it('다른 줄 PART 이름표와 제목만 한 세트로 잇는다', () => {
    const titles = parseTocBodyEntries(
      `6) 해외 여행지 구매 항목별 지출 비중 57
PART Ⅳ
국민 국내관광 동향
1. 국민여행조사 주요결과 58`,
      { joinAcrossLines: false },
    ).map((e) => e.title);
    expect(
      titles.some(
        (t) => t.includes('지출 비중') && t.includes('국민 국내관광'),
      ),
    ).toBe(false);
    expect(titles).toContain('6) 해외 여행지 구매 항목별 지출 비중');
    expect(titles).toContain('PART Ⅳ 국민 국내관광 동향');
  });

  it('로마 숫자만 있는 줄은 다음 제목과 한 세트로 잇는다', () => {
    const titles = parseTocBodyEntries(
      `6) 해외 여행지 구매 항목별 지출 비중 57
Ⅳ
국민 국내관광 동향
1. 국민여행조사 주요결과 58
Ⅵ
세계 관광 동향
1. 국제관광객 수 및 국제관광수입 74`,
      { joinAcrossLines: false },
    ).map((e) => e.title);
    expect(titles).not.toContain('Ⅳ');
    expect(titles).not.toContain('Ⅵ');
    expect(titles).toContain('PART Ⅳ 국민 국내관광 동향');
    expect(titles).toContain('PART Ⅵ 세계 관광 동향');
    expect(titles).toContain('6) 해외 여행지 구매 항목별 지출 비중');
    expect(titles).toContain('1. 국민여행조사 주요결과');
  });

  it('목차 14-17은 화면 쪽 번호와 같다 — 펼침면 추정으로 8-9를 집어 쓰지 않는다', () => {
    const pages = [
      { pageNum: 8, text: 'You can call me idol' },
      { pageNum: 9, text: '히로시마에서 휴가 중인' },
      { pageNum: 14, text: '차례\n들어가며 10' },
      { pageNum: 15, text: '1단계 퍼셉션 만들기' },
      { pageNum: 16, text: '3단계 퍼셉션 지키기' },
      { pageNum: 17, text: '마치며 265' },
    ];
    const asScreen = (n) => String(n);
    expect(extractTocTextFromPdfPages(pages, '14-17', asScreen)).toBe(
      '차례\n들어가며 10\n1단계 퍼셉션 만들기\n3단계 퍼셉션 지키기\n마치며 265',
    );
    const groups = runTocBodyCheck(
      pages,
      extractTocTextFromPdfPages(pages, '14-17', asScreen),
      null,
      '14-17',
      asScreen,
    );
    expect(groups.map((g) => g.label)).toEqual([
      '들어가며',
      '1단계 퍼셉션 만들기',
      '3단계 퍼셉션 지키기',
      '마치며',
    ]);
    expect(groups.some((g) => g.label.includes('idol'))).toBe(false);
  });

  it('지정한 목차 페이지 글만 뽑고 본문 장 글은 넣지 않는다', () => {
    const pages = [
      { pageNum: 16, text: '들어가는 말 7' },
      { pageNum: 17, text: '1장 서론 11' },
      {
        pageNum: 18,
        text: '대부분의 경제학자들은 1930년대 미국 대공황을 피할 수도 있었던',
      },
    ];
    expect(extractTocTextFromPdfPages(pages, '16-17')).toBe(
      '들어가는 말 7\n1장 서론 11',
    );
    const groups = runTocBodyCheck(
      pages,
      extractTocTextFromPdfPages(pages, '16-17'),
      null,
      '16-17',
    );
    expect(groups.map((g) => g.label)).toEqual(['들어가는 말', '1장 서론']);
  });

  it('목차 페이지에 쪽수 없는 본문 문장은 항목으로 쓰지 않는다', () => {
    const toc = `들어가는 말 7
소위 전문가가 심각한 주제는 반드시 심각하게 접근해야만 한다고
믿고 있다. 어려운 이야기일수록 거기에 걸맞은 어려운 언어로`;
    const pages = [
      { pageNum: 7, text: '들어가는 말\n본문' },
      {
        pageNum: 14,
        text: '소위 전문가가 심각한 주제는 반드시 심각하게 접근해야만 한다고',
      },
    ];
    const groups = runTocBodyCheck(pages, toc, null, '5-6');
    expect(groups.map((g) => g.label)).toEqual(['들어가는 말']);
    expect(isTocListingEntry({ title: '들어가는 말', tocPage: 7 })).toBe(true);
    expect(isTocListingEntry({ title: '들어가는 말', tocPage: null })).toBe(
      true,
    );
    expect(
      isTocListingEntry({
        title: '소위 전문가가 심각한 주제는 반드시 심각하게 접근해야만 한다고',
        tocPage: null,
      }),
    ).toBe(false);
    expect(
      isTocListingEntry({
        title: '대부분의 경제학자들은 1930년대 미국 대공황을 피할 수도 있었던',
        tocPage: null,
      }),
    ).toBe(false);
  });

  it('목차 페이지의 쪽수 없는 짧은 제목은 항목으로 둔다', () => {
    const groups = runTocBodyCheck(
      [{ pageNum: 7, text: '들어가는 말\n본문' }],
      '들어가는 말\n추천의 글',
      null,
      '5-6',
    );
    expect(groups.map((g) => g.label)).toEqual(['들어가는 말', '추천의 글']);
  });

  it('목차 제목은 뒤따르는 쪽수가 없어도 결과 목록에 남는다', () => {
    const groups = runTocBodyCheck(
      [{ pageNum: 7, text: '본문만' }],
      `들어가는 말 7
추천의 글
에필로그`,
      null,
      '1-2',
    );
    expect(groups.some((g) => g.label.includes('추천의 글'))).toBe(true);
    expect(groups.some((g) => g.label.includes('에필로그'))).toBe(true);
  });

  it('제목에 붙은 쪽수·다음 줄 쪽수·런닝헤더를 가린다', () => {
    expect(parseTrailingTocPage('바꾸다35')).toBe(35);
    expect(parseTrailingTocPage('있다!214')).toBe(214);
    const entries = parseTocBodyEntries(
      '차례\n들어가며\n10\nA RK E T I N G\n마치며\n265',
    );
    expect(
      entries.filter(isTocListingEntry).map((e) => [e.title, e.tocPage]),
    ).toEqual([
      ['들어가며', 10],
      ['마치며', 265],
    ]);
    expect(isTocListingEntry({ title: '차례', tocPage: null })).toBe(false);
    expect(isTocListingEntry({ title: '차례', tocPage: 54 })).toBe(false);
    expect(isTocListingEntry({ title: '목차', tocPage: 1 })).toBe(false);
    expect(isTocListingEntry({ title: 'CONTENTS', tocPage: 2 })).toBe(false);
    const skipped = runTocBodyCheck(
      [{ pageNum: 54, text: '차례\n브랜드는 회사가 중요하게 생각하는 것' }],
      '차례 54\n들어가며 10',
      null,
      '14-17',
    );
    expect(skipped.some((g) => g.label === '차례')).toBe(false);
    expect(
      parseTocBodyEntries('차례\n저자 서문 한국의 독자들에게\n05').map(
        (e) => [e.title, e.tocPage],
      ),
    ).toEqual([
      ['차례', null],
      ['저자 서문 한국의 독자들에게', 5],
    ]);
    const found = runTocBodyCheck(
      [{ pageNum: 5, text: '저자 서문\n한국의 독자들에게\n본문' }],
      '차례\n저자 서문 한국의 독자들에게\n05',
    );
    expect(found.some((g) => g.label.includes('차례저자'))).toBe(false);
    const author = found.find((g) => g.label === '저자 서문 한국의 독자들에게');
    expect(author?.tocStatus).toBe('match');
    const liveToc = `차례
05
저자 서문
한국의 독자들에게
10
들어가며`;
    expect(
      parseTocBodyEntries(liveToc)
        .filter(isTocListingEntry)
        .map((e) => [e.title, e.tocPage]),
    ).toEqual([
      ['저자 서문 한국의 독자들에게', 5],
      ['들어가며', 10],
    ]);
    const live = runTocBodyCheck(
      [
        { pageNum: 5, text: '저자 서문\n한국의 독자들에게\n본문' },
        { pageNum: 10, text: '들어가며\n본문' },
      ],
      liveToc,
    );
    expect(live.some((g) => g.label.includes('차례'))).toBe(false);
    expect(
      live.find((g) => g.label === '저자 서문 한국의 독자들에게')?.tocStatus,
    ).toBe('match');
  });

  it('퍼셉션 14-17 차례 — 확정 항목만', () => {
    const toc = `차례
저자 서문 한국의 독자들에게
들어가며
10
입문편
퍼셉션의 정체
왜 퍼셉션에 주목해야 할까?
인지도 중심 마케팅의 한계 23 ┃ 퍼셉션은 무엇일까? 24 ┃ 메루카리는 오
늘도 평화롭습니다 26 ┃퍼셉션을 만드는 5가지 요소 30 ┃최고 매출을 달
성한 스웨덴 생협의 비결 33 ┃ 코로나19, 마스크에 대한 인식을 바꾸다35
┃ 왜 지금 퍼셉션에 주목해야 할까? 38
안내편
퍼셉션의 활용
5단계로 익히는 퍼셉션 활용법
퍼셉션을 관찰하라 51 ┃ 세제는 세균을 제거해야 한다 53 ┃ 브랜드는 회
사가 중요하게 생각하는 것 55 ┃ 양극단에 존재하는 퍼셉션과 브랜드 57
┃ 진정성이 주는 2가지 이점60
P E RCE P T I O N M
1단계 퍼셉션 만들기
새로운 인식으로 시장을 개척하라
기능만으로는 부족하다 70 ┃ 이용자가 늘지 않는 진짜 이유는? 74 ┃ AI학
습 앱, 1900개 학원에 도입되다 75 ┃ 반복 현상이 퍼셉션을 만든다 82 ┃
퍼셉션 형성으로 대박이 난 시세이도의 남성용 BB크림84 ┃ 첫인상도 만
들 수 있다! 86 ┃ 명함을 자산으로 만든 산산 93 ┃ 인지와 인식을 동시에
98 ┃ 대립하면 선명해진다 101
2단계 퍼셉션 바꾸기
인식을 바꿔 고객층을 넓혀라
성인용 라무네 사탕이 실패한 이유는? 111 ┃ 진토닉과 카레는 찰떡궁합?
114 ┃ 퍼셉션 체인지의 5가지 포인트122 ┃ 스포츠인 대신 여성을 공략한
고프로 124 ┃ 제품이 아닌 카테고리의 퍼셉션 바꾸기127 ┃ 미슐랭 레스
토랑 전용 맥주가 있다? 129 ┃ 퍼셉션 확대로 급성장한 줌 133 ┃ 광고로
본 질레트의 본질 136 ┃ 워크맨의 잔혹한 패션쇼138
A RK E T I N G
3단계 퍼셉션 지키기
바람직한 인식을 유지 · 관리하라
가정식 식당 오토야, 기로에 서다147 ┃ 명확한 대립 구도를 만들어라150
┃ 수제인가 공산품인가? 155 ┃ 장수 브랜드가 가진 퍼셉션의 딜레마157
┃고급화 대신 재미를 택한 베이비스타 라면161 ┃ 규동 전문점 요시노야
의 전략 165 ┃맛있고 쉽고 빠르다 171 ┃ 퍼셉션 체인지의 득과 실172
4단계 퍼셉션 파악하기
기존의 인식을 측정하고 분석하라
퍼셉션을 측정해야 하는 이유 178 ┃ 화장품 브랜드 폴라의 평가 시스템
181 ┃퍼셉션 파악에는 교묘함이 필요하다 185 ┃ 아지노모토의 냉동만두
는 가사분담이다 187 ┃정기적 브랜드 조사로는 보이지 않는 것190 ┃ 롯
데, 껌의 퍼셉션을 조사하다194 ┃ 퍼셉션을 파악하는 3가지 측정법200
P E RCE P T I O N M
5단계 퍼셉션 활용하기
사내 홍보와 상품 개발에도 사용할 수 있다
NTT데이터의 사내 혁신 209 ┃직원의 퍼셉션도 분류할 수 있다!214 ┃ 관
여도 스테이지 응용하기 216 ┃ 기꼬만이 인도에 간장을 파는 방법은? 219
┃차이에 기회가 숨어있다 225 ┃ 일본이 역수입하는 말차227
응용편
퍼셉션의 영향력
기업과 비즈니스에 미치는 영향
기업과 비즈니스를 보는 4가지 관점238 ┃소파의 개념을 바꾼 요기보 241
┃에어클로젯, 평상복을 빌려 입는다? 247 ┃안경 가격을 파괴한 와비 파커
250
대담 인지도가 높은데 팔리지 않는 건 왜일까?
252
혼다 데쓰야 × 오토베 다이스케(쿠 마케팅 컴퍼니 대표이사)
마치며
265
A RK E T I N G`;
    expect(
      parseTocBodyEntries(toc)
        .filter(isTocListingEntry)
        .map((e) => e.title),
    ).toEqual([
      '저자 서문 한국의 독자들에게',
      '들어가며',
      '입문편 퍼셉션의 정체',
      '왜 퍼셉션에 주목해야 할까?',
      '인지도 중심 마케팅의 한계',
      '퍼셉션은 무엇일까?',
      '메루카리는 오늘도 평화롭습니다',
      '퍼셉션을 만드는 5가지 요소',
      '최고 매출을 달성한 스웨덴 생협의 비결',
      '코로나19, 마스크에 대한 인식을 바꾸다',
      '왜 지금 퍼셉션에 주목해야 할까?',
      '안내편 퍼셉션의 활용',
      '5단계로 익히는 퍼셉션 활용법',
      '퍼셉션을 관찰하라',
      '세제는 세균을 제거해야 한다',
      '브랜드는 회사가 중요하게 생각하는 것',
      '양극단에 존재하는 퍼셉션과 브랜드',
      '진정성이 주는 2가지 이점',
      '1단계 퍼셉션 만들기',
      '새로운 인식으로 시장을 개척하라',
      '기능만으로는 부족하다',
      '이용자가 늘지 않는 진짜 이유는?',
      'AI학습 앱, 1900개 학원에 도입되다',
      '반복 현상이 퍼셉션을 만든다',
      '퍼셉션 형성으로 대박이 난 시세이도의 남성용 BB크림',
      '첫인상도 만들 수 있다!',
      '명함을 자산으로 만든 산산',
      '인지와 인식을 동시에',
      '대립하면 선명해진다',
      '2단계 퍼셉션 바꾸기',
      '인식을 바꿔 고객층을 넓혀라',
      '성인용 라무네 사탕이 실패한 이유는?',
      '진토닉과 카레는 찰떡궁합?',
      '퍼셉션 체인지의 5가지 포인트',
      '스포츠인 대신 여성을 공략한 고프로',
      '제품이 아닌 카테고리의 퍼셉션 바꾸기',
      '미슐랭 레스토랑 전용 맥주가 있다?',
      '퍼셉션 확대로 급성장한 줌',
      '광고로 본 질레트의 본질',
      '워크맨의 잔혹한 패션쇼',
      '3단계 퍼셉션 지키기',
      '바람직한 인식을 유지 · 관리하라',
      '가정식 식당 오토야, 기로에 서다',
      '명확한 대립 구도를 만들어라',
      '수제인가 공산품인가?',
      '장수 브랜드가 가진 퍼셉션의 딜레마',
      '고급화 대신 재미를 택한 베이비스타 라면',
      '규동 전문점 요시노야의 전략',
      '맛있고 쉽고 빠르다',
      '퍼셉션 체인지의 득과 실',
      '4단계 퍼셉션 파악하기',
      '기존의 인식을 측정하고 분석하라',
      '퍼셉션을 측정해야 하는 이유',
      '화장품 브랜드 폴라의 평가 시스템',
      '퍼셉션 파악에는 교묘함이 필요하다',
      '아지노모토의 냉동만두는 가사분담이다',
      '정기적 브랜드 조사로는 보이지 않는 것',
      '롯데, 껌의 퍼셉션을 조사하다',
      '퍼셉션을 파악하는 3가지 측정법',
      '5단계 퍼셉션 활용하기',
      '사내 홍보와 상품 개발에도 사용할 수 있다',
      'NTT데이터의 사내 혁신',
      '직원의 퍼셉션도 분류할 수 있다!',
      '관여도 스테이지 응용하기',
      '기꼬만이 인도에 간장을 파는 방법은?',
      '차이에 기회가 숨어있다',
      '일본이 역수입하는 말차',
      '응용편 퍼셉션의 영향력',
      '기업과 비즈니스에 미치는 영향',
      '기업과 비즈니스를 보는 4가지 관점',
      '소파의 개념을 바꾼 요기보',
      '에어클로젯, 평상복을 빌려 입는다?',
      '안경 가격을 파괴한 와비 파커',
      '대담 인지도가 높은데 팔리지 않는 건 왜일까? 혼다 데쓰야 × 오토베 다이스케(쿠 마케팅 컴퍼니 대표이사)',
      '마치며',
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

  it('PDF가 쪽수 숫자를 띄운 것과 Chapter가 붙은 목차만 항목으로 둔다', () => {
    const toc = `들어가는 말 7
Chapter 1
핵심 문제는 해결되었습니다 ! 19
Chapter 2
경고를 무시하다: 라틴아메리카의 위기 5 0
Chapter 3
일본의 함정 89
Chapter 4
아시아의 붕괴 121
Chapter 5
부적절한 정책 153Chapter 6
세계를 움직이는 세력: 헤지펀드의 실체 1 77
Chapter 7
그린스펀의 거품 206
Chapter 8
그림자 금융 225
Chapter 9
공포의 총합 242
Chapter 10
돌아온 불황 경제학 265`;
    expect(parseTocBodyEntries(toc).map((e) => [e.title, e.tocPage])).toEqual([
      ['들어가는 말', 7],
      ['Chapter 1 핵심 문제는 해결되었습니다 !', 19],
      ['Chapter 2 경고를 무시하다: 라틴아메리카의 위기', 50],
      ['Chapter 3 일본의 함정', 89],
      ['Chapter 4 아시아의 붕괴', 121],
      ['Chapter 5 부적절한 정책', 153],
      ['Chapter 6 세계를 움직이는 세력: 헤지펀드의 실체', 177],
      ['Chapter 7 그린스펀의 거품', 206],
      ['Chapter 8 그림자 금융', 225],
      ['Chapter 9 공포의 총합', 242],
      ['Chapter 10 돌아온 불황 경제학', 265],
    ]);
    expect(parseTrailingTocPage('위기 5 0')).toBe(50);
    expect(parseTrailingTocPage('실체 1 77')).toBe(177);
  });

  it('줄바꿈으로 끊긴 목차 행을 이어 붙인다', () => {
    const entries = parseTocBodyEntries(`분위기와 시장  32 내 그럴 줄 알았
다!  37 불확실성의 케이크  40`);
    expect(entries.some((e) => e.title.includes('알았 다!'))).toBe(true);
    expect(entries.some((e) => e.title === '다!')).toBe(false);
  });

  it('┃ 없는 줄바꿈도 이어서 본문 제목과 일치한다', () => {
    const entries = parseTocBodyEntries(`메루카리는 오
늘도 평화롭습니다 26
브랜드는 회
사가 중요하게 생각하는 것 55
미슐랭 레스
토랑 전용 맥주가 있다? 129
스포츠인 대신 여성을 공략한
고프로 124
아지노모토의 냉동만두
는 가사분담이다 187`);
    expect(entries.map((e) => [e.title, e.tocPage])).toEqual([
      ['메루카리는 오늘도 평화롭습니다', 26],
      ['브랜드는 회사가 중요하게 생각하는 것', 55],
      ['미슐랭 레스토랑 전용 맥주가 있다?', 129],
      ['스포츠인 대신 여성을 공략한 고프로', 124],
      ['아지노모토의 냉동만두는 가사분담이다', 187],
    ]);
    const groups = runTocBodyCheck(
      [
        {
          pageNum: 55,
          text: '브랜드는 회사가 중요하게 생각하는 것\n본문',
        },
      ],
      `브랜드는 회
사가 중요하게 생각하는 것 55`,
    );
    expect(groups).toHaveLength(1);
    expect(groups[0].label).toBe('브랜드는 회사가 중요하게 생각하는 것');
    expect(groups[0].tocStatus).toBe('match');
    expect(groups[0].tocMismatchReason).toBeUndefined();
    const michelin = runTocBodyCheck(
      [
        {
          pageNum: 129,
          text: '미슐랭 레스토랑 전용 맥주가 있다?\n본문',
        },
      ],
      `미슐랭 레스
토랑 전용 맥주가 있다? 129`,
    );
    expect(michelin).toHaveLength(1);
    expect(michelin[0].label).toBe('미슐랭 레스토랑 전용 맥주가 있다?');
    expect(michelin[0].tocStatus).toBe('match');
  });

  it('줄바꿈으로 떨어진 말은 붙여서 본문과 맞으면 붙인다', () => {
    const groups = runTocBodyCheck(
      [
        { pageNum: 88, text: '안나 카레니나의 법칙\n본문' },
        { pageNum: 99, text: '참고한 책\n본문' },
      ],
      `역 안나 카레니 88
나의 법칙
참고한 책 99`,
    );
    const g = groups.find((x) => x.tocListedPage === 88);
    expect(g?.tocStatus).toBe('match');
    expect(g?.label).toBe('역 안나 카레니나의 법칙');
  });

  it('목차와 본문 제목이 60% 이상 같으면 누락이 아니라 불일치 예상이다', () => {
    expect(
      tocTitleSimilarity('온갖 게 논쟁이 되는 사회', '온갖 게 논란이 되는 사회'),
    ).toBeGreaterThanOrEqual(0.6);
    expect(
      tocTitleSimilarity('역 안나 카레니나의 법칙', '역 안나 카레니나 법칙'),
    ).toBeGreaterThanOrEqual(0.6);
    const debate = runTocBodyCheck(
      [{ pageNum: 120, text: '온갖 게 논란이 되는 사회\n본문' }],
      '온갖 게 논쟁이 되는 사회 120',
    );
    expect(debate[0]?.tocStatus).toBe('mismatch');
    expect(debate[0]?.tocMismatchReason).toBeUndefined();
    expect(debate[0]?.instances[0]?.matchedText).toBe('온갖 게 논란이 되는 사회');
    const anna = runTocBodyCheck(
      [{ pageNum: 88, text: '역 안나 카레니나 법칙\n본문' }],
      '역 안나 카레니나의 법칙 88',
    );
    expect(anna[0]?.tocStatus).toBe('mismatch');
    expect(anna[0]?.tocMismatchReason).toBeUndefined();
    expect(anna[0]?.instances[0]?.matchedText).toBe('역 안나 카레니나 법칙');
  });

  it('목차에 있는 2부 제목은 쪽수가 없어도 결과 목록에 남는다', () => {
    const toc = `들어가는 말 7
2부 무엇이 우리를 변하게 만들었는가`;
    const groups = runTocBodyCheck(
      [{ pageNum: 80, text: '본문만' }],
      toc,
      null,
      '1-2',
    );
    expect(groups.map((g) => g.label)).toEqual([
      '들어가는 말',
      '2부 무엇이 우리를 변하게 만들었는가',
    ]);
    expect(
      groups.find((g) => g.label === '2부 무엇이 우리를 변하게 만들었는가')
        ?.tocStatus,
    ).toBe('missing');
    const twoLine = runTocBodyCheck(
      [{ pageNum: 80, text: '본문만' }],
      `들어가는 말 7
2부
무엇이 우리를 변하게 만들었는가`,
      null,
      '1-2',
    );
    expect(
      twoLine.some((g) => g.label === '2부 무엇이 우리를 변하게 만들었는가'),
    ).toBe(true);
  });

  it('이름표(2부)만 찾고 나머지 제목은 못 찾으면 불일치(이표기)다', () => {
    const oneLine = runTocBodyCheck(
      [{ pageNum: 80, text: '2부\n본문' }],
      '2부 무엇이 우리를 변하게 만들었는가 80',
    );
    expect(oneLine).toHaveLength(1);
    expect(oneLine[0].label).toBe('2부 무엇이 우리를 변하게 만들었는가');
    expect(oneLine[0].tocStatus).toBe('mismatch');
    expect(oneLine[0].tocAdvice).toBeUndefined();
    expect(oneLine[0].instances).toEqual([
      expect.objectContaining({ pageNum: 80, matchedText: '2부' }),
    ]);
    expect(tocBodyMismatchKind(oneLine[0].label, oneLine[0].instances[0].matchedText)).toBe(
      '이표기',
    );
    const twoLine = runTocBodyCheck(
      [{ pageNum: 79, text: '2부\n본문' }],
      '2부\n무엇이 우리를 변하게 만들었는가 80',
    );
    expect(twoLine).toHaveLength(1);
    expect(twoLine[0].label).toBe('2부 무엇이 우리를 변하게 만들었는가');
    expect(twoLine[0].tocStatus).toBe('mismatch');
    expect(twoLine[0].tocAdvice).toBeUndefined();
    expect(twoLine[0].instances[0]?.matchedText).toBe('2부');
    const both = runTocBodyCheck(
      [{ pageNum: 80, text: '2부\n무엇이 우리를 변하게 만들었는가\n본문' }],
      '2부 무엇이 우리를 변하게 만들었는가 80',
    );
    expect(both[0]?.tocStatus).toBe('match');
  });

  it('1부·1장·part 1·chapter1 뒤 제목도 한 세트이고, 이름표만 있으면 불일치(이표기)다', () => {
    const cases = [
      ['1부', '1부 무엇이 우리를 변하게 만들었는가 80'],
      ['1장', '1장 무엇이 우리를 변하게 만들었는가 80'],
      ['part 1', 'part 1 무엇이 우리를 변하게 만들었는가 80'],
      ['chapter1', 'chapter1 무엇이 우리를 변하게 만들었는가 80'],
    ];
    for (const [label, toc] of cases) {
      const partial = runTocBodyCheck([{ pageNum: 80, text: `${label}\n본문` }], toc);
      expect(partial, toc).toHaveLength(1);
      expect(partial[0].label, toc).toBe(`${label} 무엇이 우리를 변하게 만들었는가`);
      expect(partial[0].tocStatus, toc).toBe('mismatch');
      expect(partial[0].tocAdvice, toc).toBeUndefined();
      expect(partial[0].instances, toc).toEqual([
        expect.objectContaining({ pageNum: 80, matchedText: label }),
      ]);
    }
    const twoLine = runTocBodyCheck(
      [{ pageNum: 79, text: 'CHAPTER 1\n본문' }],
      'CHAPTER 1\n무엇이 우리를 변하게 만들었는가 80',
    );
    expect(twoLine).toHaveLength(1);
    expect(twoLine[0].label).toBe('CHAPTER 1 무엇이 우리를 변하게 만들었는가');
    expect(twoLine[0].tocStatus).toBe('mismatch');
    expect(twoLine[0].instances[0]?.matchedText).toBe('CHAPTER 1');
    const both = runTocBodyCheck(
      [{ pageNum: 80, text: '1장\n무엇이 우리를 변하게 만들었는가\n본문' }],
      '1장\n무엇이 우리를 변하게 만들었는가 80',
    );
    expect(both).toHaveLength(1);
    expect(both[0].label).toBe('1장 무엇이 우리를 변하게 만들었는가');
    expect(both[0].tocStatus).toBe('match');
  });

  it('목록 항목 다음 장 제목은 쪽수가 없어도 한 줄로 잇지 않는다', () => {
    const forms = [
      `6) 해외 여행지 구매 항목별 지출 비중 57
PART Ⅳ 국민 국내관광 동향
1. 국민여행조사 주요결과 58`,
      `6) 해외 여행지 구매 항목별 지출 비중 57
국민 국내관광 동향
1. 국민여행조사 주요결과 58`,
    ];
    for (const toc of forms) {
      const titles = parseTocBodyEntries(toc, {
        joinAcrossLines: false,
      }).map((e) => e.title);
      expect(
        titles.some(
          (t) => t.includes('지출 비중') && t.includes('국민 국내관광'),
        ),
      ).toBe(false);
      expect(
        titles.some((t) => t.includes('해외 여행지 구매 항목별 지출 비중')),
      ).toBe(true);
      expect(titles.some((t) => t.includes('국민 국내관광 동향'))).toBe(true);
    }
  });

  it('소제목 줄 다음 2부·3부는 앞에 붙이지 않고 한 세트로 누락에 둔다', () => {
    const toc = `2장  2000년대생을 제대로 바라보는 법 64
태풍의 진로를 예측하듯이 | XYZ 다음은 알파인가
2부  무엇이 우리를 변하게 만들었는가
87
3장 관계에서도 효율을 추구하는 사람들
무제한 콘텐츠와 유한한 시간 | 모두가 가지고 있는 프로필
3부
2000년대생의 세대적 특징 3가지
163
7장 첫 번째 특징: 초합리
4부  세대 갈등을 어떻게 조율할 것인가`;
    const titles = parseTocBodyEntries(toc).map((e) => e.title);
    expect(titles).toContain('2부 무엇이 우리를 변하게 만들었는가');
    expect(titles).toContain('3부 2000년대생의 세대적 특징 3가지');
    expect(titles.some((t) => t.includes('알파인가2부'))).toBe(false);
    expect(titles.some((t) => t.includes('프로필3부'))).toBe(false);
    expect(titles).not.toContain('2000년대생의 세대적 특징 3가지');
    const groups = runTocBodyCheck([{ pageNum: 1, text: '본문만' }], toc);
    const missing = groups.filter((g) => g.tocStatus === 'missing').map((g) => g.label);
    expect(missing).toContain('2부 무엇이 우리를 변하게 만들었는가');
    expect(missing).toContain('3부 2000년대생의 세대적 특징 3가지');
    expect(missing).toContain('4부 세대 갈등을 어떻게 조율할 것인가');
    expect(missing).not.toContain('2000년대생의 세대적 특징 3가지');
  });

  it('3부 이름표만 찾고 뒤 제목은 못 찾으면 한 세트로 불일치(이표기)다', () => {
    const groups = runTocBodyCheck(
      [
        { pageNum: 10, text: '1장 시작\n본문' },
        { pageNum: 40, text: '3부\n본문' },
        { pageNum: 90, text: '4부 세대 갈등을 어떻게 조율할 것인가\n본문' },
      ],
      `1장 시작 10
3부
2000년대생의 세대적 특징 3가지
4부 세대 갈등을 어떻게 조율할 것인가 90`,
      null,
      '1-2',
    );
    expect(groups.some((g) => g.label === '3부')).toBe(false);
    const set = groups.find((g) =>
      g.label.includes('2000년대생의 세대적 특징 3가지'),
    );
    expect(set?.label).toBe('3부 2000년대생의 세대적 특징 3가지');
    expect(set?.tocStatus).toBe('mismatch');
    expect(set?.instances).toEqual([
      expect.objectContaining({ pageNum: 40, matchedText: '3부' }),
    ]);
    const withBu = runTocBodyCheck(
      [
        { pageNum: 10, text: '1장 시작\n본문' },
        { pageNum: 30, text: '2부\n본문' },
        { pageNum: 90, text: '4부 세대 갈등을 어떻게 조율할 것인가\n본문' },
      ],
      `1장 시작 10
2부
무엇이 우리를 변하게 만들었는가
4부 세대 갈등을 어떻게 조율할 것인가 90`,
      null,
      '1-2',
    );
    expect(withBu.some((g) => g.label === '2부')).toBe(false);
    const bu = withBu.find((g) =>
      g.label.includes('무엇이 우리를 변하게 만들었는가'),
    );
    expect(bu?.label).toBe('2부 무엇이 우리를 변하게 만들었는가');
    expect(bu?.tocStatus).toBe('mismatch');
    expect(bu?.instances).toEqual([
      expect.objectContaining({ pageNum: 30, matchedText: '2부' }),
    ]);
  });

  it('같은 쪽수 항목도 각각 따로 두고 제목 옆에 쪽수가 있다', () => {
    const groups = runTocBodyCheck(
      [
        { pageNum: 10, text: '들어가며\n본문' },
        {
          pageNum: 19,
          text: '입문편 퍼셉션의 정체\n왜 퍼셉션에 주목해야 할까?\n본문',
        },
        { pageNum: 23, text: '인지도 중심 마케팅의 한계\n본문' },
      ],
      `들어가며 10
입문편 퍼셉션의 정체
왜 퍼셉션에 주목해야 할까? 19
인지도 중심 마케팅의 한계 23`,
    );
    expect(
      groups.map((g) => [g.label, tocResultPageNumber(g), g.tocStatus]),
    ).toEqual([
      ['들어가며', 10, 'match'],
      ['입문편 퍼셉션의 정체', null, 'match'],
      ['왜 퍼셉션에 주목해야 할까?', 19, 'match'],
      ['인지도 중심 마케팅의 한계', 23, 'match'],
    ]);
  });

  it('같은 쪽의 1.·1)·2) 항목은 / 로 잇지 않고 각각 둔다', () => {
    const groups = runTocBodyCheck(
      [{ pageNum: 1, text: '1. 한국 여행시장 규모\n본문' }],
      `1. 한국 여행시장 규모 1
1) 방한 외래관광객, 국민 해외관광객 1
2) 국민 국내여행 총량 1`,
    );
    expect(groups.map((g) => g.label)).toEqual([
      '1. 한국 여행시장 규모',
      '1) 방한 외래관광객, 국민 해외관광객',
      '2) 국민 국내여행 총량',
    ]);
    expect(groups.every((g) => !String(g.label).includes(' / '))).toBe(true);
  });

  it('에필로그 288 · 주 292 · 참고한 책 297은 각각 따로 둔다', () => {
    const toc = `288
에필로그
새천년 즈믄둥이가 성인이 된 날
292
주
지금의 세대를 보면 지금의 시대가 보인다
참고한 책  297`;
    expect(parseTocBodyEntries(toc).map((e) => [e.title, e.tocPage])).toEqual([
      ['에필로그 새천년 즈믄둥이가 성인이 된 날', 288],
      ['주 지금의 세대를 보면 지금의 시대가 보인다', 292],
      ['참고한 책', 297],
    ]);
    const groups = runTocBodyCheck([{ pageNum: 1, text: '본문만' }], toc);
    expect(
      groups.map((g) => [g.label, tocResultPageNumber(g)]),
    ).toEqual([
      ['에필로그 새천년 즈믄둥이가 성인이 된 날', 288],
      ['주 지금의 세대를 보면 지금의 시대가 보인다', 292],
      ['참고한 책', 297],
    ]);
  });

  it('추천사 7 다음 줄 11은 프롤로그 쪽수이고, 누락이어도 그 숫자가 남는다', () => {
    const toc = `추천사  7
11
프롤로그
일이 1이 되는 순간
1부
2000년대생의 등장
23
1장 시작`;
    expect(parseTocBodyEntries(toc).map((e) => [e.title, e.tocPage])).toEqual([
      ['추천사', 7],
      ['프롤로그 일이 1이 되는 순간', 11],
      ['1부 2000년대생의 등장', null],
      ['1장 시작', 23],
    ]);
    const groups = runTocBodyCheck(
      [{ pageNum: 4, text: '본문만 있고 제목은 없다' }],
      toc,
    );
    const prolog = groups.find((g) => g.label.includes('프롤로그'));
    expect(prolog?.tocStatus).toBe('missing');
    expect(prolog?.label).toBe('프롤로그 일이 1이 되는 순간');
    expect(tocResultPageNumber(prolog)).toBe(11);
  });

  it('제목 옆 쪽수는 목차 숫자이고, 쪽 맞추기 펼침면에 있으면 일치한다', () => {
    const groups = runTocBodyCheck(
      [
        {
          pageNum: 6,
          text: '프롤로그\n일이 1이 되는 순간\n본문',
        },
      ],
      `프롤로그
일이 1이 되는 순간 11`,
      null,
      undefined,
      (p) => (p === 6 ? '10-11' : String(p)),
    );
    expect(groups).toHaveLength(1);
    expect(groups[0].label).toBe('프롤로그 일이 1이 되는 순간');
    expect(tocResultPageNumber(groups[0])).toBe(11);
    expect(groups[0].tocListedPage).toBe(11);
    expect(groups[0].tocStatus).toBe('match');
    expect(groups[0].tocMismatchReason).toBeUndefined();
  });

  it('프롤로그 이름표만 찾고 뒤 제목은 못 찾으면 한 세트로 불일치(이표기)다', () => {
    const groups = runTocBodyCheck(
      [{ pageNum: 6, text: '프롤로그\n본문' }],
      `추천사  7
프롤로그
일이 1이 되는 순간 11
참고한 책  297`,
    );
    expect(groups.some((g) => g.label === '프롤로그')).toBe(false);
    const prolog = groups.find((g) => g.label.includes('프롤로그'));
    expect(prolog?.label).toBe('프롤로그 일이 1이 되는 순간');
    expect(prolog?.tocStatus).toBe('mismatch');
    expect(prolog?.instances).toEqual([
      expect.objectContaining({ pageNum: 6, matchedText: '프롤로그' }),
    ]);
    expect(groups.find((g) => g.label === '추천사')).toBeTruthy();
    expect(groups.find((g) => g.label === '참고한 책')).toBeTruthy();
  });

  it('저자 서문 / 한국의 독자들에게는 한 항목으로 잇고 5쪽에서 일치한다', () => {
    const tocForms = [
      '저자 서문\n한국의 독자들에게\n05',
      '저자 서문\n한국의 독자들에게 05',
    ];
    for (const toc of tocForms) {
      expect(
        parseTocBodyEntries(toc).map((e) => [e.title, e.tocPage]),
      ).toEqual([['저자 서문 한국의 독자들에게', 5]]);
    }
    const groups = runTocBodyCheck(
      [
        {
          pageNum: 5,
          text: '저자 서문\n한국의 독자들에게\n본문',
        },
      ],
      '저자 서문\n한국의 독자들에게\n05',
    );
    expect(groups).toHaveLength(1);
    expect(groups[0].label).toBe('저자 서문 한국의 독자들에게');
    expect(groups[0].tocStatus).toBe('match');
    expect(groups[0].tocMismatchReason).toBeUndefined();
  });

  it('두 줄 목차는 한 쪽수이고 다음 항목 쪽수를 가져가지 않는다', () => {
    expect(
      parseTocBodyEntries(`저자 서문
한국의 독자들에게
10
들어가며`).map((e) => [e.title, e.tocPage]),
    ).toEqual([
      ['저자 서문 한국의 독자들에게', null],
      ['들어가며', 10],
    ]);
    const author = runTocBodyCheck(
      [
        { pageNum: 5, text: '저자 서문\n한국의 독자들에게\n본문' },
        { pageNum: 10, text: '들어가며\n본문' },
      ],
      `저자 서문
한국의 독자들에게
10
들어가며`,
    );
    const authorG = author.find((g) => g.label.includes('독자'));
    expect(authorG?.tocListedPage).not.toBe(10);
    expect(authorG?.tocStatus).toBe('match');
    expect(authorG?.tocMismatchReason).toBeUndefined();

    const talkToc = `대담 인지도가 높은데 팔리지 않는 건 왜일까?
252
혼다 데쓰야 × 오토베 다이스케(쿠 마케팅 컴퍼니 대표이사)
마치며
265`;
    expect(
      parseTocBodyEntries(talkToc).map((e) => [e.title, e.tocPage]),
    ).toEqual([
      [
        '대담 인지도가 높은데 팔리지 않는 건 왜일까? 혼다 데쓰야 × 오토베 다이스케(쿠 마케팅 컴퍼니 대표이사)',
        252,
      ],
      ['마치며', 265],
    ]);
    const talk = runTocBodyCheck(
      [
        {
          pageNum: 252,
          text: '대담 인지도가 높은데 팔리지 않는 건 왜일까?\n혼다 데쓰야 × 오토베 다이스케(쿠 마케팅 컴퍼니 대표이사)\n본문',
        },
        { pageNum: 265, text: '마치며\n본문' },
      ],
      talkToc,
    );
    const talkG = talk.find((g) => g.label.includes('대담'));
    expect(talkG?.tocListedPage).toBe(252);
    expect(talkG?.tocStatus).toBe('match');
    expect(talk.some((g) => g.label.startsWith('혼다'))).toBe(false);
  });

  it('쪽수 없는 장 제목은 다음 항목과 잇지 않는다', () => {
    const entries = parseTocBodyEntries(`5단계로 익히는 퍼셉션 활용법
퍼셉션을 관찰하라 51`);
    expect(entries.map((e) => [e.title, e.tocPage])).toEqual([
      ['5단계로 익히는 퍼셉션 활용법', null],
      ['퍼셉션을 관찰하라', 51],
    ]);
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

  it('PART와 로마자·숫자를 붙여 PART Ⅰ 제목으로 보인다', () => {
    expect(
      parseTocBodyEntries(
        'PART\n한국 관광산업\nⅠ 1. 한국 여행시장 규모 ··· 1\nPART\n2 돈의 세계\n45\nPART\n빅데이터 활용 여행행태\n1. 지역별 방문자수 68\nⅤ\n2. 지역별 검색건수 69',
      ).map((e) => e.title),
    ).toEqual(
      expect.arrayContaining([
        'PART Ⅰ 한국 관광산업',
        '1. 한국 여행시장 규모',
        'PART 2 돈의 세계',
        'PART Ⅴ 빅데이터 활용 여행행태',
        '1. 지역별 방문자수',
      ]),
    );
    const groups = runTocBodyCheck(
      [{ pageNum: 8, text: 'PART\n한국 관광산업\nⅠ\n1. 한국 여행시장 규모' }],
      'PART\n한국 관광산업\nⅠ 1. 한국 여행시장 규모 1',
      null,
      '3',
    );
    expect(groups.find((g) => g.label === 'PART Ⅰ 한국 관광산업')?.tocStatus).toBe(
      'match',
    );
    expect(groups.some((g) => /PART\s+한국/.test(g.label))).toBe(false);
  });

  it('PART Ⅰ 제목은 본문 순서가 PART 제목 Ⅰ이어도 제목 줄로 보고 일치한다', () => {
    const pages = [
      {
        pageNum: 8,
        text: 'PART\n한국 관광산업\nⅠ\n1. 한국 여행시장 규모',
        items: [
          { str: 'PART', transform: [6, 0, 0, 6, 40, 200] },
          { str: '한국 관광산업', transform: [14, 0, 0, 14, 40, 180] },
          { str: 'Ⅰ', transform: [23, 0, 0, 23, 40, 150] },
          { str: '1. 한국 여행시장 규모', transform: [10, 0, 0, 10, 40, 100] },
        ],
        itemRefs: [
          { str: 'PART', transform: [6, 0, 0, 6, 40, 200] },
          { str: '한국 관광산업', transform: [14, 0, 0, 14, 40, 180] },
          { str: 'Ⅰ', transform: [23, 0, 0, 23, 40, 150] },
          { str: '1. 한국 여행시장 규모', transform: [10, 0, 0, 10, 40, 100] },
        ],
      },
    ];
    const groups = runTocBodyCheck(
      pages,
      'PART\n한국 관광산업\nⅠ 1. 한국 여행시장 규모 1',
      null,
      null,
    );
    const part = groups.find((g) => g.label === 'PART Ⅰ 한국 관광산업');
    expect(part?.tocStatus).toBe('match');
    expect(part?.tocMismatchReason).toBeUndefined();
  });

  it('본문보다 작은 PART도 제목 묶음에 남겨 일치로 잡는다', () => {
    const glyph = (str, x, y, fs) => ({
      str,
      width: Math.max(str.length, 1) * fs * 0.5,
      transform: [fs, 0, 0, fs, x, y],
    });
    const items = [
      glyph('Ⅰ', 340, 636, 9),
      glyph('. 한국 관광산업', 348, 636, 9),
      glyph('PART', 73, 599, 6),
      glyph('Ⅰ', 69, 578, 23),
      glyph(' ', 92, 578, 23),
      glyph('한국 관광산업', 102, 581, 14),
      glyph('1. 한국 여행시장 규모', 65, 525, 11),
      glyph('방한 외래관광객이 늘었다.', 65, 480, 10),
      glyph('본문 문장이 이어진다.', 65, 460, 10),
    ];
    let pos = 0;
    const itemRefs = items.map((it, itemIndex) => {
      const start = pos;
      pos += it.str.length + 1;
      return { itemIndex, start, end: start + it.str.length };
    });
    const groups = runTocBodyCheck(
      [
        {
          pageNum: 1,
          text: items.map((it) => it.str).join('\n'),
          items,
          itemRefs,
        },
      ],
      'PART Ⅰ 한국 관광산업 1',
    );
    const part = groups.find((g) => g.label === 'PART Ⅰ 한국 관광산업');
    expect(part?.tocStatus).toBe('match');
    expect(part?.instances[0]?.matchedText).toBe('PART Ⅰ 한국 관광산업');
    expect(part?.instances[0]?.visualItemIndexes).toEqual([2, 3, 4, 5]);
    const highlights = buildTocPageHighlights({
      pageNum: 1,
      pageData: {
        pageNum: 1,
        text: items.map((it) => it.str).join('\n'),
        items,
        itemRefs,
      },
      results: [part],
      resultVisibility: {},
      selectedInstance: null,
      activeGroupKey: null,
    });
    expect(highlights.map((h) => h.itemIndexes)).toEqual([[2, 3, 4, 5]]);
    expect(highlights[0].category).toBe('toc-body');
    expect(highlights[0].editPayload.matchedText).toBe('PART Ⅰ 한국 관광산업');
    expect(highlights[0].editPayload.pageNum).toBe(1);
    expect(highlights[0].editPayload.highlightRound).toBeUndefined();
    expect(highlights[0].editPayload.itemIndexes).toBeUndefined();
    expect(
      tocHighlightCoveredByManual(highlights[0], [
        {
          category: 'manual',
          instances: [
            {
              pageNum: 1,
              index: highlights[0].start,
              matchedText: highlights[0].matchedText,
            },
          ],
        },
      ]),
    ).toBe(true);
  });

  it('본문 PART·제목·Ⅲ 순서와 Ⅲ 제목 줄 모두 PART Ⅲ로 찾는다', () => {
    const toc = `PART
국민 해외관광 동향
Ⅲ 1. 한국관광통계 48`;
    const byText = runTocBodyCheck(
      [{ pageNum: 48, text: 'PART\n국민 해외관광 동향\nⅢ\n1. 한국관광통계' }],
      toc,
    );
    expect(
      byText.find((g) => g.label === 'PART Ⅲ 국민 해외관광 동향')?.tocStatus,
    ).toBe('match');

    let text = '';
    const items = [];
    const itemRefs = [];
    const add = (str, size, x, y) => {
      const start = text.length;
      items.push({ str, transform: [size, 0, 0, size, x, y], width: str.length * size * 0.5 });
      itemRefs.push({ start, end: start + str.length, itemIndex: items.length - 1 });
      text += `${str}\n`;
    };
    add('PART', 6, 40, 220);
    add('Ⅲ', 23, 40, 190);
    add('국민 해외관광 동향', 16, 80, 190);
    add('1. 한국관광통계', 10, 40, 140);
    const byVisual = runTocBodyCheck(
      [{ pageNum: 48, text, items, itemRefs }],
      toc,
    );
    const part = byVisual.find((g) => g.label === 'PART Ⅲ 국민 해외관광 동향');
    expect(part?.tocStatus).toBe('match');
    expect(part?.tocMismatchReason).toBeUndefined();
  });

  it('표 구간이 앞쪽에 있어도 제목면 PART Ⅲ을 찾는다', () => {
    const pages = [
      { pageNum: 8, text: 'PART 한국 관광산업' },
      { pageNum: 48, text: 'PART\n국민 해외관광 동향\nⅢ\n1. 한국관광통계' },
    ];
    const groups = runTocBodyCheck(
      pages,
      'PART\n국민 해외관광 동향\nⅢ 1. 한국관광통계 48',
      null,
      null,
      undefined,
      {
        sheetRanges: [
          {
            title: 'PART Ⅲ 국민 해외관광 동향',
            label: 'PART Ⅲ',
            kind: 'bu',
            start: 1,
            end: 20,
            tocPage: 1,
          },
        ],
      },
    );
    expect(
      groups.find((g) => g.label === 'PART Ⅲ 국민 해외관광 동향')?.tocStatus,
    ).toBe('match');
  });

  it('PART와 제목이 한 줄이면 다음 목록의 Ⅰ을 붙여 PART Ⅰ 제목으로 둔다', () => {
    const toc = `PART 한국 관광산업
Ⅰ 1. 한국 여행시장 규모 1`;
    for (const joinAcrossLines of [true, false]) {
      expect(
        parseTocBodyEntries(toc, { joinAcrossLines }).map((e) => e.title),
      ).toEqual(['PART Ⅰ 한국 관광산업', '1. 한국 여행시장 규모']);
    }
  });

  it('본문에 Ⅰ이 없어도 PART 제목 글이 있으면 일치한다', () => {
    let text = '';
    const items = [];
    const itemRefs = [];
    const addLine = (str, size, y) => {
      const start = text.length;
      items.push({ str, transform: [size, 0, 0, size, 48, y] });
      itemRefs.push({
        start,
        end: start + str.length,
        itemIndex: items.length - 1,
      });
      text += `${str}\n`;
    };
    addLine('PART 한국 관광산업', 12, 200);
    addLine('1. 한국 여행시장 규모', 10, 150);
    const pages = [{ pageNum: 8, text, items, itemRefs }];
    const groups = runTocBodyCheck(
      pages,
      'PART 한국 관광산업\nⅠ 1. 한국 여행시장 규모 8',
    );
    const part = groups.find((g) => g.label === 'PART Ⅰ 한국 관광산업');
    expect(part?.tocStatus).toBe('match');
    expect(part?.tocMismatchReason).toBeUndefined();
    expect(
      groups.find((g) => g.label === '1. 한국 여행시장 규모')?.tocStatus,
    ).toBe('match');
  });

  it('좌표 글에 없는 Ⅰ이 page.text에만 있어도 목차에서 PART에 붙인다', () => {
    const glyph = (str, x, y) => ({
      str,
      transform: [10, 0, 0, 10, x, y],
      width: str.length * 10,
    });
    const pages = [
      {
        pageNum: 2,
        text: 'PART 한국 관광산업\nⅠ\n1. 한국 여행시장 규모 1',
        items: [
          glyph('PART 한국 관광산업', 50, 500),
          glyph('1. 한국 여행시장 규모 1', 50, 440),
        ],
      },
    ];
    const extracted = extractTocTextFromPdfPages(pages, '2');
    expect(extracted.split('\n')).toEqual([
      'PART 한국 관광산업',
      'Ⅰ',
      '1. 한국 여행시장 규모 1',
    ]);
    expect(
      parseTocBodyEntries(extracted, { joinAcrossLines: false }).map(
        (e) => e.title,
      ),
    ).toEqual(['PART Ⅰ 한국 관광산업', '1. 한국 여행시장 규모']);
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

  it('본문보다 작은 PART도 제목에 붙여 일치로 잡는다', () => {
    const mk = (str, y, fs, x = 48) => ({
      str,
      width: str.length * fs,
      transform: [fs, 0, 0, fs, x, y],
    });
    const items = [
      mk('본문 문장입니다.', 400, 10),
      mk('본문 문장입니다.', 370, 10),
      mk('본문 문장입니다.', 340, 10),
      mk('본문 문장입니다.', 310, 10),
      mk('PART', 220, 7),
      mk('Ⅰ 한국 관광산업', 198, 18),
    ];
    let pos = 0;
    const itemRefs = items.map((it, itemIndex) => {
      const r = { itemIndex, start: pos, end: pos + it.str.length };
      pos += it.str.length + 1;
      return r;
    });
    const groups = runTocBodyCheck(
      [
        {
          pageNum: 1,
          text: items.map((it) => it.str).join('\n'),
          items,
          itemRefs,
        },
      ],
      'PART Ⅰ 한국 관광산업 1',
    );
    expect(groups[0]?.tocStatus).toBe('match');
    expect(groups[0]?.instances[0]?.matchedText).toContain('PART');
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

  it('쪽 맞추기 펼침면으로 비교한다 — 목차 쪽이 그 장에 있으면 일치', () => {
    const pages = [1, 2, 3, 4, 5, 6].map((n) =>
      page(n, [
        mk(n === 4 ? '경고를 무시하다' : '본문 글', 100, 500, n === 4 ? 20 : 10),
        mk('본문 이어짐', 100, 300),
        mk(String(n - 2), 200, 80),
      ]),
    );
    const ok = runTocBodyCheck(
      pages,
      '경고를 무시하다 2',
      null,
      undefined,
      (p) => (p === 4 ? '2' : String(p)),
    );
    expect(ok[0]?.tocStatus).toBe('match');
    expect(tocResultPageNumber(ok[0])).toBe(2);
    const off = runTocBodyCheck(
      pages,
      '경고를 무시하다 1',
      null,
      undefined,
      (p) => (p === 4 ? '2' : String(p)),
    );
    expect(off[0]?.tocMismatchReason).toBe('page-differs');
    expect(off[0]?.tocFoundPrintLabel).toBe('2');
  });

  it('목차 5·10과 파일 5·10이 같으면 면주 04•05 때문에 쪽수 다름으로 보지 않는다', () => {
    const pages = [4, 5, 6, 7, 8, 9, 10, 11].map((n) => {
      const folio =
        n % 2 === 1
          ? `${String(n - 1).padStart(2, '0')} • ${String(n).padStart(2, '0')}`
          : '이어짐';
      const title =
        n === 5
          ? '저자 서문 한국의 독자들에게'
          : n === 10
            ? '들어가며'
            : '본문 글';
      return page(n, [
        mk(title, 400, 500, n === 5 || n === 10 ? 20 : 10),
        mk('본문 이어짐', 100, 300),
        mk(folio, 200, 80),
      ]);
    });
    const groups = runTocBodyCheck(
      pages,
      '저자 서문 한국의 독자들에게 05\n들어가며 10',
      null,
      '14-17',
    );
    const author = groups.find((g) => g.label.includes('독자'));
    const intro = groups.find((g) => g.label === '들어가며');
    expect(author?.tocStatus).toBe('match');
    expect(author?.tocMismatchReason).toBeUndefined();
    expect(intro?.tocStatus).toBe('match');
    expect(intro?.tocMismatchReason).toBeUndefined();
  });

  it('쪽 맞추기 펼침면 10-11이면 목차 10과 11 모두 그 장에서 일치한다', () => {
    const label = (p) => (p === 6 ? '10-11' : String(p));
    const pages = [{ pageNum: 6, text: '분위기 경제\n본문' }];
    expect(
      runTocBodyCheck(pages, '분위기 경제 11', null, undefined, label)[0]?.tocStatus,
    ).toBe('match');
    expect(
      runTocBodyCheck(pages, '분위기 경제 10', null, undefined, label)[0]?.tocStatus,
    ).toBe('match');
    expect(
      runTocBodyCheck(pages, '분위기 경제 9', null, undefined, label)[0]
        ?.tocMismatchReason,
    ).toBe('page-differs');
  });

  it('목차 추천사 7은 그 장 아래 인쇄 쪽 7과 같으면 일치한다', () => {
    const pages = [
      { pageNum: 4, text: '빈 면' },
      { pageNum: 5, text: '추천사\n『2000년생이 온다』에서 가장 인상 깊은 것은\n7' },
    ];
    const label = (p) => (p === 4 ? '6P' : p === 5 ? '7P' : `${p}P`);
    const ok = runTocBodyCheck(pages, '추천사 7', null, undefined, label);
    expect(ok[0]?.tocStatus).toBe('match');
    expect(tocResultPageNumber(ok[0])).toBe(7);
    expect(ok[0]?.tocMismatchReason).toBeUndefined();
    const off = runTocBodyCheck(pages, '추천사 6', null, undefined, label);
    expect(off[0]?.tocMismatchReason).toBe('page-differs');
    expect(off[0]?.tocFoundPrintLabel).toBe('7');
  });

  it('쪽 맞추기 펼침면 6-7P에서 추천사 7은 일치하고 알약은 7이다', () => {
    const pages = [{ pageNum: 4, text: '추천사\n본문\n7' }];
    const label = (p) => (p === 4 ? '6-7P' : `${p}P`);
    const groups = runTocBodyCheck(pages, '추천사 7', null, undefined, label);
    expect(groups[0]?.tocStatus).toBe('match');
    expect(groups[0]?.tocMismatchReason).toBeUndefined();
    expect(tocResultPageNumber(groups[0])).toBe(7);
    expect(tocResultDisplayPage(groups[0])).toBe('7');
  });

  it('펼침면 6-7에서 추천사가 오른쪽이면 목차 7만 일치한다', () => {
    const mk = (str, x, y, fs = 10) => ({
      str,
      width: str.length * fs * 0.6,
      transform: [fs, 0, 0, fs, x, y],
    });
    const items = [
      mk('빈 면', 40, 500),
      mk('추천사', 420, 500, 20),
      mk('본문', 420, 300),
      mk('6', 80, 40),
      mk('7', 520, 40),
    ];
    let pos = 0;
    const itemRefs = items.map((it, itemIndex) => {
      const r = { itemIndex, start: pos, end: pos + it.str.length };
      pos += it.str.length + 1;
      return r;
    });
    const pages = [
      { pageNum: 4, text: items.map((i) => i.str).join('\n'), items, itemRefs },
    ];
    const label = () => '6-7';
    expect(
      runTocBodyCheck(pages, '추천사 7', null, undefined, label)[0]?.tocStatus,
    ).toBe('match');
    const off = runTocBodyCheck(pages, '추천사 6', null, undefined, label);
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

  it('쪽마다 줄 묶음을 다시 만들지 않아 못 찾는 제목이 많아도 한 번에 끝난다', () => {
    const pages = Array.from({ length: 40 }, (_, i) => {
      const items = [];
      const itemRefs = [];
      let text = '';
      for (let y = 0; y < 80; y++) {
        const str = `본문 줄 ${y} 관광 통계 내용`;
        const start = text.length;
        items.push({
          str,
          transform: [10, 0, 0, 10, 40, 800 - y * 9],
          width: 140,
        });
        itemRefs.push({
          start,
          end: start + str.length,
          itemIndex: items.length - 1,
        });
        text += `${str}\n`;
      }
      return { pageNum: i + 1, text, items, itemRefs };
    });
    const toc = Array.from({ length: 18 }, (_, i) => `없는제목${i} ${8 + i}`).join('\n');
    const started = Date.now();
    const groups = runTocBodyCheck(pages, toc);
    expect(Date.now() - started).toBeLessThan(4000);
    expect(groups.some((g) => g.tocStatus === 'missing')).toBe(true);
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

  it('편집배열표 ranges가 있으면 제목은 그 항목 구간 안에서만 찾는다', () => {
    const pages = [
      { pageNum: 21, text: '본문 1장 첫째 제목은 여기\n본문' },
      { pageNum: 40, text: '본문 언급: 1장 첫째\n본문' },
    ];
    const toc = '1장 첫째 21\n2장 둘째 50';
    // 표 구간: 1장은 21~39 — 40쪽의 「1장 첫째」 언급은 구간 밖
    const sheetRanges = [
      { title: '1장 첫째', label: '1장', kind: 'jang', start: 21, end: 39, tocPage: 21 },
      { title: '2장 둘째', label: '2장', kind: 'jang', start: 50, end: null, tocPage: 50 },
    ];
    const groups = runTocBodyCheck(pages, toc, null, undefined, undefined, {
      sheetRanges,
    });
    const first = groups.find((g) => g.label === '1장 첫째');
    expect(first?.tocStatus).toBe('match');
    expect(first?.instances[0]?.pageNum).toBe(21);

    // 표 구간 밖(50~)에만 있으면 못 찾은 것으로 본다
    const shifted = runTocBodyCheck(pages, toc, null, undefined, undefined, {
      sheetRanges: sheetRanges.map((r) =>
        r.label === '1장' ? { ...r, start: 50 } : r,
      ),
    });
    expect(shifted.find((g) => g.label === '1장 첫째')?.tocStatus).toBe(
      'missing',
    );

    // 표에 없는 항목(이름표 없는 소제목)은 지금처럼 책 전체에서 찾는다
    const noLabelPages = [
      { pageNum: 5, text: '본문' },
      { pageNum: 90, text: '본문\n소제목 하나' },
    ];
    const noLabel = runTocBodyCheck(
      noLabelPages,
      '1장 첫째 21\n소제목 하나 90',
      null,
      undefined,
      undefined,
      { sheetRanges: [sheetRanges[0]] },
    );
    const sub = noLabel.find((g) => g.label === '소제목 하나');
    expect(sub?.tocStatus).toBe('match');
    expect(sub?.instances[0]?.pageNum).toBe(90);
  });
});

describe('펼침면 목차 읽기', () => {
  it('한 장에 두 쪽이 나란히 실린 목차는 왼쪽 쪽을 다 읽고 오른쪽 쪽을 읽는다', async () => {
    const { physicalTocLinesFromPage } = await import('./tocSource.js');
    const it = (str, x, y) => ({ str, width: str.length * 8, transform: [8, 0, 0, 8, x, y] });
    const page = {
      pageNum: 1,
      items: [
        it('1부 바다', 40, 500), it('2부 산책', 460, 500),
        it('1장 파도 소리', 40, 470), it('23', 300, 470), it('3장 저녁노을', 460, 470), it('87', 720, 470),
        it('2장 모래성', 40, 440), it('45', 300, 440), it('4장 바람길', 460, 440), it('96', 720, 440),
      ],
    };
    expect(physicalTocLinesFromPage(page)).toEqual([
      '1부 바다', '1장 파도 소리 23', '2장 모래성 45',
      '2부 산책', '3장 저녁노을 87', '4장 바람길 96',
    ]);
  });
});

describe('면주 홈 자리와 목차 제목 찾기', () => {
  const makePage = (pageNum, { topTitle = false } = {}) => {
    const raw = [];
    if (topTitle) raw.push({ str: '들어가는 말', transform: [9, 0, 0, 9, 331, 560] });
    raw.push({ str: '이 책의 첫 문장은 여기에서 시작됩니다', transform: [10.5, 0, 0, 10.5, 105, 337], width: 300 });
    raw.push({ str: '그리고 두 번째 문장이 이어집니다', transform: [10.5, 0, 0, 10.5, 105, 315], width: 300 });
    raw.push({ str: '마지막 문장은 이렇게 끝납니다', transform: [10.5, 0, 0, 10.5, 105, 293], width: 300 });
    raw.push({ str: '들어가는 말', transform: [6.2, 0, 0, 6.2, 333, 97] });
    raw.push({ str: String(pageNum), transform: [12, 0, 0, 12, 368, 96] });
    let text = '';
    const itemRefs = [];
    raw.forEach((it, itemIndex) => {
      if (text) text += '\n';
      itemRefs.push({ start: text.length, end: text.length + it.str.length, itemIndex });
      text += it.str;
    });
    return { pageNum, text, items: raw, itemRefs };
  };

  it('쪽 위쪽의 작은 제목은 면주 홈 자리(아래 오른쪽)가 아니므로 면주로 빼지 않는다', () => {
    const pages = [];
    for (let p = 1; p <= 16; p++) pages.push(makePage(p, { topTitle: p === 7 }));
    const groups = runTocBodyCheck(pages, '들어가는 말 7');
    expect(groups).toHaveLength(1);
    expect(groups[0].tocStatus).toBe('match');
    expect(groups[0].instances[0]?.pageNum).toBe(7);
  });

  it('홈 자리의 작은 면주 글만 있으면 예전처럼 찾지 못한 것으로 본다', () => {
    const pages = [];
    for (let p = 1; p <= 16; p++) pages.push(makePage(p));
    const groups = runTocBodyCheck(pages, '들어가는 말 7');
    expect(groups[0].tocStatus).toBe('missing');
  });
});

describe('부 제목 — 부제가 그림이고 도비라에 큰 이름표만 글자일 때', () => {
  const withRefs = (pageNum, raw) => {
    let text = '';
    const itemRefs = [];
    raw.forEach((it, itemIndex) => {
      if (text) text += '\n';
      itemRefs.push({ start: text.length, end: text.length + it.str.length, itemIndex });
      text += it.str;
    });
    return { pageNum, text, items: raw, itemRefs };
  };

  it('도비라 쪽 큰 이름표를 본문 제목으로 잡아 불일치 예상(이표기)으로 남긴다', () => {
    const bodyText = '본문 문장이 길게 이어집니다. '.repeat(8);
    const pages = [
      withRefs(1, [
        { str: bodyText, transform: [10, 0, 0, 10, 80, 400], width: 300 },
        { str: '1', transform: [9, 0, 0, 9, 30, 30] },
      ]),
      withRefs(11, [
        { str: '20', transform: [9, 0, 0, 9, 50, 44] },
        { str: '2000년생이 온다', transform: [6, 0, 0, 6, 280, 48] },
        { str: '21', transform: [9, 0, 0, 9, 700, 44] },
        { str: '프롤로그 일이 1이 되는 순간', transform: [6, 0, 0, 6, 500, 48] },
        { str: '1', transform: [17.3, 0, 0, 17.3, 600, 538] },
        { str: '부', transform: [19, 0, 0, 19, 615, 538] },
      ]),
    ];
    const label = (n) => (n === 11 ? '20-21' : String(n));
    const groups = runTocBodyCheck(pages, '1부 2000년대생의 등장', null, undefined, label);
    expect(groups).toHaveLength(1);
    expect(groups[0].tocStatus).toBe('mismatch');
    expect(groups[0].instances[0]?.pageNum).toBe(11);
    const body = groups[0].instances[0]?.matchedText ?? '';
    expect(tocBodyMismatchKind(groups[0].label, body)).toBe('이표기');
    expect(body.replace(/\s+/g, '')).toBe('1부');
  });

  it('큰 이름표가 없는 일반 누락은 그대로 누락이다', () => {
    const bodyText = '본문 문장이 길게 이어집니다. '.repeat(8);
    const pages = [
      withRefs(1, [
        { str: bodyText, transform: [10, 0, 0, 10, 80, 400], width: 300 },
        { str: '5', transform: [9, 0, 0, 9, 30, 30] },
      ]),
    ];
    const groups = runTocBodyCheck(pages, '1부 2000년대생의 등장');
    expect(groups[0].tocStatus).toBe('missing');
  });
});

describe('부 제목 일부만 본문에 있을 때', () => {
  it('작은 글씨라도 이름표 글자가 일부 있으면 불일치(이표기), 아예 없으면 누락이다', () => {
    const withText = '머리말 다음에 1부 이야기가 시작됩니다. '.repeat(4);
    const pages = [
      {
        pageNum: 1,
        text: withText,
        items: [
          { str: withText, transform: [10, 0, 0, 10, 80, 400], width: 300 },
          { str: '1', transform: [9, 0, 0, 9, 30, 30] },
        ],
      },
    ];
    const found = runTocBodyCheck(pages, '1부 2000년대생의 등장');
    expect(found[0].tocStatus).toBe('mismatch');
    expect(found[0].instances[0]?.matchedText).toBe('1부');
    expect(tocBodyMismatchKind(found[0].label, found[0].instances[0].matchedText)).toBe('이표기');

    const absent = runTocBodyCheck(
      [{ ...pages[0], text: '본문만 있습니다. '.repeat(6), items: [{ str: '본문만 있습니다. '.repeat(6), transform: [10, 0, 0, 10, 80, 400], width: 300 }] }],
      '1부 2000년대생의 등장',
    );
    expect(absent[0].tocStatus).toBe('missing');
  });
});

describe('hashiraMismatchReason — 목차와 하시라가 뭐가 다른지', () => {
  it('빠진 글자·다른 제목·다른 장·띄어쓰기를 각각 설명한다', async () => {
    const { hashiraMismatchReason } = await import('./tocBodyCheck.js');
    const quote = hashiraMismatchReason(
      '4장 ‘융통성의 세상’에서 ‘원칙의 세상’으로',
      '4장 ‘융통성의 세상’에서 원칙의 세상’으로',
    );
    expect(quote).toContain('「‘」가 빠져 있습니다');
    expect(quote).toContain('‘원칙의');
    const epilogue = hashiraMismatchReason(
      '에필로그 새천년 즈믄둥이가 성인이 된 날',
      '에필로그 지금의 세대를 보면 지금의 시대가 보인다',
    );
    expect(epilogue).toContain('새천년 즈믄둥이가 성인이 된 날');
    expect(epilogue).toContain('지금의 세대를 보면 지금의 시대가 보인다');
    expect(
      hashiraMismatchReason('에필로그 새천년 즈믄둥이가 성인이 된 날', '주'),
    ).toContain('장 구분이 다릅니다');
    expect(hashiraMismatchReason('5 장 사람이 생각할 때', '5장 사람이 생각할 때')).toBe(
      '띄어쓰기만 다릅니다.',
    );
  });
});
