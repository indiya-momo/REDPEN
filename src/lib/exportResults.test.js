import { describe, expect, it } from 'vitest';
import {
  buildConsistencyExportModel,
  buildSpellingExportModel,
  formatAuxiliaryExportExamples,
} from './exportResults.js';

const formatPageLabel = (n) => `${n}P`;
const alwaysVisible = () => true;
const allVisibleMode = () => 'visible';
const visibleCount = (_s, g) => g.instances.length;

function makeSpellingGroup({
  category = 'builtin',
  find = '되요',
  replace = '돼요',
  pageNum = 1,
  dividerGroup = 'g1',
  dividerLabel = '묶음A',
  tip = '설명',
} = {}) {
  return {
    category,
    find,
    replace,
    label: `${find} → ${replace}`,
    tip,
    dividerGroup,
    dividerLabel,
    instances: [
      {
        pageNum,
        matchedText: find,
        suggestedText: replace,
        start: 0,
        end: find.length,
      },
    ],
  };
}

describe('exportResults compose', () => {
  it('buildSpellingExportModel: 결과 화면 순(맞춤법 규칙 → 편집자 검토), 건별 행·요약 조판', () => {
    const caution = makeSpellingGroup({
      category: 'caution',
      find: '검토어',
      replace: '',
      pageNum: 2,
      dividerGroup: 'c1',
      dividerLabel: '-',
      tip: '편집자 팁',
    });
    const builtin = makeSpellingGroup({ pageNum: 1 });
    const model = buildSpellingExportModel({
      entries: [
        { group: builtin, source: 'spelling' },
        { group: caution, source: 'spelling' },
      ],
      formatPageLabel,
      isInstanceVisible: alwaysVisible,
      groupVisibilityMode: allVisibleMode,
      visibleInstanceCount: visibleCount,
      cautionCriteriaCount: 1,
      cautionFindingsCount: 1,
      builtinCriteriaCount: 1,
      builtinFindingsCount: 1,
      totalFindings: 2,
      filename: 'test.xlsx',
    });

    expect(model.kind).toBe('spelling');
    expect(model.filename).toBe('test.xlsx');
    expect(model.rows).toHaveLength(2);
    expect(model.rows[0].category).toBe('맞춤법 규칙');
    expect(model.rows[1].category).toBe('편집자 검토');
    expect(model.rows[0].label).toBe('되요 → 돼요');
    expect(model.rows[0].groupLabel).toBe('묶음A');
    expect(model.rows[0].dividerGroupKey).toBe('g1');
    expect(model.rows[0].matchedText).toBe('되요');
    expect(model.rows[0].suggestedText).toBe('돼요');
    expect(model.rows[0].pageText).toBe('1P');
    expect(model.summaryLine).toContain('2');
    expect(JSON.parse(JSON.stringify(model))).toEqual(model);
  });

  it('buildSpellingExportModel: 띄어쓰기가 앞에 있어도 맞춤법 규칙이 먼저', () => {
    const spacing = makeSpellingGroup({
      category: 'spacing:symbol',
      find: '기호',
      replace: '기호',
      dividerGroup: 'spacing-symbol',
      dividerLabel: '기호 모양',
    });
    const builtin = makeSpellingGroup({
      find: '상수리 나무',
      replace: '상수리나무',
    });
    const model = buildSpellingExportModel({
      entries: [
        { group: spacing, source: 'spelling' },
        { group: builtin, source: 'spelling' },
      ],
      formatPageLabel,
      isInstanceVisible: alwaysVisible,
      groupVisibilityMode: allVisibleMode,
      visibleInstanceCount: visibleCount,
      builtinCriteriaCount: 2,
      builtinFindingsCount: 2,
      totalFindings: 2,
    });
    expect(model.rows.map((r) => r.category)).toEqual(['맞춤법 규칙', '띄어쓰기']);
    expect(model.rows[0].matchedText).toBe('상수리 나무');
  });

  it('buildSpellingExportModel: 외래어는 구분 외래어 표기', () => {
    const loanword = makeSpellingGroup({
      category: 'loanword',
      find: '컴퓨터',
      replace: '컴퓨터',
    });
    const model = buildSpellingExportModel({
      entries: [{ group: loanword, source: 'spelling' }],
      formatPageLabel,
      isInstanceVisible: alwaysVisible,
      groupVisibilityMode: allVisibleMode,
      visibleInstanceCount: visibleCount,
      cautionCriteriaCount: 0,
      cautionFindingsCount: 0,
      builtinCriteriaCount: 0,
      builtinFindingsCount: 0,
      totalFindings: 1,
    });
    expect(model.rows[0].category).toBe('외래어 표기');
  });

  it('buildSpellingExportModel: hidden 그룹은 행을 넣지 않는다', () => {
    const group = makeSpellingGroup();
    const model = buildSpellingExportModel({
      entries: [{ group, source: 'spelling' }],
      formatPageLabel,
      isInstanceVisible: alwaysVisible,
      groupVisibilityMode: () => 'hidden',
      visibleInstanceCount: () => 0,
      cautionCriteriaCount: 0,
      cautionFindingsCount: 0,
      builtinCriteriaCount: 1,
      builtinFindingsCount: 1,
      totalFindings: 1,
    });
    expect(model.rows).toHaveLength(0);
  });

  it('buildSpellingExportModel: 기계용 위치 열과 검토 빈 수정안', () => {
    const caution = makeSpellingGroup({
      category: 'caution',
      find: '검토어',
      replace: '고침',
      pageNum: 2,
    });
    caution.instances[0].index = 4;
    const builtin = makeSpellingGroup({ pageNum: 1 });
    builtin.instances[0].index = 0;
    const model = buildSpellingExportModel({
      entries: [
        { group: builtin, source: 'spelling' },
        { group: caution, source: 'spelling' },
      ],
      formatPageLabel,
      isInstanceVisible: alwaysVisible,
      groupVisibilityMode: allVisibleMode,
      visibleInstanceCount: visibleCount,
      cautionCriteriaCount: 1,
      cautionFindingsCount: 1,
      builtinCriteriaCount: 1,
      builtinFindingsCount: 1,
      totalFindings: 2,
      pdfFileName: 'sample.pdf',
      pdfPages: 10,
      pageTexts: [
        { pageNum: 1, text: '되요입니다' },
        { pageNum: 2, text: 'xxxx검토어yyyy' },
      ],
    });
    const ruleRow = model.rows.find((r) => r.category === '맞춤법 규칙');
    const cautionRow = model.rows.find((r) => r.category === '편집자 검토');
    expect(ruleRow?.suggestedText).toBe('돼요');
    expect(ruleRow?.pageNum).toBe(1);
    expect(ruleRow?.start).toBe(0);
    expect(ruleRow?.end).toBe(2);
    expect(ruleRow?.pdfName).toBe('sample.pdf');
    expect(ruleRow?.pdfPages).toBe(10);
    expect(ruleRow?.rowId).toContain('1:0:2:');
    expect(ruleRow?.pageFp).toBeTruthy();
    expect(cautionRow?.suggestedText).toBe('');
  });

  it('buildSpellingExportModel: 발견 문구·페이지를 건별 행으로 푼다', () => {
    const group = {
      category: 'caution',
      find: '같이',
      replace: '',
      label: '같이(조사 또는 부사)',
      tip: '설명',
      dividerGroup: 'josa-busa',
      dividerLabel: '띄어 쓰는 경우',
      instances: [
        { pageNum: 6, matchedText: '천사같은', start: 0, end: 4 },
        { pageNum: 6, matchedText: '사람들과 같은', start: 10, end: 17 },
        { pageNum: 7, matchedText: '같이', start: 0, end: 2 },
        { pageNum: 12, matchedText: '불꽃 같은', start: 0, end: 5 },
        { pageNum: 12, matchedText: '불꽃 같은', start: 10, end: 15 },
        { pageNum: 31, matchedText: '것 같은', start: 0, end: 4 },
      ],
    };
    const model = buildSpellingExportModel({
      entries: [{ group, source: 'spelling' }],
      formatPageLabel,
      isInstanceVisible: alwaysVisible,
      groupVisibilityMode: allVisibleMode,
      visibleInstanceCount: visibleCount,
      cautionCriteriaCount: 1,
      cautionFindingsCount: 6,
      builtinCriteriaCount: 0,
      builtinFindingsCount: 0,
      totalFindings: 6,
    });
    expect(model.rows).toHaveLength(6);
    expect(model.rows.map((r) => r.matchedText)).toEqual([
      '천사같은',
      '사람들과 같은',
      '같이',
      '불꽃 같은',
      '불꽃 같은',
      '것 같은',
    ]);
    expect(model.rows.map((r) => r.pageText)).toEqual([
      '6P 1/2',
      '6P 2/2',
      '7P',
      '12P 1/2',
      '12P 2/2',
      '31P',
    ]);
    expect(model.rows.every((r) => r.label === '같이(조사 또는 부사)')).toBe(true);
  });

  it('buildSpellingExportModel: 동음어 주의는 같은 발견·기준을 한 행으로 합친다', () => {
    const homophone = {
      category: 'caution',
      find: '개발',
      replace: '',
      label: '개발, 계발',
      tip: '개발(開發) 설명',
      dividerGroup: 'noun-noun-gue',
      dividerLabel: '헷갈리기 쉬운 경우',
      instances: [
        { pageNum: 14, matchedText: '개발', index: 4, start: 4, end: 6 },
        { pageNum: 28, matchedText: '개발', index: 0, start: 0, end: 2 },
        { pageNum: 14, matchedText: '개발', index: 20, start: 20, end: 22 },
        { pageNum: 31, matchedText: '개발', index: 0, start: 0, end: 2 },
      ],
    };
    const otherCaution = {
      category: 'caution',
      find: '명사명사',
      replace: '',
      label: '명사+명사 띄어 씀',
      tip: '다른 ③',
      dividerGroup: 'noun-space',
      dividerLabel: '띄어 쓰는 경우',
      instances: [
        { pageNum: 1, matchedText: '명사명사', start: 0, end: 4 },
        { pageNum: 2, matchedText: '명사명사', start: 0, end: 4 },
      ],
    };
    const model = buildSpellingExportModel({
      entries: [
        { group: homophone, source: 'spelling' },
        { group: otherCaution, source: 'spelling' },
      ],
      formatPageLabel,
      isInstanceVisible: alwaysVisible,
      groupVisibilityMode: allVisibleMode,
      visibleInstanceCount: visibleCount,
      cautionCriteriaCount: 2,
      cautionFindingsCount: 6,
      builtinCriteriaCount: 0,
      builtinFindingsCount: 0,
      totalFindings: 6,
      pageTexts: [{ pageNum: 14, text: 'xxxx개발yyyy' }],
    });
    const 개발 = model.rows.filter((r) => r.matchedText === '개발');
    const 명사 = model.rows.filter((r) => r.matchedText === '명사명사');
    expect(개발).toHaveLength(1);
    expect(개발[0].label).toBe('개발, 계발');
    expect(개발[0].pageText).toBe('14, 28, 31 (4건)');
    expect(개발[0].contextText).toBe('xxxx개발yyyy');
    expect(명사).toHaveLength(2);
  });

  it('buildSpellingExportModel: 사전에 없는 명사+명사는 줄기 기준으로 한 행으로 합친다', () => {
    const unlisted = {
      category: 'caution',
      find: '박물관 교육',
      replace: '(검토)',
      label: '박물관 교육, 박물관교육',
      tip: '「한글 맞춤법」 제2항: 사전에 없는 명사+명사는 띄어 씀을 원칙으로 검토. 제50항으로 붙여 써도 됨(전문용어).',
      dividerGroup: 'unlisted-compound',
      dividerLabel: '띄어 쓰는 경우',
      unlistedCompoundNoun: true,
      cautionId: 'unlisted-compound-noun-caution:박물관 교육',
      instances: [
        {
          pageNum: 13,
          matchedText: '박물관교육의',
          index: 4,
          start: 4,
          end: 11,
          pairFind: '박물관 교육',
          pairReplace: '박물관교육',
        },
        {
          pageNum: 15,
          matchedText: '박물관교육',
          index: 0,
          start: 0,
          end: 5,
          pairFind: '박물관 교육',
          pairReplace: '박물관교육',
        },
        {
          pageNum: 13,
          matchedText: '박물관교육은',
          index: 20,
          start: 20,
          end: 27,
          pairFind: '박물관 교육',
          pairReplace: '박물관교육',
        },
      ],
    };
    const otherCaution = {
      category: 'caution',
      find: '명사명사',
      replace: '',
      label: '명사+명사 띄어 씀',
      tip: '다른 ③',
      dividerGroup: 'noun-space',
      dividerLabel: '띄어 쓰는 경우',
      instances: [
        { pageNum: 1, matchedText: '명사명사', start: 0, end: 4 },
        { pageNum: 2, matchedText: '명사명사', start: 0, end: 4 },
      ],
    };
    const model = buildSpellingExportModel({
      entries: [
        { group: unlisted, source: 'spelling' },
        { group: otherCaution, source: 'spelling' },
      ],
      formatPageLabel,
      isInstanceVisible: alwaysVisible,
      groupVisibilityMode: allVisibleMode,
      visibleInstanceCount: visibleCount,
      cautionCriteriaCount: 2,
      cautionFindingsCount: 5,
      builtinCriteriaCount: 0,
      builtinFindingsCount: 0,
      totalFindings: 5,
      pageTexts: [{ pageNum: 13, text: 'xxxx박물관교육의yyyy' }],
    });
    const 박물관 = model.rows.filter((r) => r.matchedText === '박물관교육');
    const 명사 = model.rows.filter((r) => r.matchedText === '명사명사');
    expect(박물관).toHaveLength(1);
    expect(박물관[0].suggestedText).toBe('박물관 교육');
    expect(박물관[0].pageText).toBe('13, 15 (3건)');
    expect(박물관[0].contextText).toBe('xxxx박물관교육의yyyy');
    expect(명사).toHaveLength(2);
  });

  it('buildConsistencyExportModel: 건별 행·요약 조판', () => {
    const group = {
      patternKind: 'literal',
      label: '컴퓨터',
      find: '컴퓨터',
      tip: '통일',
      instances: [{ pageNum: 3, matchedText: '컴퓨터', start: 0, end: 3 }],
    };
    const model = buildConsistencyExportModel({
      entries: [{ group, source: 'consistency' }],
      formatPageLabel,
      isInstanceVisible: alwaysVisible,
      groupVisibilityMode: allVisibleMode,
      visibleInstanceCount: visibleCount,
      literalCriteriaCount: 1,
      literalFindingsCount: 1,
      commonStringCriteriaCount: 0,
      commonStringFindingsCount: 0,
      auxiliaryCriteriaCount: 0,
      auxiliaryFindingsCount: 0,
      totalFindings: 1,
    });
    expect(model.kind).toBe('consistency');
    expect(model.rows).toHaveLength(1);
    expect(model.rows[0].label).toBe('컴퓨터');
    expect(model.rows[0].matchedText).toBe('컴퓨터');
    expect(model.rows[0].suggestedText).toBe('');
    expect(model.rows[0].pageText).toBe('3P');
    expect(JSON.parse(JSON.stringify(model))).toEqual(model);
  });

  it('buildConsistencyExportModel: ④는 같은 발견·기준을 한 행으로 합친다', () => {
    const auxGroup = {
      patternKind: 'auxiliary-verb',
      tailWord: '주다',
      groupDisplayLabel: '(아/어) + 주다',
      label: '(아/어) + 주다',
      tip: '붙임 허용(제47항)',
      instances: [
        {
          pageNum: 20,
          matchedText: '보여준다',
          suggestedText: '보여 준다',
          start: 4,
          end: 8,
          index: 4,
          auxPairStatus: '확인',
          auxMainLemma: '보이다',
          auxPairLemma: '주다',
        },
        {
          pageNum: 22,
          matchedText: '보여준다',
          suggestedText: '보여 준다',
          start: 0,
          end: 4,
          auxPairStatus: '확인',
          auxMainLemma: '보이다',
          auxPairLemma: '주다',
        },
        {
          pageNum: 20,
          matchedText: '보여준다',
          suggestedText: '보여 준다',
          start: 20,
          end: 24,
          auxPairStatus: '확인',
          auxMainLemma: '보이다',
          auxPairLemma: '주다',
        },
        {
          pageNum: 34,
          matchedText: '보여주는',
          suggestedText: '보여 주는',
          start: 0,
          end: 4,
          auxPairStatus: '확인',
          auxMainLemma: '보이다',
          auxPairLemma: '주다',
        },
      ],
    };
    const unifyGroup = {
      patternKind: 'compound-find',
      label: '시장경제',
      find: '시장경제',
      tip: '',
      instances: [
        { pageNum: 2, matchedText: '시장경제', start: 0, end: 4 },
        { pageNum: 8, matchedText: '시장경제', start: 0, end: 4 },
      ],
    };
    const model = buildConsistencyExportModel({
      entries: [
        { group: auxGroup, source: 'consistency' },
        { group: unifyGroup, source: 'consistency' },
      ],
      formatPageLabel,
      isInstanceVisible: alwaysVisible,
      groupVisibilityMode: allVisibleMode,
      visibleInstanceCount: visibleCount,
      literalCriteriaCount: 1,
      literalFindingsCount: 2,
      commonStringCriteriaCount: 0,
      commonStringFindingsCount: 0,
      auxiliaryCriteriaCount: 1,
      auxiliaryFindingsCount: 4,
      totalFindings: 6,
      pageTexts: [{ pageNum: 20, text: 'xxxx보여준다yyyy' }],
    });
    const 보여준다 = model.rows.filter((r) => r.matchedText === '보여준다');
    const 보여주는 = model.rows.filter((r) => r.matchedText === '보여주는');
    const unify = model.rows.filter((r) => r.matchedText === '시장경제');
    expect(보여준다).toHaveLength(1);
    expect(보여준다[0].pageText).toBe('20, 22 (3건)');
    expect(보여준다[0].suggestedText).toBe('보여 준다');
    expect(보여준다[0].verbPairText).toBe('보이다 + 주다');
    expect(보여준다[0].contextText).toBe('xxxx보여준다yyyy');
    expect(보여주는).toHaveLength(1);
    expect(unify).toHaveLength(2);
  });

  it('본용언+보조용언은 설명에 몰지 않고 건별 행으로 둔다', () => {
    const group = {
      patternKind: 'auxiliary-verb',
      tailWord: '가다',
      groupDisplayLabel: '(아/어) + 가다',
      label: '(아/어) + 가다',
      tip: '',
      instances: [
        { pageNum: 1, matchedText: '쉬어 가라고', start: 0, end: 6 },
        { pageNum: 19, matchedText: '되어 간다는', start: 0, end: 6 },
        { pageNum: 34, matchedText: '쉬어 가는', start: 0, end: 5 },
      ],
    };
    expect(
      formatAuxiliaryExportExamples(group, 'consistency', formatPageLabel, alwaysVisible),
    ).toBe('쉬어 가라고(1P), 되어 간다는(19P), 쉬어 가는(34P)');

    const model = buildConsistencyExportModel({
      entries: [{ group, source: 'consistency' }],
      formatPageLabel,
      isInstanceVisible: alwaysVisible,
      groupVisibilityMode: allVisibleMode,
      visibleInstanceCount: visibleCount,
      literalCriteriaCount: 0,
      literalFindingsCount: 0,
      commonStringCriteriaCount: 0,
      commonStringFindingsCount: 0,
      auxiliaryCriteriaCount: 1,
      auxiliaryFindingsCount: 3,
      totalFindings: 3,
    });
    expect(model.rows).toHaveLength(3);
    expect(model.rows[0].category).toBe('본용언·보조용언');
    expect(model.rows.map((r) => r.matchedText)).toEqual([
      '쉬어 가라고',
      '되어 간다는',
      '쉬어 가는',
    ]);
    expect(model.rows.map((r) => r.pageText)).toEqual([
      '1 (1건)',
      '19 (1건)',
      '34 (1건)',
    ]);
    expect(model.rows.every((r) => r.tip === '')).toBe(true);
  });

  it('본용언+보조용언 행에 방향 tip을 넣는다', () => {
    const group = {
      patternKind: 'auxiliary-verb',
      bonBojoItemId: 'verb-gada',
      groupDisplayLabel: '(아/어) + 가다',
      label: '(아/어) + 가다',
      tip: '붙임 허용(제47항)',
      instances: [
        { pageNum: 1, matchedText: '쉬어 가라고', start: 0, end: 6 },
      ],
    };
    const model = buildConsistencyExportModel({
      entries: [{ group, source: 'consistency' }],
      formatPageLabel,
      isInstanceVisible: alwaysVisible,
      groupVisibilityMode: allVisibleMode,
      visibleInstanceCount: visibleCount,
      literalCriteriaCount: 0,
      literalFindingsCount: 0,
      commonStringCriteriaCount: 0,
      commonStringFindingsCount: 0,
      auxiliaryCriteriaCount: 1,
      auxiliaryFindingsCount: 1,
      totalFindings: 1,
    });
    expect(model.rows).toHaveLength(1);
    expect(model.rows[0].tip).toBe('붙임 허용(제47항)');
  });

  it('④ 행에 용언 + 용언 칸을 넣고 ⑤는 비운다', () => {
    const auxGroup = {
      patternKind: 'auxiliary-verb',
      bonBojoItemId: 'verb-gada',
      groupDisplayLabel: '(아/어) + 가다',
      label: '(아/어) + 가다',
      tip: '',
      instances: [
        {
          pageNum: 1,
          matchedText: '살아가다',
          start: 0,
          end: 4,
          auxPairStatus: '확인',
          auxMainLemma: '살다',
          auxPairLemma: '가다',
        },
      ],
    };
    const unifyGroup = {
      patternKind: 'compound-find',
      label: '시장경제',
      find: '시장경제',
      tip: '',
      instances: [{ pageNum: 2, matchedText: '시장경제', start: 0, end: 4 }],
    };
    const model = buildConsistencyExportModel({
      entries: [
        { group: auxGroup, source: 'consistency' },
        { group: unifyGroup, source: 'consistency' },
      ],
      formatPageLabel,
      isInstanceVisible: alwaysVisible,
      groupVisibilityMode: allVisibleMode,
      visibleInstanceCount: visibleCount,
      literalCriteriaCount: 1,
      literalFindingsCount: 1,
      commonStringCriteriaCount: 0,
      commonStringFindingsCount: 0,
      auxiliaryCriteriaCount: 1,
      auxiliaryFindingsCount: 1,
      totalFindings: 2,
    });
    const auxRow = model.rows.find((r) => r.isAuxiliary);
    const unifyRow = model.rows.find((r) => !r.isAuxiliary);
    expect(auxRow?.verbPairText).toBe('살다 + 가다');
    expect(unifyRow?.verbPairText).toBeUndefined();
  });

  it('buildConsistencyExportModel: 통일형 구분·설명을 채운다', () => {
    const pinned = {
      patternKind: 'compound-find',
      label: '조선시대',
      find: '조선시대',
      tip: '',
      instances: [{ pageNum: 1, matchedText: '조선시대', start: 0, end: 4 }],
    };
    const need = {
      patternKind: 'compound-find',
      label: '조선˅시대',
      find: '조선 시대',
      tip: '',
      instances: [{ pageNum: 2, matchedText: '조선 시대', start: 0, end: 5 }],
    };
    const customRules = [
      {
        id: 'u1',
        enabled: true,
        patternKind: 'compound-find',
        tailWord: '조선시대',
        consistencyUnifyEntry: true,
        consistencyUnifyPinned: true,
      },
      {
        id: 'u2',
        enabled: true,
        patternKind: 'compound-find',
        tailWord: '조선˅시대',
        consistencyUnifyEntry: true,
      },
    ];
    const model = buildConsistencyExportModel({
      entries: [
        { group: pinned, source: 'consistency' },
        { group: need, source: 'consistency' },
      ],
      formatPageLabel,
      isInstanceVisible: alwaysVisible,
      groupVisibilityMode: allVisibleMode,
      visibleInstanceCount: visibleCount,
      literalCriteriaCount: 0,
      literalFindingsCount: 0,
      unifyCriteriaCount: 2,
      unifyFindingsCount: 2,
      commonStringCriteriaCount: 0,
      commonStringFindingsCount: 0,
      auxiliaryCriteriaCount: 0,
      auxiliaryFindingsCount: 0,
      totalFindings: 2,
      customRules,
    });
    expect(model.rows[0].category).toBe('표기 통일');
    expect(model.rows[0].tip).toBe('통일형 📌');
    expect(model.rows[1].category).toBe('표기 통일');
    expect(model.rows[1].tip).toBe('통일 필요 항목');
  });

  it('buildConsistencyExportModel: 표기 통일 추천 시트를 붙인다', () => {
    const recommendGroup = {
      label: '조선 시대',
      find: '조선 시대',
      tip: '문서 내 다수형 「조선시대」와 띄어쓰기가 다른 표기',
      instances: [
        { pageNum: 2, matchedText: '조선 시대', start: 0, end: 5 },
        { pageNum: 5, matchedText: '조선 시대', start: 0, end: 5 },
      ],
    };
    const model = buildConsistencyExportModel({
      entries: [],
      recommendEntries: [{ group: recommendGroup, source: 'consistency' }],
      formatPageLabel,
      isInstanceVisible: alwaysVisible,
      groupVisibilityMode: allVisibleMode,
      visibleInstanceCount: visibleCount,
      literalCriteriaCount: 0,
      literalFindingsCount: 0,
      commonStringCriteriaCount: 0,
      commonStringFindingsCount: 0,
      auxiliaryCriteriaCount: 0,
      auxiliaryFindingsCount: 0,
      totalFindings: 0,
    });
    expect(model.rows).toHaveLength(0);
    expect(model.recommend?.sheetName).toBe('표기 통일 추천');
    expect(model.recommend?.summaryLine).toBe(
      '표기 통일 추천 1항목 전체 발견 2',
    );
    expect(model.recommend?.rows).toHaveLength(2);
    expect(model.recommend?.rows[0].category).toBe('표기 통일');
    expect(model.recommend?.rows[0].label).toBe('조선 시대');
    expect(model.recommend?.rows[0].pageText).toBe('2P');
    expect(model.recommend?.rows[1].pageText).toBe('5P');
  });

  it('buildConsistencyExportModel: 등록 결과와 추천을 같이 담는다', () => {
    const registered = {
      patternKind: 'literal',
      label: '컴퓨터',
      find: '컴퓨터',
      tip: '',
      instances: [{ pageNum: 1, matchedText: '컴퓨터', start: 0, end: 3 }],
    };
    const recommendGroup = {
      label: '세계 경제',
      find: '세계 경제',
      tip: '문서 내 표기',
      instances: [{ pageNum: 3, matchedText: '세계 경제', start: 0, end: 5 }],
    };
    const model = buildConsistencyExportModel({
      entries: [{ group: registered, source: 'consistency' }],
      recommendEntries: [{ group: recommendGroup, source: 'consistency' }],
      formatPageLabel,
      isInstanceVisible: alwaysVisible,
      groupVisibilityMode: allVisibleMode,
      visibleInstanceCount: visibleCount,
      literalCriteriaCount: 1,
      literalFindingsCount: 1,
      commonStringCriteriaCount: 0,
      commonStringFindingsCount: 0,
      auxiliaryCriteriaCount: 0,
      auxiliaryFindingsCount: 0,
      totalFindings: 1,
    });
    expect(model.rows).toHaveLength(1);
    expect(model.recommend?.rows).toHaveLength(1);
  });

  it('buildConsistencyExportModel: 공통 항목은 발견 건별 행으로 푼다', () => {
    const group = {
      patternKind: 'phrase-slot-find',
      label: '@정부',
      tailWord: '@정부',
      find: '…',
      tip: '',
      instances: [
        { pageNum: 10, matchedText: '지방정부', start: 0, end: 4 },
        { pageNum: 11, matchedText: '지방정부', start: 0, end: 4 },
        { pageNum: 3, matchedText: '주정부', start: 0, end: 3 },
        { pageNum: 5, matchedText: '지방정부', start: 0, end: 4 },
        { pageNum: 8, matchedText: '주정부', start: 0, end: 3 },
      ],
    };
    const model = buildConsistencyExportModel({
      entries: [{ group, source: 'consistency' }],
      formatPageLabel,
      isInstanceVisible: alwaysVisible,
      groupVisibilityMode: allVisibleMode,
      visibleInstanceCount: visibleCount,
      literalCriteriaCount: 0,
      literalFindingsCount: 0,
      commonStringCriteriaCount: 1,
      commonStringFindingsCount: 5,
      auxiliaryCriteriaCount: 0,
      auxiliaryFindingsCount: 0,
      totalFindings: 5,
    });
    expect(model.rows).toHaveLength(5);
    expect(model.rows.every((r) => r.category === '공통 항목 찾기')).toBe(true);
    expect(model.rows.filter((r) => r.label === '지방정부')).toHaveLength(3);
    expect(model.rows.filter((r) => r.label === '주정부')).toHaveLength(2);
    expect(model.rows.find((r) => r.label === '지방정부')?.pageText).toMatch(/P/);
  });
});
