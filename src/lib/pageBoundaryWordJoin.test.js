import { describe, expect, it } from 'vitest';
import {
  chromeLineKey,
  classifyJoinLine,
  collectChromeKeys,
  collectPageBoundaryJoinCandidates,
  confirmPageBoundaryJoins,
  extractJoinFragments,
  joinHasMorphemeBoundary,
  locateFragInPageText,
  pickJoinEndpoints,
  yExtent,
} from './pageBoundaryWordJoin.js';

function line(text, y, fontH) {
  return { text, y, fontH };
}

describe('extractJoinFragments', () => {
  it('takes last and first hangul runs', () => {
    expect(extractJoinFragments('그래서 내자', '리는 것이')).toEqual({
      leftFrag: '내자',
      rightFrag: '리는',
      joinedText: '내자리는',
    });
  });

  it('does not join when the left line already ended the word', () => {
    expect(extractJoinFragments('내자 ', '리는')).toBeNull();
  });
});

describe('pickJoinEndpoints', () => {
  const chromeKeys = new Set(['머리말']);

  it('pairs last body with first body', () => {
    const left = [line('머리말', 900, 10), line('그래서 내자', 400, 12), line('3', 20, 9)];
    const right = [line('4', 900, 9), line('리는 것이', 400, 12)];
    const ends = pickJoinEndpoints(left, right, {
      chromeKeys: collectChromeKeys([
        { pageNum: 2, lines: left },
        { pageNum: 3, lines: right },
      ]),
    });
    expect(ends?.leftLine.text).toBe('그래서 내자');
    expect(ends?.rightLine.text).toBe('리는 것이');
  });

  it('does not pair across a title on the next page', () => {
    const left = [line('본문 끝 내자', 400, 12)];
    const right = [line('제2장', 500, 20), line('리는 시작', 400, 12)];
    const ends = pickJoinEndpoints(left, right, { chromeKeys: new Set() });
    expect(ends).toBeNull();
  });

  it('does not pair when layout fields are missing', () => {
    const left = [{ text: '내자' }];
    const right = [{ text: '리는' }];
    expect(pickJoinEndpoints(left, right, { chromeKeys })).toBeNull();
  });

  it('does not walk up past a footnote at the page edge', () => {
    const left = [
      line('위 본문', 500, 12),
      line('그래서 내자', 400, 12),
      line('1 각주 본문', 30, 8),
    ];
    const right = [line('리는 것이', 400, 12), line('아래 본문', 300, 12)];
    expect(pickJoinEndpoints(left, right, { chromeKeys: new Set() })).toBeNull();
  });

  it('does not walk up when chrome is last and the line above is footnote', () => {
    const footer = line('1부 난외 제목', 20, 8);
    const left = [
      line('머리 여백', 900, 12),
      line('발표 시에는 필', 400, 12),
      line('름을 프로젝터 위에 올려놓았다', 80, 8),
      footer,
    ];
    const other = [
      line('머리 여백', 900, 12),
      line('다른 본문', 400, 12),
      footer,
    ];
    const right = [
      line('프로젝터로 투사시켜야', 500, 12),
      line('아래 본문', 400, 12),
    ];
    const chromeKeys = collectChromeKeys([
      { pageNum: 2, lines: left },
      { pageNum: 4, lines: other },
    ]);
    expect(pickJoinEndpoints(left, right, { chromeKeys })).toBeNull();
  });
});

describe('classifyJoinLine', () => {
  it('marks a taller line as title', () => {
    const lines = [line('본문', 400, 12), line('큰제목', 800, 20)];
    const ctx = {
      ...yExtent(lines),
      medianFont: 12,
      chromeKeys: new Set(),
    };
    expect(classifyJoinLine(lines[1], ctx)).toBe('title');
    expect(classifyJoinLine(lines[0], ctx)).toBe('body');
  });

  it('treats a repeating running title as chrome before footnote size', () => {
    const pages = [2, 4, 6].map((pageNum) => ({
      pageNum,
      lines: [
        line('머리 여백', 900, 12),
        line('본문 줄', 400, 12),
        line('1부 아무것도 가진 게 없다고 느껴질 때', 20, 8),
      ],
    }));
    const chromeKeys = collectChromeKeys(pages);
    expect(chromeKeys.has('1부 아무것도 가진 게 없다고 느껴질 때')).toBe(true);
    const lines = pages[0].lines;
    const ctx = {
      ...yExtent(lines),
      medianFont: 12,
      chromeKeys,
    };
    expect(classifyJoinLine(lines[2], ctx)).toBe('chrome');
    expect(classifyJoinLine(lines[1], ctx)).toBe('body');
  });

  it('keeps a unique small bottom line as footnote', () => {
    const lines = [line('본문 줄', 400, 12), line('1 홍길동, 같은 책', 20, 8)];
    const ctx = {
      ...yExtent(lines),
      medianFont: 12,
      chromeKeys: new Set(),
    };
    expect(classifyJoinLine(lines[1], ctx)).toBe('footnote');
  });
});

describe('chromeLineKey', () => {
  it('strips a trailing folio so running titles match', () => {
    expect(chromeLineKey('서문7')).toBe('서문');
    expect(chromeLineKey('서문9')).toBe('서문');
  });
});

describe('joinHasMorphemeBoundary', () => {
  it('joins when a token spans the split', () => {
    expect(
      joinHasMorphemeBoundary('내자리는', 2, {
        surface1to1: true,
        tokens: [{ position: 0, length: 4 }],
      }),
    ).toBe(false);
  });

  it('does not join when a token ends at the split', () => {
    expect(
      joinHasMorphemeBoundary('불치병지않는다면', 3, {
        surface1to1: true,
        tokens: [
          { position: 0, length: 3 },
          { position: 3, length: 1 },
        ],
      }),
    ).toBe(true);
  });

  it('fail-closed without tokens', () => {
    expect(joinHasMorphemeBoundary('내자리는', 2, null)).toBe(true);
  });
});

describe('confirmPageBoundaryJoins', () => {
  const cand = {
    pairId: 'pbj:1:2:0:0',
    leftPageNum: 1,
    rightPageNum: 2,
    leftFrag: '내자',
    rightFrag: '리는',
    joinedText: '내자리는',
    leftRange: { start: 0, end: 2 },
    rightRange: { start: 0, end: 2 },
    status: 'candidate',
  };

  it('drops when morph tokens are missing (kiwi·바른 둘 다 없음)', () => {
    const out = confirmPageBoundaryJoins([cand], {
      ready: () => false,
      analyze: () => null,
    });
    expect(out).toEqual([]);
  });

  it('confirms from bareun/remote tokens even when ready() is false', () => {
    const out = confirmPageBoundaryJoins([cand], {
      ready: () => false,
      analyze: () => ({
        surface1to1: true,
        tokens: [{ position: 0, length: 4 }],
      }),
    });
    expect(out).toEqual([{ ...cand, status: 'confirmed' }]);
  });

  it('confirms when a token spans the join', () => {
    const out = confirmPageBoundaryJoins([cand], {
      analyze: () => ({
        surface1to1: true,
        tokens: [{ position: 0, length: 4 }],
      }),
    });
    expect(out).toEqual([{ ...cand, status: 'confirmed' }]);
  });

  it('drops when the split is a morpheme boundary', () => {
    const out = confirmPageBoundaryJoins([cand], {
      analyze: () => ({
        surface1to1: true,
        tokens: [
          { position: 0, length: 2 },
          { position: 2, length: 2 },
        ],
      }),
    });
    expect(out).toEqual([]);
  });
});

describe('locateFragInPageText', () => {
  it('finds the fragment inside the last line', () => {
    const text = '머리\n그래서 내자\n';
    expect(locateFragInPageText(text, '그래서 내자', '내자', 'end')).toEqual({
      start: 7,
      end: 9,
    });
  });
});

describe('collectPageBoundaryJoinCandidates', () => {
  it('records two page.text ranges without rewriting page.text', () => {
    const pages = [
      {
        pageNum: 1,
        text: '그래서 내자\n',
        joinLines: [line('그래서 내자', 400, 12)],
      },
      {
        pageNum: 2,
        text: '리는 것이\n',
        joinLines: [line('리는 것이', 400, 12)],
      },
    ];
    const [c] = collectPageBoundaryJoinCandidates(pages);
    expect(c.joinedText).toBe('내자리는');
    expect(pages[0].text).toBe('그래서 내자\n');
    expect(c.leftRange).toEqual({ start: 4, end: 6 });
    expect(c.rightRange).toEqual({ start: 0, end: 2 });
    expect(c.status).toBe('candidate');
  });
});
