import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { migrateBuiltInEnabled } from './builtInRules.js';
import {
  DICT_AUTO_SEARCH_NOUN_ID,
  DICT_AUTO_SEARCH_PRONOUN_ID,
  DICT_AUTO_SEARCH_SPLIT_ID,
  isAnyDictAutoSearchEnabled,
} from './dictAutoSearch.js';
import {
  applyDictAutoSearchEnabled,
  buildDictAutoSearchGroups,
  collectDictAutoSearchNounWindows,
  findDictAutoSearchHits,
  insertDictAutoSearchRules,
} from './dictAutoSearch.js';
import {
  countActiveRules,
  countBuiltInActiveRules,
  countSpellingRuleActiveRules,
} from './activeRuleCount.js';
import { analyzeLine } from './kiwiMorph/analyze.js';
import { clearKiwiInstance } from './kiwiMorph/runtime.js';
import { loadKiwiNode, resolveKiwiNodePaths } from './kiwiMorph/loadNode.js';
import { clearStdictPosIndexCache, setStdictPosIndexForTests } from './stdictPosIndex.js';

const kiwiReady = Boolean(resolveKiwiNodePaths()?.ready);

function nngRuns(window) {
  const runs = window.match(/[\uAC00-\uD7A3]+/g) ?? [];
  return { tokens: runs.map((str) => ({ str, tag: 'NNG' })) };
}

function analyzeByNeedle(table) {
  const calls = [];
  const analyze = (window) => {
    calls.push(window);
    for (const [needle, tokens] of table) {
      if (window.includes(needle)) return { tokens };
    }
    return nngRuns(window);
  };
  return { analyze, calls };
}

const posIndexData = JSON.parse(
  readFileSync(new URL('../../public/data/stdict-pos-index.json', import.meta.url), 'utf8'),
);

describe('dictAutoSearch', () => {
  beforeAll(() => {
    setStdictPosIndexForTests(posIndexData);
  });

  it('명사·대명사는 기본 켜짐, 뜻 갈림 칸은 맞춤법 규칙 맵에 없다', () => {
    const map = applyDictAutoSearchEnabled({}, null);
    expect(map[DICT_AUTO_SEARCH_NOUN_ID]).toBe(true);
    expect(map[DICT_AUTO_SEARCH_PRONOUN_ID]).toBe(true);
    expect(DICT_AUTO_SEARCH_SPLIT_ID in map).toBe(false);
  });

  it('저장값이 꺼져 있으면 끈다', () => {
    const map = applyDictAutoSearchEnabled(
      {},
      { [DICT_AUTO_SEARCH_NOUN_ID]: false, [DICT_AUTO_SEARCH_PRONOUN_ID]: false },
    );
    expect(map[DICT_AUTO_SEARCH_NOUN_ID]).toBe(false);
    expect(map[DICT_AUTO_SEARCH_PRONOUN_ID]).toBe(false);
    expect(DICT_AUTO_SEARCH_SPLIT_ID in map).toBe(false);
  });

  it('migrateBuiltInEnabled에서 명사·대명사는 기본 켜짐', () => {
    const map = migrateBuiltInEnabled({}, []);
    expect(map[DICT_AUTO_SEARCH_NOUN_ID]).toBe(true);
    expect(map[DICT_AUTO_SEARCH_PRONOUN_ID]).toBe(true);
    expect(DICT_AUTO_SEARCH_SPLIT_ID in map).toBe(false);
  });

  it('migrateBuiltInEnabled에서 끈 저장값을 유지한다', () => {
    const map = migrateBuiltInEnabled({
      [DICT_AUTO_SEARCH_NOUN_ID]: false,
      [DICT_AUTO_SEARCH_PRONOUN_ID]: false,
    });
    expect(map[DICT_AUTO_SEARCH_NOUN_ID]).toBe(false);
    expect(map[DICT_AUTO_SEARCH_PRONOUN_ID]).toBe(false);
  });

  it('사전 자동 검색만 켜도 맞춤법 활성 수·검사 가능 여부에 잡힌다', () => {
    const only = { [DICT_AUTO_SEARCH_NOUN_ID]: true };
    expect(isAnyDictAutoSearchEnabled(only)).toBe(true);
    expect(isAnyDictAutoSearchEnabled({ [DICT_AUTO_SEARCH_NOUN_ID]: false })).toBe(
      false,
    );
    expect(countSpellingRuleActiveRules({ builtInEnabled: only })).toBe(1);
    expect(countBuiltInActiveRules({ builtInEnabled: only })).toBe(1);
    expect(
      countActiveRules({ builtInEnabled: only, cautionEnabled: {} }),
    ).toBeGreaterThanOrEqual(1);
  });

  it('A1·A2 뒤에 자동 검색 규칙을 끼운다', () => {
    const rules = insertDictAutoSearchRules([
      { ruleId: 'a1', dividerGroup: 'A1' },
      { ruleId: 'a2', dividerGroup: 'A2' },
    ]);
    expect(rules.map((rule) => rule.ruleId)).toEqual([
      'a1',
      DICT_AUTO_SEARCH_NOUN_ID,
      'a2',
      DICT_AUTO_SEARCH_PRONOUN_ID,
    ]);
  });

  it('인계 남는 오탐 한 글자+한 글자는 싼 조건에서 이미 없다', () => {
    const pairs = [
      '차 례',
      '여 운',
      '긴 목',
      '집 안',
      '내 보',
      '반 속',
      '마 다',
      '후 한',
      '중 한',
      '방 한',
      '다 이',
      '은 약',
      '봄 날',
    ];
    for (const pair of pairs) {
      expect(
        findDictAutoSearchHits(pair, 'noun').filter((hit) => hit.dest !== 'split'),
        pair,
      ).toEqual([]);
    }
  });

  it('명사 자동 검색은 한 글자+한 글자를 빼고, 세 조각은 남긴다', () => {
    const hits = findDictAutoSearchHits(
      '봄 날, 집 안, 후 한, 마음 속, 전통 문화, 발 행 일',
      'noun',
    ).filter((hit) => hit.dest !== 'split');
    expect(hits.map((hit) => hit.suggestedText)).toEqual(['마음속', '전통문화', '발행일']);
    expect(hits.every((hit) => hit.dest === 'spelling')).toBe(true);
  });

  it('어절 한가운데와 문장부호에 붙은 자리는 건너뛰고, 여는 괄호 뒤는 남긴다', () => {
    const spelling = (text) =>
      findDictAutoSearchHits(text, 'noun')
        .filter((hit) => hit.dest !== 'split')
        .map((hit) => hit.suggestedText);
    expect(spelling('하면 안 되다')).toEqual([]);
    expect(spelling('다.전통 문화')).toEqual([]);
    expect(spelling('다. 전통 문화')).toEqual(['전통문화']);
    expect(spelling('(전통 문화)')).toEqual(['전통문화']);
    expect(spelling('「전통 문화」')).toEqual(['전통문화']);
    expect(spelling('“전통 문화”')).toEqual(['전통문화']);
  });

  it('앞 조각이 색인에 없으면 맞춤법으로는 건너뛴다', () => {
    expect(
      findDictAutoSearchHits('큰 집, 밝은 달, 살아 생전', 'noun').filter(
        (hit) => hit.dest !== 'split',
      ),
    ).toEqual([]);
  });

  it('1·2번에 걸린 앞 조각이 MM이면 명사+명사가 아니라 내지 않는다', () => {
    const analyze = (window) => {
      const i = window.indexOf('각');
      return {
        tokens: [
          { str: '각', tag: 'MM', position: i, length: 1 },
          { str: '국', tag: 'NNG', position: i + 2, length: 1 },
        ],
      };
    };
    const groups = buildDictAutoSearchGroups(
      [{ pageNum: 62, text: '각 국 정상' }],
      [],
      { meaningSplit: true },
      { analyze },
    );
    expect(groups).toEqual([]);
  });

  it('용언 관형형은 명사+명사가 아니라 내지 않는다', () => {
    const analyze = (window) => {
      const i = window.indexOf('된');
      return {
        tokens: [
          { str: '되', tag: 'VV', position: i, length: 1 },
          { str: 'ᆫ', tag: 'ETM', position: i, length: 1 },
          { str: '서리', tag: 'NNG', position: i + 2, length: 2 },
        ],
      };
    };
    const groups = buildDictAutoSearchGroups(
      [{ pageNum: 3, text: '된 서리' }],
      [],
      { meaningSplit: true },
      { analyze },
    );
    expect(groups).toEqual([]);
  });

  it('앞 조각이 명사면 뜻 갈림으로 보내지 않는다', () => {
    const groups = buildDictAutoSearchGroups(
      [{ pageNum: 1, text: '봄 날' }],
      [],
      { meaningSplit: true },
      { analyze: nngRuns },
    );
    expect(groups).toEqual([]);
  });

  it('분석이 없으면 뜻 갈림 제안을 내지 않는다', () => {
    expect(
      buildDictAutoSearchGroups([{ pageNum: 62, text: '각 국 정상' }], [], {
        meaningSplit: true,
      }),
    ).toEqual([]);
  });

  it('수 관형사 앞 조각과 관형형 뒤 때 명사는 뜻 갈림에서 뺀다', () => {
    const analyze = (window) => {
      if (window.includes('두 개')) {
        const i = window.indexOf('두');
        return {
          tokens: [
            { str: '두', tag: 'MM', position: i, length: 1 },
            { str: '개', tag: 'NNB', position: i + 2, length: 1 },
          ],
        };
      }
      if (window.includes('난 후')) {
        const i = window.indexOf('난');
        return {
          tokens: [
            { str: '나', tag: 'VV', position: i, length: 1 },
            { str: 'ᆫ', tag: 'ETM', position: i, length: 1 },
            { str: '후', tag: 'NNG', position: i + 2, length: 1 },
          ],
        };
      }
      return nngRuns(window);
    };
    expect(
      buildDictAutoSearchGroups(
        [
          { pageNum: 1, text: '구멍이 두 개 있습니다' },
          { pageNum: 2, text: '물리고 난 후' },
        ],
        [],
        { meaningSplit: true },
        { analyze },
      ),
    ).toEqual([]);
  });

  it('이·그·첫 관형사는 명사+명사가 아니라 내지 않는다', () => {
    const analyze = (window) => {
      if (window.includes('이 집')) {
        const i = window.indexOf('이');
        return {
          tokens: [
            { str: '이', tag: 'MM', position: i, length: 1 },
            { str: '집', tag: 'NNG', position: i + 2, length: 1 },
          ],
        };
      }
      if (window.includes('그 중')) {
        const i = window.indexOf('그');
        return {
          tokens: [
            { str: '그', tag: 'MM', position: i, length: 1 },
            { str: '중', tag: 'NNG', position: i + 2, length: 1 },
          ],
        };
      }
      if (window.includes('첫 돌')) {
        const i = window.indexOf('첫');
        return {
          tokens: [
            { str: '첫', tag: 'MM', position: i, length: 1 },
            { str: '돌', tag: 'NNG', position: i + 2, length: 1 },
          ],
        };
      }
      return nngRuns(window);
    };
    const groups = buildDictAutoSearchGroups(
      [
        { pageNum: 90, text: '이 집' },
        { pageNum: 65, text: '그 중' },
        { pageNum: 1, text: '첫 돌' },
      ],
      [],
      { meaningSplit: true },
      { analyze },
    );
    expect(groups).toEqual([]);
  });

  it('관형사로 읽히면 붙여 쓰기와 뜻 갈림 모두 내지 않는다(그다음·그동안·저번·요번만 붙여 쓰기)', () => {
    const analyze = (window) => {
      const pair = window.match(/([\uAC00-\uD7A3]+) ([\uAC00-\uD7A3]+)/);
      if (!pair) return nngRuns(window);
      const front = pair[1];
      const last = pair[2];
      const i = window.indexOf(front);
      const j = window.indexOf(last, i + front.length);
      return {
        tokens: [
          { str: front, tag: 'MM', position: i, length: front.length },
          { str: last, tag: 'NNG', position: j, length: last.length },
        ],
      };
    };
    const groups = buildDictAutoSearchGroups(
      [
        { pageNum: 1, text: '그 다음' },
        { pageNum: 2, text: '그 동안' },
        { pageNum: 3, text: '저 번' },
        { pageNum: 4, text: '요 번' },
        { pageNum: 5, text: '그 날' },
        { pageNum: 6, text: '그 중' },
        { pageNum: 7, text: '첫 돌' },
        { pageNum: 8, text: '그 사이' },
        { pageNum: 9, text: '그 전' },
        { pageNum: 10, text: '이 다음' },
      ],
      [],
      { noun: true, meaningSplit: true },
      { analyze },
    );
    // Kiwi는 앞 「그·저·요」를 늘 관형사로 본다. 이 넷은 띄어 써도 다른 뜻이 없어 붙여 쓰기로 낸다.
    expect(groups.map((group) => [group.category, group.label])).toEqual([
      ['spelling', '그 다음 → 그다음'],
      ['spelling', '그 동안 → 그동안'],
      ['spelling', '저 번 → 저번'],
      ['spelling', '요 번 → 요번'],
    ]);
  });

  it('그다음: 뒤 조각에 조사가 붙거나 줄 끝 공백 뒤 줄이 바뀌어도 잡는다 (베이비 위스퍼 1872·5964줄)', () => {
    const analyze = (window) => {
      const tokens = [];
      for (const m of window.matchAll(/[\uAC00-\uD7A3]+/g)) {
        if (m[0] === '그') {
          tokens.push({ str: '그', tag: 'MM', position: m.index, length: 1 });
        } else if (m[0].startsWith('다음')) {
          tokens.push({ str: '다음', tag: 'NNG', position: m.index, length: 2 });
          if (m[0].length > 2) {
            tokens.push({ str: m[0].slice(2), tag: 'JKB', position: m.index + 2, length: m[0].length - 2 });
          }
        } else {
          tokens.push({ str: m[0], tag: 'NNG', position: m.index, length: m[0].length });
        }
      }
      return { tokens };
    };
    const groups = buildDictAutoSearchGroups(
      [
        { pageNum: 1, text: '수유를 한다. 그 \n다음에 활동 시간을 갖는다.' },
        { pageNum: 2, text: '로 시작하자. 그 다음에는 작은 식탁이나' },
      ],
      [],
      { noun: true },
      { analyze },
    );
    expect(groups.map((group) => [group.label, group.instances.map((i) => i.pageNum)])).toEqual([
      ['그 다음 → 그다음', [1, 2]],
    ]);
  });

  it('그다음: 줄 끝 공백 없이 갈린 말, 조사 아닌 뒷말은 잡지 않는다', () => {
    const hits = findDictAutoSearchHits('사라지는데, 그\n동안 임기 저 번호 그 다음날', 'noun');
    expect(hits.filter((hit) => hit.forcedJoin)).toEqual([]);
  });

  it('뜻 갈림을 켜도 기존 맞춤법 지적은 그대로다', () => {
    const pages = [{ pageNum: 1, text: '전통 문화' }];
    const spellingOnly = buildDictAutoSearchGroups(pages, [], { noun: true }, { analyze: nngRuns });
    const both = buildDictAutoSearchGroups(
      pages,
      [],
      { noun: true, meaningSplit: true },
      { analyze: nngRuns },
    );
    expect(both.filter((group) => group.category === 'spelling').map((group) => group.label)).toEqual(
      spellingOnly.map((group) => group.label),
    );
  });

  it('앞 조각이 관형사·수사이고 붙인 꼴이 명사면 뜻 갈림 후보로 보낸다', () => {
    const hits = findDictAutoSearchHits('한 걸음, 이 불감, 존 재 감', 'noun');
    expect(hits.map((hit) => ({ suggested: hit.suggestedText, dest: hit.dest }))).toEqual([
      { suggested: '한걸음', dest: 'split' },
      { suggested: '이불감', dest: 'split' },
      { suggested: '존재감', dest: 'split' },
    ]);
  });

  it('대명사 그 쪽은 맞춤법으로 붙인다', () => {
    const hits = findDictAutoSearchHits('그 쪽', 'pronoun');
    expect(hits.map((hit) => ({ suggested: hit.suggestedText, dest: hit.dest }))).toEqual([
      { suggested: '그쪽', dest: 'spelling' },
    ]);
  });

  it('조사·수사 동음 조각이 있으면 붙여 쓰기에서 뺀다', () => {
    expect(findDictAutoSearchHits('이 네', 'pronoun')).toEqual([]);
    expect(findDictAutoSearchHits('그 쪽', 'pronoun').map((hit) => hit.suggestedText)).toEqual([
      '그쪽',
    ]);
  });

  it('같은 쌍은 한 카드에 쪽만 모으고, 대명사 쌍은 따로 둔다', () => {
    const pages = [
      { pageNum: 42, text: '전통 문화, 마음 속' },
      { pageNum: 43, text: '전통 문화, 그 쪽' },
    ];
    const { analyze } = analyzeByNeedle([]);
    const groups = buildDictAutoSearchGroups(
      pages,
      [],
      { noun: true, pronoun: true },
      { analyze },
    );
    const byLabel = Object.fromEntries(groups.map((group) => [group.label, group]));
    expect(byLabel['전통 문화 → 전통문화'].instances.map((inst) => inst.pageNum)).toEqual([
      42, 43,
    ]);
    expect(byLabel['마음 속 → 마음속'].instances.map((inst) => inst.pageNum)).toEqual([42]);
    expect(byLabel['그 쪽 → 그쪽'].spellingRuleId).toBe(DICT_AUTO_SEARCH_PRONOUN_ID);
    expect(byLabel['그 쪽 → 그쪽'].tip).toContain('제2항');
    expect(byLabel['그 쪽 → 그쪽'].instances.map((inst) => inst.pageNum)).toEqual([43]);
  });

  it('대명사는 형태소 분석을 쓰지 않는다', () => {
    const calls = [];
    const groups = buildDictAutoSearchGroups(
      [{ pageNum: 1, text: '그 쪽' }],
      [],
      { noun: false, pronoun: true },
      {
        analyze: (window) => {
          calls.push(window);
          return nngRuns(window);
        },
      },
    );
    expect(groups.map((group) => group.label)).toEqual(['그 쪽 → 그쪽']);
    expect(calls).toEqual([]);
  });

  it('관형사·수사로 읽히면 뜻 갈림 카드를 내지 않는다', () => {
    const analyze = (window) => {
      const front = (str) => {
        const i = window.indexOf(str);
        return { str, tag: 'MM', position: i, length: 1 };
      };
      if (window.includes('한 걸음')) {
        const i = window.indexOf('걸음');
        return { tokens: [front('한'), { str: '걸음', tag: 'NNG', position: i, length: 2 }] };
      }
      if (window.includes('이 불감')) {
        const i = window.indexOf('불감');
        return { tokens: [front('이'), { str: '불감', tag: 'NNG', position: i, length: 2 }] };
      }
      return nngRuns(window);
    };
    const pages = [
      { pageNum: 52, text: '한 걸음 가까이' },
      { pageNum: 68, text: '이 불감 벽면에' },
    ];
    const groups = buildDictAutoSearchGroups(pages, [], { meaningSplit: true }, { analyze });
    expect(groups).toEqual([]);
  });

  it('조사가 붙은 잘린 꼴과 수사 앞 조각은 관형사·수사 후보에서도 뺀다', () => {
    const analyze = (window) => {
      if (window.includes('이 장의')) {
        const i = window.indexOf('이');
        const j = window.indexOf('장의');
        return {
          tokens: [
            { str: '이', tag: 'MM', position: i, length: 1 },
            { str: '장', tag: 'NNG', position: j, length: 1 },
            { str: '의', tag: 'JKG', position: j + 1, length: 1 },
          ],
        };
      }
      if (window.includes('십 대가')) {
        const i = window.indexOf('십');
        const j = window.indexOf('대가');
        return {
          tokens: [
            { str: '십', tag: 'NR', position: i, length: 1 },
            { str: '대가', tag: 'NNG', position: j, length: 2 },
          ],
        };
      }
      return nngRuns(window);
    };
    const groups = buildDictAutoSearchGroups(
      [
        { pageNum: 1, text: '이 장의 내용' },
        { pageNum: 2, text: '십 대가 되면' },
      ],
      [],
      { meaningSplit: true },
      { analyze },
    );
    expect(groups).toEqual([]);
  });

  it('시트에 이미 잡힌 구간은 자동 검색에서 뺀다', () => {
    const pages = [{ pageNum: 1, text: '전통 문화 마음 속' }];
    const sheet = [
      {
        category: 'spelling',
        instances: [{ pageNum: 1, index: 0, matchedText: '전통 문화' }],
      },
    ];
    const groups = buildDictAutoSearchGroups(pages, sheet, { noun: true }, { analyze: nngRuns });
    expect(groups.map((group) => group.label)).toEqual(['마음 속 → 마음속']);
  });

  it('마지막 조각이 관형사·용언이거나 뒤 명사와 이어지면 붙여 쓰기를 내지 않는다', () => {
    const { analyze } = analyzeByNeedle([
      [
        '보통 세',
        [
          { str: '보통', tag: 'NNG' },
          { str: '세', tag: 'MM' },
          { str: '살', tag: 'NNB' },
        ],
      ],
      [
        '가지 문',
        [
          { str: '가지', tag: 'NNG' },
          { str: '문제', tag: 'NNG' },
        ],
      ],
      [
        '가지 방',
        [
          { str: '가지', tag: 'NNG' },
          { str: '방향', tag: 'NNG' },
        ],
      ],
      [
        '이상 계',
        [
          { str: '이상', tag: 'NNG' },
          { str: '계열', tag: 'NNG' },
        ],
      ],
      [
        '이상 자',
        [
          { str: '이상', tag: 'NNG' },
          { str: '자세', tag: 'NNG' },
        ],
      ],
      [
        '금방 울',
        [
          { str: '금방', tag: 'MAG' },
          { str: '울', tag: 'VV' },
          { str: '었', tag: 'EP' },
          { str: '다', tag: 'EF' },
        ],
      ],
      [
        '이상 한',
        [
          { str: '이상', tag: 'NNG' },
          { str: '한', tag: 'MM' },
        ],
      ],
    ]);
    const pages = [
      { pageNum: 1, text: '보통 세 살' },
      { pageNum: 2, text: '가지 문 제' },
      { pageNum: 3, text: '가지 방 향' },
      { pageNum: 4, text: '이상 계 열' },
      { pageNum: 5, text: '이상 자 세' },
      { pageNum: 6, text: '금방 울 었다' },
      { pageNum: 7, text: '이상 한 일' },
    ];
    expect(findDictAutoSearchHits('보통 세 살', 'noun').map((hit) => hit.suggestedText)).toContain(
      '보통세',
    );
    expect(findDictAutoSearchHits('가지 문 제', 'noun').map((hit) => hit.suggestedText)).toContain(
      '가지문',
    );
    expect(buildDictAutoSearchGroups(pages, [], { noun: true }, { analyze })).toEqual([]);
  });

  it('기본형이 달라도 하루 이틀은 남긴다', () => {
    const text = '많은 엄마들이 하루 이틀 하다가';
    const groups = buildDictAutoSearchGroups(
      [{ pageNum: 86, text }],
      [],
      { noun: true },
      {
        analyze: (window) => ({
          tokens: [
            { str: '많', tag: 'VA', position: window.indexOf('많'), length: 1 },
            { str: '은', tag: 'ETM', position: window.indexOf('많') + 1, length: 1 },
            { str: '엄마', tag: 'NNG', position: window.indexOf('엄마'), length: 2 },
            { str: '들', tag: 'XSN', position: window.indexOf('들'), length: 1 },
            { str: '이', tag: 'JKS', position: window.indexOf('들이') + 1, length: 1 },
            { str: '하루', tag: 'NNG', position: window.indexOf('하루'), length: 2 },
            { str: '이틀', tag: 'NNG', position: window.indexOf('이틀'), length: 2 },
            { str: '하', tag: 'VV', position: window.indexOf('하다가'), length: 1 },
            { str: '다가', tag: 'EC', position: window.indexOf('하다가') + 1, length: 2 },
          ],
        }),
      },
    );
    expect(groups.map((group) => group.label)).toEqual(['하루 이틀 → 하루이틀']);
  });

  it('줄 끝에서 잘려 한 말이 되면 빼고, 다음 줄이 용언이면 아기 방을 남기고, 다음 줄이 숫자면 이상 자를 뺀다', () => {
    const analyze = (window) => {
      if (window.includes('계속하면')) {
        const i = window.indexOf('계속');
        return {
          tokens: [
            { str: '이상', tag: 'NNG', position: window.indexOf('이상'), length: 2 },
            { str: '계속', tag: 'NNG', position: i, length: 2 },
            { str: '하', tag: 'XSV', position: i + 2, length: 1 },
            { str: '면', tag: 'EC', position: i + 3, length: 1 },
          ],
        };
      }
      if (window.includes('문제는')) {
        const i = window.indexOf('문제');
        return { tokens: [{ str: '문제', tag: 'NNG', position: i, length: 2 }] };
      }
      if (window.includes('아기 방')) {
        const i = window.indexOf('방');
        return {
          tokens: [
            { str: '아기', tag: 'NNG', position: window.indexOf('아기'), length: 2 },
            { str: '방', tag: 'NNG', position: i, length: 1 },
            { str: '하', tag: 'VV', position: i + 1, length: 1 },
            { str: '는', tag: 'ETM', position: i + 2, length: 1 },
          ],
        };
      }
      return nngRuns(window);
    };
    const groups = buildDictAutoSearchGroups(
      [
        { pageNum: 60, text: '한두 주 이상 계\n속하면 아이는' },
        { pageNum: 71, text: '이 두 가지 문\n제는 물론' },
        { pageNum: 158, text: '할 때 아기 방\n하는 것이' },
        { pageNum: 121, text: '분 이상 자\n30' },
      ],
      [],
      { noun: true },
      { analyze },
    );
    const labels = groups.map((group) => group.label);
    expect(labels.some((label) => label.includes('이상 계'))).toBe(false);
    expect(labels.some((label) => label.includes('가지 문'))).toBe(false);
    expect(labels.some((label) => label.includes('아기 방'))).toBe(true);
    expect(labels.some((label) => label.includes('이상 자'))).toBe(false);
  });

  it('줄 끝 후보는 다음 줄 조각을 붙인 창을 모은다', () => {
    const windows = collectDictAutoSearchNounWindows(
      [{ pageNum: 60, text: '한두 주 이상 계\n속하면' }],
      [],
    );
    expect(windows.some((window) => window.includes('계속하면'))).toBe(true);
  });

  it('놀이 기구·아기 방·하루 이틀은 남긴다', () => {
    const pages = [
      { pageNum: 10, text: '놀이 기구' },
      { pageNum: 11, text: '아기 방' },
      { pageNum: 12, text: '아기 방' },
      { pageNum: 13, text: '하루 이틀' },
    ];
    const groups = buildDictAutoSearchGroups(pages, [], { noun: true }, { analyze: nngRuns });
    const byLabel = Object.fromEntries(groups.map((group) => [group.label, group]));
    expect(byLabel['놀이 기구 → 놀이기구']?.category).toBe('spelling');
    expect(byLabel['아기 방 → 아기방']?.instances.map((inst) => inst.pageNum)).toEqual([11, 12]);
    expect(byLabel['하루 이틀 → 하루이틀']?.category).toBe('spelling');
  });

  it('뒤 조각 「자」+자다 활용(자지·자고)이면 이상자를 내지 않는다', () => {
    const pages = [
      { pageNum: 1, text: '3~4시간 이상 자\n지 않는다면' },
      { pageNum: 2, text: '2시간 이상 자\n고 깨우면' },
      { pageNum: 3, text: '아기 방' },
    ];
    const groups = buildDictAutoSearchGroups(pages, [], { noun: true }, { analyze: nngRuns });
    const labels = groups.map((group) => group.label);
    expect(labels.some((label) => label.includes('이상 자'))).toBe(false);
    expect(labels.some((label) => label.includes('아기 방'))).toBe(true);
  });

  it('분석이 없으면 붙여 쓰기 제안도 검토 카드도 내지 않는다', () => {
    const pages = [
      { pageNum: 1, text: '전통 문화' },
      { pageNum: 2, text: '한 걸음' },
    ];
    expect(buildDictAutoSearchGroups(pages, [], { noun: true, meaningSplit: true })).toEqual([]);
  });

  it('붙여 쓰기 후보 창만 모으고 뜻 갈림은 켰을 때만, 대명사는 빼 둔다', () => {
    const pages = [
      { pageNum: 1, text: '전통 문화' },
      { pageNum: 2, text: '한 걸음' },
      { pageNum: 3, text: '그 쪽' },
    ];
    const spellingOnly = collectDictAutoSearchNounWindows(pages, []);
    expect(spellingOnly.some((window) => window.includes('전통 문화'))).toBe(true);
    expect(spellingOnly.some((window) => window.includes('한 걸음'))).toBe(false);
    expect(spellingOnly.some((window) => window.includes('그 쪽'))).toBe(false);
    const withSplit = collectDictAutoSearchNounWindows(pages, [], { split: true });
    expect(withSplit.some((window) => window.includes('한 걸음'))).toBe(true);
  });

  it('색인이 없으면 내지 않는다', () => {
    clearStdictPosIndexCache();
    expect(findDictAutoSearchHits('마음 속', 'noun')).toEqual([]);
    setStdictPosIndexForTests(posIndexData);
  }, 30_000);

  it.skipIf(!kiwiReady)('문장에서 이 뿌리·이 자산은 빠지고 전통 문화는 남는다', async () => {
    await loadKiwiNode();
    try {
      const dropped = buildDictAutoSearchGroups(
        [{ pageNum: 1, text: '이것은 이 뿌리와 이 자산의 문제다.' }],
        [],
        { noun: true, meaningSplit: true },
        { analyze: (sentence) => analyzeLine(sentence) },
      );
      expect(dropped).toEqual([]);
      const kept = buildDictAutoSearchGroups(
        [{ pageNum: 2, text: '전통 문화.' }],
        [],
        { noun: true },
        { analyze: (sentence) => analyzeLine(sentence) },
      );
      expect(kept.map((group) => group.label)).toEqual(['전통 문화 → 전통문화']);
    } finally {
      clearKiwiInstance();
    }
  }, 30_000);

  it('시트 행 살아 생전은 남고, 긴 긴 밤·무염 식사·생 과일은 빠진다', () => {
    const rows = JSON.parse(
      readFileSync(new URL('../data/spelling-rules.json', import.meta.url), 'utf8'),
    );
    const finds = new Set(rows.map((row) => row.find));
    expect(finds.has('살아 생전')).toBe(true);
    expect(finds.has('긴 긴 밤')).toBe(false);
    expect(finds.has('무염 식사')).toBe(false);
    expect(finds.has('생 과일')).toBe(false);
  });
});
