import { describe, expect, it } from 'vitest';
import { buildPageByNum } from './matchReadingOrder.js';
import { clearStdictPosIndexCache, setStdictPosIndexForTests } from './stdictPosIndex.js';
import {
  discoverSpacingUnifyCandidates,
  mergeSubjectJosaClusterKeys,
  stripSubjectJosaIByDict,
  formatUnifyClusterRegisterInput,
  formatUnifySpacingDecisionOverlay,
  buildUnifyCandidatePreviewGroups,
  applyUnifyCandidatePreviewChoices,
  buildUnifyOccurrenceIndex,
  sliceUnifyPreviewGroupsToPage,
  firstWrongUnifyInstance,
  instancesForUnifyVariant,
  enrichClustersWithItemHits,
  enrichOccurrencesWithItemHits,
  rematerializeConflictOccurrencesFromPageText,
  filterUnifyOccurrencesByKiwiBoundary,
  isValidSpacedUnifyVariant,
  isExcludedUnifyCandidateRaw,
  mapLayoutIndexToVisualIndex,
  assignUniqueUnifyHighlightIndices,
  collectUnifyPhraseStarts,
  spacedPartIsBareJosa,
  stripTrailingUnifyAffixes,
  normalizeUnifyVariant,
  pickRecommendedUnify,
  prepareUnifyScanText,
  resolveGluedHighlightIndexNear,
  resolveHighlightIndex,
  splitUnifyScanLines,
  stripTrailingJosa,
  stripUnifyPeripheralDigits,
  unifySpacingKey,
  mergeUnifyHangulSoftWrapScanLines,
} from './unifyCandidateDiscover.js';
import { normalizeSpacingClusters } from './unifyCandidateCollapse.js';
import { highlightRangeForSpelling } from './pdfHighlightRange.js';
import {
  buildPageText,
  isLikelyHangulEojeolBoundary,
  isUnifyHangulMidWordSoftWrap,
} from './pdfPageText.js';

/** discover 후 정규화(공통 접두·짧은 단위 흡수) */
function discoverNormalized(pageTexts) {
  return normalizeSpacingClusters(discoverSpacingUnifyCandidates(pageTexts));
}

describe('stripUnifyPeripheralDigits', () => {
  it('앞 숫자 어절·붙임 숫자를 떼어 노동시장으로 만든다', () => {
    expect(stripUnifyPeripheralDigits('174 노동 시장')).toBe('노동 시장');
    expect(stripUnifyPeripheralDigits('174노동시장')).toBe('노동시장');
    expect(stripUnifyPeripheralDigits('노동시장175')).toBe('노동시장');
  });

  it('숫자와 한글 사이 목차 세로선(┃)·ZWSP 등도 떼어 낸다', () => {
    expect(stripUnifyPeripheralDigits('331┃케인즈 경제')).toBe('케인즈 경제');
    expect(stripUnifyPeripheralDigits('38┃무드등 경제')).toBe('무드등 경제');
    expect(stripUnifyPeripheralDigits('331┃케인즈')).toBe('케인즈');
    expect(stripUnifyPeripheralDigits('331┃ 케인즈 경제')).toBe('케인즈 경제');
    expect(stripUnifyPeripheralDigits('331\u200B케인즈 경제')).toBe(
      '케인즈 경제',
    );
    expect(stripUnifyPeripheralDigits('38¦무드등 경제')).toBe('무드등 경제');
  });

  it('남은 한글이 짧으면 앞 숫자를 유지한다', () => {
    expect(stripUnifyPeripheralDigits('2024년')).toBe('2024년');
  });
});

describe('splitUnifyScanLines', () => {
  it('줄마다 자르고 줄 경계는 이어 붙이지 않는다', () => {
    expect(splitUnifyScanLines('수도\n있다')).toEqual(['수도', '있다']);
    expect(splitUnifyScanLines('있\n다')).toEqual(['있', '다']);
    expect(splitUnifyScanLines('금융 \n위기')).toEqual(['금융', '위기']);
  });

  it('같은 줄 공백만 한 칸으로 합친다', () => {
    expect(splitUnifyScanLines('금융  위기')).toEqual(['금융 위기']);
  });
});

describe('mergeUnifyHangulSoftWrapScanLines', () => {
  it('단어 중간 soft-wrap(명|지 계곡)만 잇고 어절 경계는 유지한다', () => {
    const lines = [
      {
        line: '우리 나라에는 명',
        absIndex: (i) => i,
      },
      {
        line: '지 계곡 외에도 영월 ',
        absIndex: (i) => 100 + i,
      },
      {
        line: '수도',
        absIndex: (i) => 200 + i,
      },
      {
        line: '있다',
        absIndex: (i) => 300 + i,
      },
    ];
    const merged = mergeUnifyHangulSoftWrapScanLines(lines);
    expect(merged.map((l) => l.line)).toEqual([
      '우리 나라에는 명지 계곡 외에도 영월 ',
      '수도',
      '있다',
    ]);
    expect(merged[0].line.includes('명지 계곡')).toBe(true);
  });

  it('의존명사 「간」 뒤 줄바꿈은 붙이지 않는다(물가 간|악순환)', () => {
    const merged = mergeUnifyHangulSoftWrapScanLines([
      { line: '임금과 물가 간', absIndex: (i) => i },
      { line: '악순환으로 보이는', absIndex: (i) => 100 + i },
    ]);
    expect(merged.map((l) => l.line)).toEqual([
      '임금과 물가 간',
      '악순환으로 보이는',
    ]);
  });

  it('인플|레이션 환경은 음절 수와 관계없이 잇고 뒷줄 보조 스캔은 하지 않는다', () => {
    expect(isUnifyHangulMidWordSoftWrap('인플', '레이션 환경')).toBe(true);
    const merged = mergeUnifyHangulSoftWrapScanLines(
      [
        { line: '인플', absIndex: (i) => i },
        { line: '레이션 환경이', absIndex: (i) => 100 + i },
      ],
      { keepRightLine: true },
    );
    expect(merged.map((l) => l.line)).toEqual(['인플레이션 환경이']);
    expect(merged.some((l) => l.supplement)).toBe(false);
  });

  it('배우게 ⏎된다는 줄끝 공백이면 어절 경계를 유지한다', () => {
    expect(isUnifyHangulMidWordSoftWrap('배우게 ', '된다')).toBe(false);
    const merged = mergeUnifyHangulSoftWrapScanLines([
      { line: '배우게 ', absIndex: (i) => i },
      { line: '된다', absIndex: (i) => 100 + i },
    ]);
    expect(merged.map((l) => l.line)).toEqual(['배우게 ', '된다']);
  });
});

/**
 * 2026-11-25 줄 끝 건 집계: A(어두) 다수·B(독립) 1건.
 * 건을 독립 목록에 넣지 않음 — 맞는 이어붙임을 깨기 때문.
 * 한계: 독립 건도 이어붙임 → 표기 통일 키 오염(끄는 건|쇠뿔).
 */
describe('줄 끝 건 soft-wrap — 현행 KEEP·알려진 한계', () => {
  it('어두 갈라짐 KEEP: 건|물 · 건|강 · 건|축 · 건|너 이어붙임', () => {
    expect(isUnifyHangulMidWordSoftWrap('불황기에 건', '물을 지으려는')).toBe(
      true,
    );
    expect(
      isUnifyHangulMidWordSoftWrap('경제적 건', '강을 결정짓는'),
    ).toBe(true);
    expect(
      isUnifyHangulMidWordSoftWrap('지속가능한 건', '축 공법을 채택'),
    ).toBe(true);
    expect(isUnifyHangulMidWordSoftWrap('길을 건', '너가서')).toBe(true);
  });

  it('기존 독립 목록 간·및·등은 띄움 유지', () => {
    expect(isLikelyHangulEojeolBoundary('임금과 물가 간', '악순환으로')).toBe(
      true,
    );
    expect(isUnifyHangulMidWordSoftWrap('임금과 물가 간', '악순환으로')).toBe(
      false,
    );
    expect(isUnifyHangulMidWordSoftWrap('사과 및', '배도')).toBe(false);
    expect(isUnifyHangulMidWordSoftWrap('학생 등', '참석했다')).toBe(false);
  });

  it('공허 방지: 같은 자리라도 건은 이어붙임·간은 띄움으로 갈린다', () => {
    expect(isUnifyHangulMidWordSoftWrap('앞에 건', '물을')).toBe(true);
    expect(isUnifyHangulMidWordSoftWrap('앞에 간', '물을')).toBe(false);
  });

  it('기준선: 끄는 건|쇠뿔 은 현재 이어붙임(건쇠뿔)', () => {
    expect(
      isUnifyHangulMidWordSoftWrap(
        '동그란 항아리 중에서 눈길을 끄는 건',
        '쇠뿔 모양의 손잡이가 달린 항아리.',
      ),
    ).toBe(true);
    const merged = mergeUnifyHangulSoftWrapScanLines([
      {
        line: '동그란 항아리 중에서 눈길을 끄는 건',
        absIndex: (i) => i,
      },
      {
        line: '쇠뿔 모양의 손잡이가 달린 항아리.',
        absIndex: (i) => 100 + i,
      },
    ]);
    expect(merged).toHaveLength(1);
    expect(merged[0].line.includes('건쇠뿔')).toBe(true);
  });

  it.fails(
    '목표: 있는 건|전혀 는 띄움 유지 (현행은 이어붙임 — 알려진 한계)',
    () => {
      expect(
        isUnifyHangulMidWordSoftWrap(
          '취소시킬 수 있는 건',
          '전혀 아니므로',
        ),
      ).toBe(false);
    },
  );

  it('대조: 앞줄이 끈다이면 같은 조회로 쇠뿔모양 충돌 후보가 잡힌다', () => {
    const text = [
      '동그란 항아리 중에서 눈길을 끈다',
      '쇠뿔 모양의 손잡이가 달린 항아리.',
      '',
      '쇠뿔모양 손잡이 항아리',
      '',
    ].join('\n');
    const clusters = discoverSpacingUnifyCandidates([
      { pageNum: 20, text, textLayout: text },
    ]);
    const hit = clusters.find((c) => c.key === '쇠뿔모양');
    expect(hit?.variants?.sort()).toEqual(['쇠뿔 모양', '쇠뿔모양'].sort());
  });

  it(
    '끄는 건|쇠뿔 모양 + 쇠뿔모양 → spacing 충돌 후보 (이어붙인 뒷줄을 보조 줄로 한 번 더 스캔)',
    () => {
      const text = [
        '동그란 항아리 중에서 눈길을 끄는 건',
        '쇠뿔 모양의 손잡이가 달린 항아리.',
        '',
        '쇠뿔모양 손잡이 항아리',
        '',
      ].join('\n');
      const clusters = discoverSpacingUnifyCandidates([
        { pageNum: 20, text, textLayout: text },
      ]);
      const hit = clusters.find((c) => c.key === '쇠뿔모양');
      expect(hit?.variants?.sort()).toEqual(['쇠뿔 모양', '쇠뿔모양'].sort());
    },
  );
});

describe('끝 조사 이로 갈라진 키 합치기', () => {
  it('사전이 있으면 주택 거품이 + 주택거품은 → 한 키(주택거품)로 묶임', () => {
    setStdictPosIndexForTests({ index: { 고양이: [{ word: '고양이', pos: '명사' }] } });
    try {
      const text = [
        '그러나 주택 거품이 일기 전까지 있었다',
        '',
        '이 때 주택거품은 뚜렷하게 보였다',
        '',
      ].join('\n');
      const clusters = discoverSpacingUnifyCandidates([
        { pageNum: 1, text, textLayout: text },
      ]);
      const hit = clusters.find((c) => c.key === '주택거품');
      expect(hit?.variants?.sort()).toEqual(['주택 거품', '주택거품'].sort());
    } finally {
      clearStdictPosIndexCache();
    }
  });

  it('사전이 있으면 어간이 책에 없어도 이를 떼고, 표제어(손잡이)는 그대로 둠', () => {
    setStdictPosIndexForTests({
      index: {
        손잡이: [{ word: '손잡이', pos: '명사' }],
        고양이: [{ word: '고양이', pos: '명사' }],
      },
    });
    try {
      expect(stripSubjectJosaIByDict('주택 거품이')).toBe('주택 거품');
      expect(stripSubjectJosaIByDict('자본유입이')).toBe('자본유입');
      expect(stripSubjectJosaIByDict('손잡이')).toBe('손잡이');
      expect(stripSubjectJosaIByDict('고양이')).toBe('고양이');
    } finally {
      clearStdictPosIndexCache();
    }
  });

  it('사전 없으면 이를 떼지 않음', () => {
    expect(stripSubjectJosaIByDict('주택 거품이')).toBe('주택 거품이');
  });

  it('어간이 짧은 이 명사(고양이)는 합치지 않음', () => {
    const text = ['고양이가 왔다', '', '고양 이가 왔다', ''].join('\n');
    const clusters = discoverSpacingUnifyCandidates([
      { pageNum: 1, text, textLayout: text },
    ]);
    expect(clusters.some((c) => c.key === '고양')).toBe(false);
  });
});

describe('prepareUnifyScanText', () => {
  it('NFC만 하고 줄바꿈은 유지한다', () => {
    expect(prepareUnifyScanText('수도\n있다')).toBe('수도\n있다');
  });
});

describe('isValidSpacedUnifyVariant', () => {
  it('각 덩어리 한글 2음절 이상만 통과', () => {
    expect(isValidSpacedUnifyVariant('금융 위기')).toBe(true);
    expect(isValidSpacedUnifyVariant('경제 성장')).toBe(true);
    expect(isValidSpacedUnifyVariant('제1차 세계대전')).toBe(true);
  });

  it('1음절·숫자만 덩어리는 탈락', () => {
    expect(isValidSpacedUnifyVariant('있 다')).toBe(false);
    expect(isValidSpacedUnifyVariant('안 되다')).toBe(false);
    expect(isValidSpacedUnifyVariant('1차 세계')).toBe(false);
    expect(isValidSpacedUnifyVariant('2024 년도')).toBe(false);
  });

  it('제46항 허용 단음절 연이음만 가드 우회', () => {
    expect(isValidSpacedUnifyVariant('좀 더')).toBe(true);
    expect(isValidSpacedUnifyVariant('잘 할')).toBe(true);
    expect(isValidSpacedUnifyVariant('한 번')).toBe(false);
    expect(isValidSpacedUnifyVariant('잘 못')).toBe(false);
    expect(isValidSpacedUnifyVariant('또 한')).toBe(false);
    expect(isValidSpacedUnifyVariant('분 이')).toBe(false);
  });
});

describe('isExcludedUnifyCandidateRaw', () => {
  it('쉼표·조사만 띄운 형태는 true', () => {
    expect(isExcludedUnifyCandidateRaw('개인, 은행')).toBe(true);
    expect(isExcludedUnifyCandidateRaw('경기 에서')).toBe(true);
    expect(spacedPartIsBareJosa('경기 에서')).toBe(true);
  });

  it('어간에 조사가 붙은 형태는 제외하지 않는다(어간 합침)', () => {
    expect(isExcludedUnifyCandidateRaw('경제왕국의')).toBe(false);
    expect(isExcludedUnifyCandidateRaw('경기침체에서')).toBe(false);
    expect(isExcludedUnifyCandidateRaw('개인 소득')).toBe(false);
  });

  it('한글 사이 문장부호(경제다!라)는 제외', () => {
    expect(isExcludedUnifyCandidateRaw('경제다!라')).toBe(true);
    expect(isExcludedUnifyCandidateRaw('경제다라')).toBe(false);
  });

  it('가운데점 나열(경제학·철학)은 공백 있어도 제외', () => {
    expect(isExcludedUnifyCandidateRaw('경제학·철학')).toBe(true);
    expect(isExcludedUnifyCandidateRaw('경제학· 철학')).toBe(true);
    expect(isExcludedUnifyCandidateRaw('경제학상')).toBe(false);
    expect(isExcludedUnifyCandidateRaw('경제학이')).toBe(false);
  });
});

describe('stripTrailingUnifyAffixes', () => {
  it('유틸: 조사·기를 떼면 경기 침체가 된다(파이프라인에서는 미사용)', () => {
    expect(stripTrailingUnifyAffixes('경기 침체에서')).toBe('경기 침체');
    expect(stripTrailingUnifyAffixes('경기침체기')).toBe('경기침체');
    expect(stripTrailingUnifyAffixes('경기 침체나')).toBe('경기 침체');
    expect(stripTrailingUnifyAffixes('경기 침체란')).toBe('경기 침체');
    expect(stripTrailingUnifyAffixes('경기침체기인지')).toBe('경기침체');
  });

  it('끝 기호가 붙은 뉴욕타임스는 기호만 제거한다', () => {
    expect(stripTrailingUnifyAffixes('뉴욕타임스>')).toBe('뉴욕타임스');
    expect(stripTrailingUnifyAffixes('뉴욕 타임스>')).toBe('뉴욕 타임스');
    expect(unifySpacingKey('뉴욕타임스>')).toBe(unifySpacingKey('뉴욕타임스'));
  });

  it('키는 기호만 제거하고 조사·활용은 남긴다', () => {
    expect(unifySpacingKey("경제 왕국'이기")).toBe('경제왕국이기');
    expect(unifySpacingKey("경제왕국'이라")).toBe('경제왕국이라');
    expect(unifySpacingKey('경제 이론들')).toBe('경제이론들');
    expect(unifySpacingKey('경제이론이다')).toBe('경제이론이다');
    expect(unifySpacingKey('경제왕국의')).toBe('경제왕국의');
  });
});

describe('stripTrailingJosa', () => {
  it('유틸: 경제왕국의를 경제왕국으로 만든다(스캔 키에도 사용)', () => {
    expect(stripTrailingJosa('경제왕국')).toBe('경제왕국');
    expect(stripTrailingJosa('경제왕국의')).toBe('경제왕국');
    expect(stripTrailingJosa('경제왕국을')).toBe('경제왕국');
  });

  it('띄움형 마지막 어절 조사만 제거한다', () => {
    expect(stripTrailingJosa('경제 왕국의')).toBe('경제 왕국');
  });

  it('어간이 너무 짧으면 조사를 떼지 않는다', () => {
    expect(stripTrailingJosa('나이')).toBe('나이');
  });

  it('은는가을를 끝 조사로 떼고, 이는 남긴다', () => {
    expect(stripTrailingJosa('경제왕국은')).toBe('경제왕국');
    expect(stripTrailingJosa('화약무기는')).toBe('화약무기');
    expect(stripTrailingJosa('주택거품이')).toBe('주택거품이');
    expect(stripTrailingJosa('화약무기가')).toBe('화약무기');
    expect(stripTrailingJosa('경제왕국을')).toBe('경제왕국');
    expect(stripTrailingJosa('화약무기를')).toBe('화약무기');
    expect(stripTrailingJosa('화약 무기가')).toBe('화약 무기');
    expect(stripTrailingJosa('화약 무기는')).toBe('화약 무기');
    expect(stripTrailingJosa('경제왕국')).toBe('경제왕국');
    expect(stripTrailingJosa('경제분석가')).toBe('경제분석가');
    expect(stripTrailingJosa('경제 분석가')).toBe('경제 분석가');
    expect(stripTrailingUnifyAffixes('경제분석가')).toBe('경제분석가');
  });

  it('끝 가: 정치가·분석가는 두고 화약 무기가만 뗀다', () => {
    setStdictPosIndexForTests({
      index: { 정치가: [{ word: '정치가', pos: '명사' }] },
    });
    try {
      expect(stripTrailingJosa('정치가')).toBe('정치가');
      expect(stripTrailingJosa('분석가')).toBe('분석가');
      expect(stripTrailingJosa('화약 무기가')).toBe('화약 무기');
    } finally {
      clearStdictPosIndexCache();
    }
  });
});

describe('normalizeUnifyVariant / unifySpacingKey', () => {
  it('NFC·연속 공백을 한 칸으로 맞춘다', () => {
    expect(normalizeUnifyVariant('경제  성장')).toBe('경제 성장');
    expect(unifySpacingKey('경제  성장')).toBe('경제성장');
    expect(unifySpacingKey('경제성장')).toBe('경제성장');
  });

  it('NFD 한글도 NFC 키로 합친다', () => {
    const nfd = '경제성장'.normalize('NFD');
    expect(unifySpacingKey(nfd)).toBe('경제성장');
    expect(unifySpacingKey(nfd)).toBe(unifySpacingKey('경제성장'));
  });
});

describe('pickRecommendedUnify', () => {
  it('다수형을 고른다', () => {
    expect(
      pickRecommendedUnify([
        { variant: '경제 성장', count: 5 },
        { variant: '경제성장', count: 2 },
      ]),
    ).toBe('경제 성장');
  });

  it('동률이면 붙임(내부 정책)을 고른다', () => {
    expect(
      pickRecommendedUnify([
        { variant: '경제 성장', count: 3 },
        { variant: '경제성장', count: 3 },
      ]),
    ).toBe('경제성장');
  });
});

describe('resolveHighlightIndex / 같은 페이지 다중 출현', () => {
  it('preferNear에 가까운 출현을 고른다 (첫 indexOf 고정 금지)', () => {
    const text = 'AAA 고상 가옥 BBB 고상 가옥 CCC';
    const first = text.indexOf('고상 가옥');
    const second = text.indexOf('고상 가옥', first + 1);
    expect(resolveHighlightIndex(text, '고상 가옥', first)).toBe(first);
    expect(resolveHighlightIndex(text, '고상 가옥', second)).toBe(second);
  });

  it('한 페이지에 같은 띄움 표기가 두 번이면 occurrence index가 서로 다르다', () => {
    const text = [
      '열대 기후에서는 고상 가옥을 짓는다.',
      '한대 기후 지역에서도 고상 가옥을 짓는다.',
    ].join('\n');
    const byKey = buildUnifyOccurrenceIndex([{ pageNum: 22, text }]);
    const acc = byKey.get('고상가옥');
    expect(acc).toBeTruthy();
    const spaced = [...(acc.occurrences.get('고상 가옥') ?? [])];
    expect(spaced.length).toBeGreaterThanOrEqual(2);
    const indices = spaced.map((o) => o.index);
    expect(new Set(indices).size).toBe(indices.length);
    expect(indices[0]).not.toBe(indices[1]);

    const pageData = { text, itemRefs: [], items: [] };
    const r0 = highlightRangeForSpelling(pageData, {
      index: indices[0],
      matchedText: spaced[0].matchedText,
    });
    const r1 = highlightRangeForSpelling(pageData, {
      index: indices[1],
      matchedText: spaced[1].matchedText,
    });
    expect(r0?.start).toBe(indices[0]);
    expect(r1?.start).toBe(indices[1]);
    expect(r0?.start).not.toBe(r1?.start);
  });

  it('지도처럼 가로로 먼 라벨은 녹아내림강수량 이형태로 묶지 않는다', () => {
    const font = 11;
    /** @param {{ str: string, x: number, w?: number }[]} parts @param {number} y */
    function items(parts, y) {
      return parts.map((p) => ({
        str: p.str,
        transform: [font, 0, 0, font, p.x, y],
        width: p.w ?? p.str.length * font * 0.48,
      }));
    }
    const pageItems = [
      ...items([{ str: '빙하', x: 80, w: 28 }, { str: '녹아내림', x: 112, w: 48 }], 400),
      ...items([{ str: '강수량', x: 320, w: 40 }, { str: '증가', x: 364, w: 28 }], 398),
    ];
    const { text, textLayout } = buildPageText(pageItems);
    const clusters = discoverSpacingUnifyCandidates([
      { pageNum: 5, text, textLayout },
    ]);
    expect(clusters.some((c) => c.key === '녹아내림강수량')).toBe(false);
    expect(text).not.toMatch(/녹아내림강수량/);
    expect(text.includes('녹아내림 강수량')).toBe(false);
  });
});

describe('unify_should_not_cross_visual_line_boundary', () => {
  it('시각 줄로 나뉜 시간적/관점은 시간적관점 후보가 없다', () => {
    const visualText = '(1) 시간적\n관점\n';
    const clusters = discoverSpacingUnifyCandidates([
      { pageNum: 4, text: visualText, textLayout: visualText },
    ]);
    expect(clusters.some((c) => c.key === '시간적관점')).toBe(false);
    expect(
      clusters.some((c) => (c.variants ?? []).includes('시간적관점')),
    ).toBe(false);
  });

  it('buildPageText 목록 들여쓰기 줄도 시간적관점으로 묶지 않는다', () => {
    const font = 12;
    function line(parts, y) {
      return parts.map((p) => ({
        str: p.str,
        transform: [font, 0, 0, font, p.x, y],
        width: p.w ?? p.str.length * font * 0.5,
      }));
    }
    const { text, textLayout, visualText } = buildPageText([
      ...line([{ str: '(1) 시간적', x: 48, w: 72 }], 220),
      ...line([{ str: '관점', x: 78, w: 28 }], 205),
    ]);
    expect(visualText).toBe(text);
    expect(text).toMatch(/시간적\n관점/);
    const clusters = discoverSpacingUnifyCandidates([
      { pageNum: 4, text, textLayout },
    ]);
    expect(clusters.some((c) => c.key === '시간적관점')).toBe(false);
  });

  it('동해/태평양 줄 분리는 동해태평양 후보가 없다', () => {
    const visualText = '동해\n태평양\n동해 태평양\n';
    const clusters = discoverSpacingUnifyCandidates([
      { pageNum: 22, text: visualText, textLayout: visualText },
    ]);
    // 띄움만 있으면 붙임 이형태가 없어 클러스터 자체가 안 생기거나,
    // 붙임형이 줄 경계로 만들어지지 않는다.
    expect(clusters.some((c) => c.key === '동해태평양')).toBe(false);
  });
});

describe('discoverSpacingUnifyCandidates', () => {
  it('붙임·띄움 이형태를 한 클러스터로 묶는다', () => {
    const clusters = discoverSpacingUnifyCandidates([
      {
        pageNum: 1,
        text: '여기 경제성장 저기 경제 성장 또 경제성장.',
      },
    ]);
    const hit = clusters.find((c) => c.key === '경제성장');
    expect(hit).toBeTruthy();
    expect(hit.variants).toEqual(
      expect.arrayContaining(['경제성장', '경제 성장']),
    );
    expect(hit.counts['경제성장']).toBe(2);
    expect(hit.counts['경제 성장']).toBe(1);
    expect(hit.recommendedUnify).toBe('경제성장');
    expect(hit.occurrencesByVariant['경제 성장']?.length).toBe(1);
    expect(hit.occurrencesByVariant['경제 성장'][0].pageNum).toBe(1);
  });

  it('화약 무기가처럼 띄움형 끝 가는 붙임형과 한 세트로 묶는다', () => {
    const clusters = discoverSpacingUnifyCandidates([
      {
        pageNum: 1,
        text: '화약무기와 화약 무기가 함께 있다.',
      },
    ]);
    const hit = clusters.find((c) => c.key === '화약무기');
    expect(hit).toBeTruthy();
    expect(hit.variants).toEqual(
      expect.arrayContaining(['화약무기', '화약 무기']),
    );
    expect(hit.counts['화약무기']).toBe(1);
    expect(hit.counts['화약 무기']).toBe(1);
  });

  it('경제 분석가의 가는 직업명 끝이라 떼지 않고 붙임형과 묶는다', () => {
    const clusters = discoverSpacingUnifyCandidates([
      {
        pageNum: 1,
        text: '경제분석가와 경제 분석가가 있다.',
      },
    ]);
    const hit = clusters.find((c) => c.key === '경제분석가');
    expect(hit).toBeTruthy();
    expect(hit.variants).toEqual(
      expect.arrayContaining(['경제분석가', '경제 분석가']),
    );
  });

  it('관형형 붉은 표시는 잡음 DROP — 붙임·띄움 후보로 안 묶는다', () => {
    const clusters = discoverSpacingUnifyCandidates([
      {
        pageNum: 1,
        textLayout: '붉은 표시가 나타난다. 다른 문장. 붉은표시를 본다.',
      },
    ]);
    expect(clusters.find((c) => c.key === '붉은표시')).toBeUndefined();
  });

  it('줄번호·각주 숫자가 붙어도 노동시장은 한 후보로 합친다', () => {
    const clusters = discoverSpacingUnifyCandidates([
      {
        pageNum: 20,
        textLayout: '174 노동 시장 구조를 본다. 174노동시장도 있다.',
      },
      {
        pageNum: 21,
        textLayout: '175 노동 시장을 말한다. 175노동시장을 본다.',
      },
    ]);
    const hits = clusters.filter((c) => c.key === '노동시장');
    expect(hits).toHaveLength(1);
    expect(hits[0].variants).toEqual(
      expect.arrayContaining(['노동시장', '노동 시장']),
    );
    expect(hits[0].totalCount).toBeGreaterThanOrEqual(4);
    expect(clusters.some((c) => c.key.startsWith('174'))).toBe(false);
    expect(clusters.some((c) => c.key.startsWith('175'))).toBe(false);
  });

  it('목차 쪽번호+┃가 붙은 띄움도 숫자 없이 묶인다', () => {
    const clusters = discoverSpacingUnifyCandidates([
      {
        pageNum: 1,
        text: '케인즈경제가 있다. 331┃케인즈 경제도 있다. 케인즈경제 다시.',
        textLayout: '케인즈경제가 있다. 331┃케인즈 경제도 있다. 케인즈경제 다시.',
      },
    ]);
    const hit = clusters.find((c) => c.key === '케인즈경제');
    expect(hit).toBeTruthy();
    for (const v of hit.variants) {
      expect(v).not.toMatch(/\d/);
      expect(v).not.toMatch(/[│｜┃|]/);
    }
    expect(hit.variants).toEqual(
      expect.arrayContaining(['케인즈경제', '케인즈 경제']),
    );
    const groups = buildUnifyCandidatePreviewGroups([hit]);
    for (const g of groups) {
      expect(g.label).not.toMatch(/\d/);
      expect(g.find).not.toMatch(/┃/);
    }
  });

  it('어절 4개 이상 띄움은 표기 통일 후보에서 뺀다', () => {
    const clusters = discoverSpacingUnifyCandidates([
      {
        pageNum: 1,
        textLayout:
          '남북한경제협력사업 추진과 남북한 경제 협력 사업 검토',
      },
    ]);
    const hit = clusters.find((c) => c.key === '남북한경제협력사업');
    expect(hit).toBeFalsy();
  });

  it('짧은 단위가 있으면 조사 붙은 긴 키를 흡수한다', () => {
    const clusters = discoverNormalized([
      {
        pageNum: 1,
        text: '경제왕국 경제 왕국 경제왕국의 경제 왕국의',
      },
    ]);
    const hit = clusters.find((c) => c.key === '경제왕국');
    expect(hit).toBeTruthy();
    expect(clusters.find((c) => c.key === '경제왕국의')).toBeUndefined();
    expect(hit.variants).toEqual(
      expect.arrayContaining(['경제왕국', '경제 왕국']),
    );
  });

  it('주식 시장도·시장에 는 주식 시장으로 합친다', () => {
    const clusters = discoverNormalized([
      { pageNum: 90, text: '주식 시장에 주식시장에' },
      { pageNum: 114, text: '국내의 주식 시장도 비슷해서 주식시장도' },
    ]);
    expect(clusters.find((c) => c.key === '주식시')).toBeUndefined();
    const hit = clusters.find((c) => c.key === '주식시장');
    expect(hit).toBeTruthy();
    expect(hit.variants).toEqual(
      expect.arrayContaining(['주식시장', '주식 시장']),
    );
    expect(hit.totalCount).toBeGreaterThanOrEqual(4);
  });

  it('가치 평가·가치평가는 평가 앞 받침이 있어 한 세트로 남는다', () => {
    const clusters = discoverNormalized([
      { pageNum: 90, text: '가치 평가에 가치평가에' },
      { pageNum: 114, text: '주식의 가치 평가도 비슷해서 가치평가도' },
    ]);
    const hit = clusters.find((c) => c.key === '가치평가');
    expect(hit).toBeTruthy();
    expect(hit.variants).toEqual(
      expect.arrayContaining(['가치평가', '가치 평가']),
    );
  });

  it("경제 왕국'이기·이라 는 공통 접두로 경제 왕국으로 합친다", () => {
    const clusters = discoverNormalized([
      {
        pageNum: 4,
        text: "경제왕국'이라 경제 왕국'이라",
      },
      {
        pageNum: 15,
        text: "경제 왕국'이기 경제왕국'이기",
      },
    ]);
    const hit = clusters.find((c) => c.key === '경제왕국');
    expect(hit).toBeTruthy();
    expect(hit.variants).toEqual(
      expect.arrayContaining(['경제왕국', '경제 왕국']),
    );
    expect(hit.totalCount).toBeGreaterThanOrEqual(4);
  });

  it('경제 이론들·이다 는 공통 접두로 경제 이론으로 합친다', () => {
    const clusters = discoverNormalized([
      { pageNum: 22, text: '경제이론이다 경제 이론이다' },
      { pageNum: 170, text: '경제 이론들 경제이론들' },
    ]);
    const hit = clusters.find((c) => c.key === '경제이론');
    expect(hit).toBeTruthy();
    expect(hit.variants).toEqual(
      expect.arrayContaining(['경제이론', '경제 이론']),
    );
    expect(hit.totalCount).toBeGreaterThanOrEqual(4);
  });

  it('조사만 띄운 경기 에서는 후보에서 뺀다', () => {
    const clusters = discoverSpacingUnifyCandidates([
      {
        pageNum: 1,
        text: '경기에서 경기 에서 경기에서',
      },
    ]);
    expect(clusters.find((c) => c.key === '경기에서')).toBeUndefined();
  });

  it('경기 침체 계열은 짧은 단위 흡수로 경기 침체로 합친다', () => {
    const clusters = discoverNormalized([
      {
        pageNum: 1,
        text:
          '경기침체 경기 침체 경기침체기 경기 침체기 경기침체에서 경기 침체에서 경기침체나 경기 침체나',
      },
    ]);
    const hit = clusters.find((c) => c.key === '경기침체');
    expect(hit).toBeTruthy();
    expect(clusters.filter((c) => c.key.startsWith('경기침체'))).toHaveLength(1);
    expect(hit.variants).toEqual(
      expect.arrayContaining(['경기침체', '경기 침체']),
    );
  });

  it('뉴욕타임스> 는 뉴욕타임스와 한 클러스터로 합친다', () => {
    const clusters = discoverSpacingUnifyCandidates([
      {
        pageNum: 1,
        text: '뉴욕타임스 뉴욕 타임스 뉴욕타임스> 뉴욕 타임스>',
      },
    ]);
    const hit = clusters.find((c) => c.key === '뉴욕타임스');
    expect(hit).toBeTruthy();
    expect(clusters.filter((c) => /뉴욕타임스/.test(c.key))).toHaveLength(1);
    expect(hit.variants.some((v) => v.includes('>'))).toBe(false);
    expect(hit.totalCount).toBe(4);
  });

  it('쉼표가 포함된 개인, 은행·개인,은행은 후보에서 제외한다', () => {
    const clusters = discoverSpacingUnifyCandidates([
      {
        pageNum: 1,
        text: '개인, 은행과 개인,은행, 개인, 은행, 기업 등',
      },
    ]);
    expect(clusters.some((c) => c.key.includes(','))).toBe(false);
    expect(clusters.some((c) => c.variants.some((v) => v.includes(',')))).toBe(
      false,
    );
  });

  it('금융위기·금융 위기를 잡는다', () => {
    const clusters = discoverSpacingUnifyCandidates([
      {
        pageNum: 1,
        text: '금융위기와 금융 위기, 다시 금융위기.',
      },
    ]);
    const hit = clusters.find((c) => c.key === '금융위기');
    expect(hit).toBeTruthy();
    expect(hit.variants).toEqual(
      expect.arrayContaining(['금융위기', '금융 위기']),
    );
    expect(hit.recommendedUnify).toBe('금융위기');
  });

  it('줄바꿈으로 생긴 이형태는 전부 제외한다', () => {
    const clusters = discoverSpacingUnifyCandidates([
      {
        pageNum: 1,
        text: '있다 있\n다 있다\n수도\n있다\n필요가\n있다\n금융위\n기',
      },
    ]);
    expect(clusters.find((c) => c.key === '있다')).toBeUndefined();
    expect(clusters.find((c) => c.key === '수도있다')).toBeUndefined();
    expect(clusters.find((c) => c.key === '필요가있다')).toBeUndefined();
    expect(clusters.find((c) => c.key === '금융위기')).toBeUndefined();
  });

  it('인플⏎레이션 환경은 뒷줄 조각이 후보가 되지 않는다', () => {
    const text = [
      '인플',
      '레이션 환경이 바뀌었다',
      '',
      '레이션환경이 바뀌었다',
      '',
    ].join('\n');
    const clusters = discoverSpacingUnifyCandidates([
      { pageNum: 165, text, textLayout: text },
    ]);
    expect(clusters.find((c) => c.key === '레이션환경')).toBeUndefined();
  });

  it('배우게 ⏎된다는 줄끝 공백이면 붙임 후보를 만들지 않는다', () => {
    const text = ['배우게 ', '된다', '', '배우게 된다', ''].join('\n');
    const clusters = discoverSpacingUnifyCandidates([
      { pageNum: 1, text, textLayout: text },
    ]);
    expect(clusters.find((c) => c.key === '배우게된다')).toBeUndefined();
  });

  it('같은 줄의 있 다(1음절)는 후보에서 뺀다', () => {
    const clusters = discoverSpacingUnifyCandidates([
      {
        pageNum: 1,
        text: '있다 있 다 있다',
      },
    ]);
    expect(clusters.find((c) => c.key === '있다')).toBeUndefined();
  });

  it('안되다/안 되다 의미 분기형은 후보에서 뺀다', () => {
    const clusters = discoverSpacingUnifyCandidates([
      {
        pageNum: 1,
        text: '안되다 안 되다 안되다',
      },
    ]);
    expect(clusters.find((c) => c.key === '안되다')).toBeUndefined();
  });

  it('text의 자간 가짜 공백(인플레이 션을)은 textLayout으로 무시한다', () => {
    const clusters = discoverSpacingUnifyCandidates([
      {
        pageNum: 1,
        text: '인플레이션을 언급하고 인플레이 션을 또 언급',
        textLayout: '인플레이션을 언급하고 인플레이션을 또 언급',
      },
    ]);
    expect(clusters.find((c) => c.key === '인플레이션을')).toBeUndefined();
  });

  it('textLayout만 붙임(명지계곡)이고 Visual은 띄움이면 충돌로 잡지 않는다', () => {
    const clusters = discoverSpacingUnifyCandidates([
      {
        pageNum: 81,
        text: '항아리 바위로 유명한 명지 계곡. 여기가 명지 계곡이라고. 명지 계곡에 도착.',
        textLayout:
          '항아리 바위로 유명한 명지계곡. 여기가 명지계곡이라고. 명지계곡에 도착.',
      },
    ]);
    const hit = clusters.find((c) => c.key === '명지계곡');
    expect(hit).toBeUndefined();
  });

  it('Visual soft-wrap「명|지계곡」발명 붙임은 raw 줄 입증 실패로 잡지 않는다', () => {
    const { clusters, rawByKey } = discoverSpacingUnifyCandidates(
      [
        {
          pageNum: 81,
          text: [
            '우리 나라에는 명',
            '지계곡 외에도.',
            '여기가 명',
            '지계곡이라고.',
            '벌써 명',
            '지계곡에 도착.',
            '유명한 명',
            '지계곡과.',
            '널려 있는 명',
            '지계곡',
          ].join('\n'),
        },
      ],
      { includeRaw: true },
    );
    expect(clusters.find((c) => c.key === '명지계곡')).toBeUndefined();
    expect(rawByKey.get('명지계곡')).toBeUndefined();
  });

  it('textLayout에 있는 진짜 띄어쓰기 혼재는 잡는다', () => {
    const clusters = discoverSpacingUnifyCandidates([
      {
        pageNum: 1,
        text: '금융위기와 금융 위기 그리고 금융위기',
        textLayout: '금융위기와 금융 위기 그리고 금융위기',
      },
    ]);
    const hit = clusters.find((c) => c.key === '금융위기');
    expect(hit).toBeTruthy();
    expect(hit.variants).toEqual(
      expect.arrayContaining(['금융위기', '금융 위기']),
    );
  });

  it('layout이 띄움을 붙임으로 읽어도 같은 위치는 붙임으로 중복 세지 않는다', () => {
    const visual =
      '국가채무 상한선을 놓고. 국가채무상한선을 둘러싼.';
    // 띄움 자리(index 0)에서 붙임 exact 스냅 금지
    expect(resolveGluedHighlightIndexNear(visual, '국가채무상한선', 0)).toBe(
      -1,
    );
    const gluedAt = visual.indexOf('국가채무상한선');
    expect(gluedAt).toBeGreaterThan(0);
    expect(
      resolveGluedHighlightIndexNear(visual, '국가채무상한선', gluedAt),
    ).toBe(gluedAt);
    // 진짜 혼재는 그대로 1:1
    const hit = discoverSpacingUnifyCandidates([
      { pageNum: 55, text: visual, textLayout: visual },
    ]).find((c) => c.key === '국가채무상한선');
    expect(hit?.counts['국가채무 상한선']).toBe(1);
    expect(hit?.counts['국가채무상한선']).toBe(1);
  });

  it('붙임 collectUnifyPhraseStarts는 soft로 띄움 슬롯을 만들지 않는다', () => {
    expect(
      collectUnifyPhraseStarts('국가채무 상한선을 놓고.', '국가채무상한선'),
    ).toEqual([]);
  });

  it('홑낫표 서명과 더 긴 단어 안의 붙임은 관광동향 충돌이 아니다', () => {
    const closed =
      '출처 : 문화체육관광부, ｢2025년 기준 관광동향에 관한 연차보고서(2026년 8월)｣';
    const unclosed =
      '출처 : 문화체육관광부, ｢2025년 기준 관광동향에 관한 연차보고서(2026년 8월)\nⅠ. 한국 관광산업';
    const falseOnly = discoverSpacingUnifyCandidates([
      { pageNum: 22, text: unclosed },
      { pageNum: 25, text: closed },
      { pageNum: 26, text: closed },
      { pageNum: 27, text: `${closed}\n${closed}` },
      { pageNum: 95, text: '세계 국제관광동향 2025년 기준·잠정' },
      { pageNum: 6, text: '세계 관광 동향' },
    ]);
    expect(falseOnly.find((c) => c.key === '관광동향')).toBeUndefined();

    const withBody = discoverSpacingUnifyCandidates([
      { pageNum: 22, text: unclosed },
      { pageNum: 95, text: '세계 국제관광동향 2025년' },
      { pageNum: 10, text: '관광 동향을 본다. 본문 관광동향은 따로 있다.' },
    ]);
    const bodyHit = withBody.find((c) => c.key === '관광동향');
    expect(
      (bodyHit?.occurrencesByVariant?.['관광동향'] ?? []).map((o) => o.pageNum),
    ).toEqual([10]);
    expect(bodyHit?.counts['관광 동향']).toBeGreaterThan(0);

    const demand = discoverSpacingUnifyCandidates([
      {
        pageNum: 94,
        text: '국제 관광 수요의 회복세. 국제관광객과 국제 관광객. 국제관광수입.',
      },
    ]);
    expect(
      demand.some((c) => (c.variants ?? []).includes('국제 관광 수요')),
    ).toBe(false);
    const series = demand.find((c) => c.key === '국제관광객');
    expect(series?.variants ?? []).not.toContain('국제 관광 수요');
  });

  it('줄바꿈이 끼면 띄움 soft 출현으로 세지 않는다', () => {
    expect(collectUnifyPhraseStarts('신\n입사원', '신입 사원')).toEqual([]);
    expect(collectUnifyPhraseStarts('신입사\n원', '신입 사원')).toEqual([]);
    expect(collectUnifyPhraseStarts('근로기준\n법', '근로 기준법')).toEqual([]);
    expect(collectUnifyPhraseStarts('한\n글자막', '한글 자막')).toEqual([]);
  });

  it('한 줄 안 띄움은 soft로 센다', () => {
    expect(collectUnifyPhraseStarts('신입 사원이 왔다', '신입 사원')).toEqual([
      0,
    ]);
  });

  it('공백 개수만 다른 표기는 한 variant로 합친다', () => {
    const clusters = discoverSpacingUnifyCandidates([
      {
        pageNum: 1,
        text: '경제 성장 과 경제  성장 그리고 경제성장',
      },
    ]);
    const hit = clusters.find((c) => c.key === '경제성장');
    expect(hit.variants).toHaveLength(2);
    expect(hit.counts['경제 성장']).toBe(2);
  });

  it('결과 클러스터는 추천 통일형 가나다순으로 정렬한다', () => {
    const clusters = discoverSpacingUnifyCandidates([
      {
        pageNum: 1,
        text:
          '노동시장 노동 시장 경제성장 경제 성장 서울시장 서울 시장',
      },
    ]);
    expect(clusters.map((c) => c.recommendedUnify)).toEqual([
      '경제성장',
      '노동시장',
      '서울시장',
    ]);
  });

  it('변형이 하나뿐이면 제외한다', () => {
    const clusters = discoverSpacingUnifyCandidates([
      { pageNum: 1, text: '경제성장 경제성장 경제성장' },
    ]);
    expect(clusters.find((c) => c.key === '경제성장')).toBeUndefined();
  });

  it('제1차세계대전·제1차 세계대전을 일반 규칙으로 묶는다', () => {
    const clusters = discoverSpacingUnifyCandidates([
      {
        pageNum: 1,
        text: '제1차세계대전, 제1차 세계대전, 제1차세계대전',
      },
    ]);
    const hit = clusters.find((c) => c.key === '제1차세계대전');
    expect(hit).toBeTruthy();
    expect(hit.variants).toEqual(
      expect.arrayContaining(['제1차세계대전', '제1차 세계대전']),
    );
    expect(hit.recommendedUnify).toBe('제1차세계대전');
  });
});

describe('formatUnifyClusterRegisterInput', () => {
  it('추천형을 앞에 두고 슬롯 한도만큼 자른다', () => {
    const input = formatUnifyClusterRegisterInput(
      {
        key: 'k',
        variants: ['ab', 'a b', 'x'],
        counts: { ab: 3, 'a b': 2, x: 1 },
        occurrencesByVariant: {},
        recommendedUnify: 'ab',
        totalCount: 6,
      },
      3,
    );
    expect(input).toBe('ab,a b,x');
  });
});

describe('buildUnifyCandidatePreviewGroups', () => {
  it('다수형·소수형 모두 인스턴스 그룹으로 만든다', () => {
    const clusters = discoverSpacingUnifyCandidates([
      {
        pageNum: 2,
        text: '경제성장 경제 성장 경제성장',
      },
    ]);
    const groups = buildUnifyCandidatePreviewGroups(clusters);
    expect(groups.map((g) => g.find).sort()).toEqual(
      ['경제 성장', '경제성장'].sort(),
    );
    const glued = groups.find((g) => g.find === '경제성장');
    const spaced = groups.find((g) => g.find === '경제 성장');
    expect(glued?.instances?.length).toBe(2);
    expect(spaced?.instances?.length).toBe(1);
    const cluster = clusters.find((c) => c.key === '경제성장');
    expect(instancesForUnifyVariant(cluster, '경제성장')).toHaveLength(2);
    expect(instancesForUnifyVariant(cluster, '경제 성장')).toHaveLength(1);
  });

  it('양쪽이 1회면 둘 다 칩을 만든다', () => {
    const clusters = discoverSpacingUnifyCandidates([
      { pageNum: 1, text: '공생관계' },
      { pageNum: 2, text: '공생 관계' },
    ]);
    const cluster = clusters.find((c) => c.key === '공생관계');
    expect(cluster).toBeTruthy();
    expect(instancesForUnifyVariant(cluster, '공생관계')).toHaveLength(1);
    expect(instancesForUnifyVariant(cluster, '공생 관계')).toHaveLength(1);
    const groups = buildUnifyCandidatePreviewGroups(clusters);
    expect(groups.map((g) => g.find).sort()).toEqual(
      ['공생 관계', '공생관계'].sort(),
    );
  });

  it('붙임 선택 시 통일형·띄움 모두 그룹에 두고 띄움에만 →…^… 오버레이', () => {
    const clusters = discoverSpacingUnifyCandidates([
      { pageNum: 1, text: '조선시대 조선시대 조선 시대' },
    ]);
    const cluster = clusters.find((c) => c.key === '조선시대');
    expect(cluster).toBeTruthy();
    const groups = buildUnifyCandidatePreviewGroups(clusters, {
      registeredByKey: new Map([[cluster.key, '조선시대']]),
    });
    expect(groups.map((g) => g.find).sort()).toEqual(
      ['조선 시대', '조선시대'].sort(),
    );
    const chosen = groups.find((g) => g.find === '조선시대');
    const wrong = groups.find((g) => g.find === '조선 시대');
    expect(chosen?.overlayReplace).toBeUndefined();
    expect(chosen?.instances?.length).toBe(2);
    expect(wrong?.overlayReplace).toBe('→조선^시대');
    expect(formatUnifySpacingDecisionOverlay('조선시대', cluster)).toBe(
      '→조선^시대',
    );
  });

  it('띄움 선택 시 통일형·붙임 모두 그룹에 두고 붙임에만 →…∨… 오버레이', () => {
    const clusters = discoverSpacingUnifyCandidates([
      { pageNum: 1, text: '조선시대 조선시대 조선 시대' },
    ]);
    const cluster = clusters.find((c) => c.key === '조선시대');
    const groups = buildUnifyCandidatePreviewGroups(clusters, {
      registeredByKey: new Map([[cluster.key, '조선 시대']]),
    });
    expect(groups.map((g) => g.find).sort()).toEqual(
      ['조선 시대', '조선시대'].sort(),
    );
    const chosen = groups.find((g) => g.find === '조선 시대');
    const wrong = groups.find((g) => g.find === '조선시대');
    expect(chosen?.overlayReplace).toBeUndefined();
    expect(wrong?.overlayReplace).toBe('→조선∨시대');
    expect(wrong?.instances?.length).toBe(2);
  });

  it('선택 후에도 통일형·틀린 표기 모두 페이지 칩을 만든다', () => {
    const clusters = discoverSpacingUnifyCandidates([
      { pageNum: 1, text: '조선시대 조선시대 조선 시대' },
    ]);
    const cluster = clusters.find((c) => c.key === '조선시대');
    const chosen = instancesForUnifyVariant(cluster, '조선시대', {
      chosenVariant: '조선시대',
    });
    expect(chosen).toHaveLength(2);
    expect(chosen[0].replace).toBe('조선시대');
    const wrong = instancesForUnifyVariant(cluster, '조선 시대', {
      chosenVariant: '조선시대',
    });
    expect(wrong).toHaveLength(1);
    expect(wrong[0].replace).toBe('조선시대');
    expect(firstWrongUnifyInstance(cluster, '조선시대')?.find).toBe(
      '조선 시대',
    );
  });

  it('applyUnifyCandidatePreviewChoices는 instances 객체를 재사용하고 replace만 바꾼다', () => {
    const clusters = discoverSpacingUnifyCandidates([
      { pageNum: 1, text: '조선시대 조선시대 조선 시대' },
    ]);
    const cluster = clusters.find((c) => c.key === '조선시대');
    expect(cluster).toBeTruthy();
    const initial = buildUnifyCandidatePreviewGroups(clusters);
    const spaced = initial.find((g) => g.find === '조선 시대');
    const glued = initial.find((g) => g.find === '조선시대');
    expect(spaced?.unifyClusterKey).toBe(cluster.key);
    const spacedInst0 = spaced.instances[0];
    const gluedInst0 = glued.instances[0];

    const remapped = applyUnifyCandidatePreviewChoices(
      initial,
      new Map([[cluster.key, '조선시대']]),
      clusters,
    );
    expect(remapped).not.toBe(initial);
    const spaced2 = remapped.find((g) => g.find === '조선 시대');
    const glued2 = remapped.find((g) => g.find === '조선시대');
    expect(spaced2.instances[0]).toBe(spacedInst0);
    expect(glued2.instances[0]).toBe(gluedInst0);
    expect(spaced2.replace).toBe('조선시대');
    expect(spacedInst0.replace).toBe('조선시대');
    expect(spaced2.overlayReplace).toBe('→조선^시대');
    expect(glued2.overlayReplace).toBeUndefined();
  });

  it('sliceUnifyPreviewGroupsToPage는 해당 쪽 출현만 남긴다', () => {
    const clusters = discoverSpacingUnifyCandidates([
      { pageNum: 1, text: '조선시대' },
      { pageNum: 2, text: '조선 시대 조선시대' },
    ]);
    const groups = buildUnifyCandidatePreviewGroups(clusters);
    const page2 = sliceUnifyPreviewGroupsToPage(groups, 2);
    expect(page2.every((g) => g.instances.every((i) => i.pageNum === 2))).toBe(
      true,
    );
    expect(page2.some((g) => g.instances.length > 0)).toBe(true);
    expect(sliceUnifyPreviewGroupsToPage(groups, 99)).toEqual([]);
  });

  it('pageNum이면 다른 쪽 occ에 itemIndexes가 없어도 전량 sync enrich 없이 그 쪽만 만든다', () => {
    /** @type {import('./unifyCandidateDiscover.js').UnifySpacingCluster[]} */
    const clusters = [
      {
        key: '조선시대',
        variants: ['조선시대', '조선 시대'],
        counts: { 조선시대: 2, '조선 시대': 1 },
        totalCount: 3,
        recommendedUnify: '조선시대',
        occurrencesByVariant: {
          조선시대: [
            {
              pageNum: 1,
              index: 0,
              matchedText: '조선시대',
              // 다른 쪽 — itemIndexes 없음 (옛 alreadyEnriched면 전량 enrich 유발)
            },
            {
              pageNum: 2,
              index: 0,
              matchedText: '조선시대',
              itemIndexes: [0],
              x: 10,
              y: 20,
            },
          ],
          '조선 시대': [
            {
              pageNum: 2,
              index: 10,
              matchedText: '조선 시대',
              itemIndexes: [1],
              x: 30,
              y: 40,
            },
          ],
        },
      },
    ];
    const pages = [
      { pageNum: 1, text: '조선시대' },
      { pageNum: 2, text: '조선시대 조선 시대' },
    ];
    const page2 = buildUnifyCandidatePreviewGroups(clusters, {
      pageNum: 2,
      pages,
      registeredByKey: new Map([['조선시대', '조선시대']]),
    });
    expect(page2.length).toBeGreaterThan(0);
    expect(
      page2.every((g) => g.instances.every((i) => i.pageNum === 2)),
    ).toBe(true);
  });

  it('pageNum 옵션이면 그 쪽 출현만 인스턴스로 만든다', () => {
    const clusters = discoverSpacingUnifyCandidates([
      { pageNum: 1, text: '조선시대' },
      { pageNum: 2, text: '조선 시대 조선시대' },
    ]);
    const page2 = buildUnifyCandidatePreviewGroups(clusters, { pageNum: 2 });
    expect(page2.length).toBeGreaterThan(0);
    expect(
      page2.every((g) => g.instances.every((i) => i.pageNum === 2)),
    ).toBe(true);
  });

  it('pageNum이면 그 쪽에 출현 없는 클러스터는 그룹에 안 넣는다', () => {
    const onlyPage1 = discoverSpacingUnifyCandidates([
      { pageNum: 1, text: '경제성장 경제 성장 경제성장' },
    ]);
    const onlyPage2 = discoverSpacingUnifyCandidates([
      { pageNum: 2, text: '조선시대 조선시대 조선 시대' },
    ]);
    const clusters = [...onlyPage1, ...onlyPage2];
    const page2 = buildUnifyCandidatePreviewGroups(clusters, { pageNum: 2 });
    const keys = new Set(page2.map((g) => g.unifyClusterKey));
    expect(keys.has('조선시대')).toBe(true);
    expect(keys.has('경제성장')).toBe(false);
  });

  it('0회 이형태(위성)가 있어도 출현 있는 표기는 미리보기·하이라이트 그룹을 만든다', () => {
    const pages = [
      {
        pageNum: 1,
        text: '경제학자로서 칼럼니스트인 폴',
        items: [
          {
            str: '경제학자로서 칼럼니스트인 폴',
            transform: [10, 0, 0, 10, 72, 700],
            width: 200,
            height: 12,
          },
        ],
        itemRefs: [{ start: 0, end: 16, itemIndex: 0 }],
      },
      {
        pageNum: 2,
        text: '경제학자는 이론을',
        items: [
          {
            str: '경제학자는 이론을',
            transform: [10, 0, 0, 10, 72, 700],
            width: 120,
            height: 12,
          },
        ],
        itemRefs: [{ start: 0, end: 9, itemIndex: 0 }],
      },
    ];
    const satellite = {
      key: '경제학자',
      kind: /** @type {const} */ ('single-form'),
      variants: ['경제학자', '경제 학자'],
      counts: { 경제학자: 2, '경제 학자': 0 },
      occurrencesByVariant: {
        경제학자: [
          { pageNum: 1, index: 0, matchedText: '경제학자' },
          { pageNum: 2, index: 0, matchedText: '경제학자' },
        ],
        '경제 학자': [],
      },
      recommendedUnify: '경제학자',
      totalCount: 2,
    };
    const enriched = enrichClustersWithItemHits([satellite], pages);
    expect(enriched).toHaveLength(1);
    expect(enriched[0].counts.경제학자).toBeGreaterThan(0);
    expect(enriched[0].counts['경제 학자']).toBe(0);
    const groups = buildUnifyCandidatePreviewGroups(enriched, { pages });
    const hit = groups.find((g) => g.find === '경제학자');
    expect(hit?.instances?.length).toBeGreaterThan(0);
  });
});

describe('reading-order S1 — 칩/occurrence 기하 정렬', () => {
  it('펼침면에서 왼쪽 위→아래 후 오른쪽 순으로 occurrence를 정렬한다', () => {
    const size = 10;
    const yTop = 520;
    const yMid = 360;
    const yBottom = 200;
    const items = [
      // stream 순: 오른 → 왼하단 → 왼상단 (index 순이면 뒤섞임)
      { str: '명지', transform: [size, 0, 0, size, 420, yMid], width: 24 },
      { str: '명지', transform: [size, 0, 0, size, 72, yBottom], width: 24 },
      { str: '명지', transform: [size, 0, 0, size, 72, yTop], width: 24 },
    ];
    const text = '명지 \n명지 \n명지 \n';
    const textLayout = text;
    const itemRefs = [
      { start: 0, end: 2, itemIndex: 0 },
      { start: 4, end: 6, itemIndex: 1 },
      { start: 8, end: 10, itemIndex: 2 },
    ];
    const page = {
      pageNum: 40,
      text,
      textLayout,
      items,
      itemRefs,
      itemRefsLayout: itemRefs,
    };
    // 붙임/띄움 충돌 클러스터가 아니어도 occurrence index는 정렬됨
    const byKey = buildUnifyOccurrenceIndex([
      page,
      { pageNum: 41, text: '명 지\n', textLayout: '명 지\n' },
    ]);
    const acc = byKey.get('명지');
    expect(acc).toBeTruthy();
    const glued = acc.occurrences.get('명지') ?? [];
    const on40raw = glued.filter((o) => o.pageNum === 40);
    expect(on40raw).toHaveLength(3);
    const pageByNum = buildPageByNum([page]);
    const on40 = enrichOccurrencesWithItemHits(on40raw, pageByNum);
    // item+bbox 경로: 왼 단 위→아래 후 오른 단 (itemIndexes 기준)
    expect(on40.map((o) => o.itemIndexes?.[0])).toEqual([2, 1, 0]);
    expect(on40.every((o) => typeof o.x === 'number')).toBe(true);
  });

  it('mapLayoutIndexToVisualIndex — 자간 길이 차이를 itemRefs로 투영한다', () => {
    const page = {
      itemRefs: [{ start: 10, end: 13, itemIndex: 0 }],
      itemRefsLayout: [{ start: 4, end: 6, itemIndex: 0 }],
    };
    expect(mapLayoutIndexToVisualIndex(page, 4)).toBe(10);
    expect(mapLayoutIndexToVisualIndex(page, 5)).toBe(11);
  });

  it('resolveHighlightIndex — 자간 공백이 있어도 preferNear에 가까운 출현을 고른다', () => {
    const text = 'AAA 명 지 BBB 명 지 CCC';
    const first = text.indexOf('명');
    const second = text.indexOf('명', first + 1);
    expect(resolveHighlightIndex(text, '명지', second)).toBe(second);
    expect(resolveHighlightIndex(text, '명지', first)).toBe(first);
  });

  it('enrichOccurrencesWithItemHits — items가 있으면 item hit으로 재배치한다', () => {
    const size = 10;
    const items = [
      { str: '명지 위', transform: [size, 0, 0, size, 80, 500], width: 40 },
      { str: '명지 아래', transform: [size, 0, 0, size, 80, 200], width: 48 },
      { str: '명지 오른', transform: [size, 0, 0, size, 420, 350], width: 48 },
      { str: 'padL', transform: [size, 0, 0, size, 40, 100], width: 20 },
      { str: 'padR', transform: [size, 0, 0, size, 700, 100], width: 20 },
    ];
    const page = {
      pageNum: 81,
      text: '명지 위 명지 아래 명지 오른',
      items,
    };
    const assigned = enrichOccurrencesWithItemHits(
      [
        { pageNum: 81, index: 0, matchedText: '명지' },
        { pageNum: 81, index: 0, matchedText: '명지' },
        { pageNum: 81, index: 0, matchedText: '명지' },
      ],
      buildPageByNum([page]),
    );
    expect(assigned).toHaveLength(3);
    expect(new Set(assigned.map((o) => o.itemIndexes?.[0])).size).toBe(3);
    expect(assigned.map((o) => o.itemIndexes?.[0])).toEqual([0, 1, 2]);
  });

  it('assignUniqueUnifyHighlightIndices — items 없어도 텍스트 슬롯 배정', () => {
    const text = '명지 위 명지 아래 명지 오른';
    const slots = collectUnifyPhraseStarts(text, '명지');
    expect(slots).toHaveLength(3);
    const assigned = assignUniqueUnifyHighlightIndices(
      [
        { pageNum: 81, index: slots[0], matchedText: '명지' },
        { pageNum: 81, index: slots[0], matchedText: '명지' },
        { pageNum: 81, index: slots[0], matchedText: '명지' },
      ],
      { pageNum: 81, text },
    );
    expect(assigned.map((o) => o.index).sort((a, b) => a - b)).toEqual(slots);
    expect(new Set(assigned.map((o) => o.index)).size).toBe(3);
  });

  it('assignUnique — visual 슬롯보다 많은 occ는 버린다', () => {
    const text = '국가채무상한선만';
    const assigned = assignUniqueUnifyHighlightIndices(
      [
        { pageNum: 55, index: 0, matchedText: '국가채무상한선' },
        { pageNum: 55, index: 0, matchedText: '국가채무상한선' },
      ],
      { pageNum: 55, text },
    );
    expect(assigned).toHaveLength(1);
    expect(assigned[0].index).toBe(0);
  });

  it('rematerialize — page.text에 없는 붙임 유령은 칩에서 제거', () => {
    const text = '국가채무 상한선만 있다.';
    /** @type {Record<string, import('./unifyCandidateDiscover.js').UnifyVariantOccurrence[]>} */
    const occurrencesByVariant = {
      국가채무상한선: [
        { pageNum: 55, index: 0, matchedText: '국가채무상한선' },
        { pageNum: 55, index: 0, matchedText: '국가채무상한선' },
      ],
      '국가채무 상한선': [
        { pageNum: 55, index: 0, matchedText: '국가채무 상한선' },
      ],
    };
    /** @type {Record<string, number>} */
    const counts = {
      국가채무상한선: 2,
      '국가채무 상한선': 1,
    };
    const pageByNum = buildPageByNum([{ pageNum: 55, text }]);
    rematerializeConflictOccurrencesFromPageText(
      occurrencesByVariant,
      counts,
      pageByNum,
    );
    expect(counts['국가채무상한선']).toBe(0);
    expect(counts['국가채무 상한선']).toBe(1);
    expect(occurrencesByVariant['국가채무상한선']).toHaveLength(0);
  });

  it('enrich — Visual 조립 붙임(명지계곡)은 item hit 0이면 복원하지 않는다', () => {
    const fs = 10;
    /** @param {string} str @param {number} x @param {number} y @param {number} [w] */
    const item = (str, x, y, w = 40) => ({
      str,
      transform: [fs, 0, 0, fs, x, y],
      width: w,
    });
    const text =
      '명지계곡\n했다. 항아리 바위가 있는 명지 계곡과 폭포로';
    const page = {
      pageNum: 81,
      text,
      items: [
        item('명', 698, 1157, 0.2),
        item('지', 698, 1158, 0.2),
        item('계', 698, 1156, 0.2),
        item('곡', 698, 1157, 0.2),
        item('했다. 항아리 바위가 있는 명지 계곡과', 100, 1004, 220),
        item('폭포로', 330, 1004, 80),
      ],
    };
    const glued = enrichOccurrencesWithItemHits(
      [{ pageNum: 81, index: 0, matchedText: '명지계곡' }],
      buildPageByNum([page]),
    );
    expect(glued).toHaveLength(0);

    const next = enrichClustersWithItemHits(
      [
        {
          key: '명지계곡',
          variants: ['명지계곡', '명지 계곡'],
          counts: { 명지계곡: 1, '명지 계곡': 1 },
          occurrencesByVariant: {
            명지계곡: [{ pageNum: 81, index: 0, matchedText: '명지계곡' }],
            '명지 계곡': [
              {
                pageNum: 81,
                index: text.indexOf('명지 계곡'),
                matchedText: '명지 계곡',
              },
            ],
          },
          recommendedUnify: '명지 계곡',
          totalCount: 2,
          kind: /** @type {const} */ ('conflict'),
        },
      ],
      [page],
    );
    expect(next.find((c) => c.key === '명지계곡')).toBeUndefined();
  });

  it('enrich — 띄움 hit 0은 visual 슬롯을 유지한다(2차 N+N)', () => {
    const page = {
      pageNum: 103,
      text: '주식시장 경제 지표',
      items: [
        {
          str: '다른 문장만',
          transform: [10, 0, 0, 10, 40, 400],
          width: 80,
        },
      ],
    };
    const kept = enrichOccurrencesWithItemHits(
      [{ pageNum: 103, index: 0, matchedText: '주식시장 경제' }],
      buildPageByNum([page]),
    );
    expect(kept).toHaveLength(1);
    expect(kept[0].matchedText).toBe('주식시장 경제');
  });

  it('enrich — 2차 derived 붙임 0회는 충돌 카드를 유지한다', () => {
    const text = '분위기 경제가 있다. 분위기 경제를 본다.';
    const page = {
      pageNum: 4,
      text,
      items: [
        {
          str: text,
          transform: [10, 0, 0, 10, 40, 400],
          width: 200,
        },
      ],
    };
    const next = enrichClustersWithItemHits(
      [
        {
          key: '분위기경제',
          variants: ['분위기경제', '분위기 경제'],
          counts: { 분위기경제: 0, '분위기 경제': 2 },
          occurrencesByVariant: {
            분위기경제: [],
            '분위기 경제': [
              { pageNum: 4, index: 0, matchedText: '분위기 경제' },
              {
                pageNum: 4,
                index: text.lastIndexOf('분위기 경제'),
                matchedText: '분위기 경제',
              },
            ],
          },
          recommendedUnify: '분위기경제',
          totalCount: 2,
          kind: /** @type {const} */ ('conflict'),
        },
      ],
      [page],
    );
    expect(next).toHaveLength(1);
    expect(next[0].counts['분위기경제'] ?? 0).toBe(0);
    expect(next[0].counts['분위기 경제']).toBeGreaterThan(0);
  });

  it('이형태 목록은 횟수 동률이면 페이지에서 위쪽 출현이 위에 온다', () => {
    const text = '국가채무 상한선과 국가채무상한선';
    const next = enrichClustersWithItemHits(
      [
        {
          key: '국가채무상한선',
          variants: ['국가채무상한선', '국가채무 상한선'],
          counts: { 국가채무상한선: 1, '국가채무 상한선': 1 },
          occurrencesByVariant: {
            국가채무상한선: [
              {
                pageNum: 55,
                index: text.indexOf('국가채무상한선'),
                matchedText: '국가채무상한선',
              },
            ],
            '국가채무 상한선': [
              { pageNum: 55, index: 0, matchedText: '국가채무 상한선' },
            ],
          },
          recommendedUnify: '국가채무상한선',
          totalCount: 2,
          kind: /** @type {const} */ ('conflict'),
        },
      ],
      [{ pageNum: 55, text }],
    );
    expect(next).toHaveLength(1);
    expect(next[0].variants[0]).toBe('국가채무 상한선');
    expect(next[0].variants[1]).toBe('국가채무상한선');
    // 추천(통일형)은 동률 붙임 정책 유지
    expect(next[0].recommendedUnify).toBe('국가채무상한선');
  });

  it('같은 page.text 자리에는 visual과 일치하는 이형태만 남긴다', () => {
    const text =
      '국가채무 상한선을 놓고. 국가채무상한선을 둘러싼.';
    const clusters = discoverSpacingUnifyCandidates([
      {
        pageNum: 55,
        text,
        // layout은 둘 다 붙임으로 읽어도
        textLayout:
          '국가채무상한선을 놓고. 국가채무상한선을 둘러싼.',
      },
    ]);
    const hit = clusters.find((c) => c.key === '국가채무상한선');
    // 띄움이 layout에 없으면 conflict 자체가 없을 수 있음 → enrich 경로로 검증
    const enriched = enrichClustersWithItemHits(
      [
        {
          key: '국가채무상한선',
          variants: ['국가채무상한선', '국가채무 상한선'],
          counts: { 국가채무상한선: 2, '국가채무 상한선': 1 },
          occurrencesByVariant: {
            국가채무상한선: [
              { pageNum: 55, index: 0, matchedText: '국가채무상한선' },
              {
                pageNum: 55,
                index: text.indexOf('국가채무상한선'),
                matchedText: '국가채무상한선',
              },
            ],
            '국가채무 상한선': [
              { pageNum: 55, index: 0, matchedText: '국가채무 상한선' },
            ],
          },
          recommendedUnify: '국가채무상한선',
          totalCount: 3,
          kind: /** @type {const} */ ('conflict'),
        },
      ],
      [{ pageNum: 55, text }],
    );
    expect(enriched).toHaveLength(1);
    expect(enriched[0].counts['국가채무 상한선']).toBe(1);
    expect(enriched[0].counts['국가채무상한선']).toBe(1);
    const gluedIdx =
      enriched[0].occurrencesByVariant['국가채무상한선']?.[0]?.index;
    const spacedIdx =
      enriched[0].occurrencesByVariant['국가채무 상한선']?.[0]?.index;
    expect(gluedIdx).not.toBe(spacedIdx);
    expect(text.slice(spacedIdx, spacedIdx + '국가채무 상한선'.length)).toBe(
      '국가채무 상한선',
    );
    expect(text.slice(gluedIdx, gluedIdx + '국가채무상한선'.length)).toBe(
      '국가채무상한선',
    );
  });

  it('enrich — visual locus 단일화로 붙임·띄움 이중 칩을 막는다', () => {
    const size = 10;
    const text = '국가채무 상한선과 국가채무상한선';
    const page = {
      pageNum: 55,
      text,
      items: [
        {
          str: '국가채무',
          transform: [size, 0, 0, size, 100, 400],
          width: 40,
        },
        {
          str: '상한선',
          transform: [size, 0, 0, size, 148, 400],
          width: 30,
        },
        {
          str: '국가채무상한선',
          transform: [size, 0, 0, size, 100, 360],
          width: 70,
        },
      ],
    };
    const clusters = [
      {
        key: '국가채무상한선',
        variants: ['국가채무상한선', '국가채무 상한선'],
        counts: { 국가채무상한선: 2, '국가채무 상한선': 1 },
        occurrencesByVariant: {
          국가채무상한선: [
            { pageNum: 55, index: 0, matchedText: '국가채무상한선' },
            {
              pageNum: 55,
              index: text.indexOf('국가채무상한선'),
              matchedText: '국가채무상한선',
            },
          ],
          '국가채무 상한선': [
            { pageNum: 55, index: 0, matchedText: '국가채무 상한선' },
          ],
        },
        recommendedUnify: '국가채무상한선',
        totalCount: 3,
        kind: /** @type {const} */ ('conflict'),
      },
    ];
    const next = enrichClustersWithItemHits(clusters, [page]);
    expect(next).toHaveLength(1);
    expect(next[0].counts['국가채무 상한선']).toBe(1);
    expect(next[0].counts['국가채무상한선']).toBe(1);
  });

  it('enrichClustersWithItemHits — 이중 드로잉 텍스트 2회를 item dedupe 1회로 맞춘다', () => {
    const size = 10;
    const page = {
      pageNum: 83,
      text: '경제침체(전미경제연구소) 경제침체(전미경제연구소)',
      items: [
        {
          str: '경제침체(전미경제연구소)',
          transform: [size, 0, 0, size, 120, 400],
          width: 160,
        },
        {
          str: '경제침체(전미경제연구소)',
          transform: [size, 0, 0, size, 120.4, 400.3],
          width: 160,
        },
      ],
    };
    const clusters = [
      {
        key: '경제침체',
        variants: ['경제침체', '경제 침체'],
        counts: { 경제침체: 2, '경제 침체': 0 },
        occurrencesByVariant: {
          경제침체: [
            { pageNum: 83, index: 0, matchedText: '경제침체' },
            { pageNum: 83, index: 20, matchedText: '경제침체' },
          ],
          '경제 침체': [],
        },
        recommendedUnify: '경제침체',
        totalCount: 2,
        kind: /** @type {const} */ ('single-form'),
      },
    ];
    const next = enrichClustersWithItemHits(clusters, [page]);
    expect(next).toHaveLength(1);
    expect(next[0].counts['경제침체']).toBe(1);
    expect(next[0].occurrencesByVariant['경제침체']).toHaveLength(1);
    expect(instancesForUnifyVariant(next[0], '경제침체', { pages: [page] })).toHaveLength(
      1,
    );
  });

  it('filterUnifyOccurrencesByKiwiBoundary — 플래그 OFF면 출현 유지', () => {
    import.meta.env.VITE_SPELLING_KIWI_BOUNDARY = undefined;
    const occs = [{ pageNum: 1, index: 0, matchedText: '경제' }];
    expect(
      filterUnifyOccurrencesByKiwiBoundary(occs, { text: '경제학' }),
    ).toEqual(occs);
  });
});
