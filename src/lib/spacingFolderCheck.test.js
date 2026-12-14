import { describe, expect, it } from 'vitest';
import {
  charRangesOverlap,
  collectSheetLoanwordRanges,
  dedupeSpacingModulesSequential,
  dropCautionOwnedByKeptAdnominalDaero,
  dropCautionOwnedByKeptJosaAttach,
  filterSpacingAgainstSheetAndLoanword,
  mergeSpacingFolderIntoSpellingResults,
} from './spacingFolderCheck.js';

describe('spacingFolderCheck', () => {
  it('charRangesOverlap detects partial overlap', () => {
    expect(charRangesOverlap(0, 5, 4, 8)).toBe(true);
    expect(charRangesOverlap(0, 5, 5, 8)).toBe(false);
  });

  it('collectSheetLoanwordRanges skips caution', () => {
    const ranges = collectSheetLoanwordRanges([
      {
        category: 'caution',
        instances: [{ pageNum: 1, index: 0, matchedText: '주의' }],
      },
      {
        category: 'loanword',
        instances: [{ pageNum: 1, index: 10, matchedText: '외래' }],
      },
      {
        category: 'spelling',
        instances: [{ pageNum: 2, index: 0, matchedText: '맞춤' }],
      },
    ]);
    expect(ranges).toEqual([
      { pageNum: 1, start: 10, end: 12 },
      { pageNum: 2, start: 0, end: 2 },
    ]);
  });

  it('filterSpacingAgainstSheetAndLoanword drops overlapping module hits', () => {
    const spacing = [
      {
        category: 'spacing:numberUnit',
        moduleId: 'digit-unit',
        label: '숫자·단위',
        instances: [
          { pageNum: 1, index: 0, matchedText: 'ABC' },
          { pageNum: 1, index: 10, matchedText: 'XYZ' },
        ],
      },
    ];
    const sheet = [
      {
        category: 'spelling',
        instances: [{ pageNum: 1, index: 1, matchedText: 'B' }],
      },
    ];
    const next = filterSpacingAgainstSheetAndLoanword(spacing, sheet);
    expect(next).toHaveLength(1);
    expect(next[0].instances).toEqual([
      { pageNum: 1, index: 10, matchedText: 'XYZ' },
    ]);
  });

  it('keeps module hit that only overlaps caution', () => {
    const spacing = [
      {
        category: 'spacing:punct',
        moduleId: 'punct',
        instances: [{ pageNum: 1, index: 0, matchedText: '서울시' }],
      },
    ];
    const sheet = [
      {
        category: 'caution',
        instances: [{ pageNum: 1, index: 0, matchedText: '서울' }],
      },
    ];
    const next = filterSpacingAgainstSheetAndLoanword(spacing, sheet);
    expect(next[0].instances).toHaveLength(1);
  });

  it('drops adnominal 것 that overlaps caution uinoun-geot', () => {
    const spacing = [
      {
        category: 'spacing:dependentRieulKka',
        moduleId: 'adnominal-dep',
        instances: [
          {
            pageNum: 1,
            index: 0,
            matchedText: '좋은것',
            suggestedText: '좋은 것',
          },
        ],
      },
    ];
    const sheet = [
      {
        category: 'caution',
        cautionId: 'uinoun-geot',
        instances: [{ pageNum: 1, index: 0, matchedText: '좋은것' }],
      },
    ];
    expect(filterSpacingAgainstSheetAndLoanword(spacing, sheet)).toEqual([]);
  });

  it('keeps adnominal 것 when caution 것 is off', () => {
    const spacing = [
      {
        category: 'spacing:dependentRieulKka',
        moduleId: 'adnominal-dep',
        instances: [
          {
            pageNum: 1,
            index: 0,
            matchedText: '좋은것',
            suggestedText: '좋은 것',
          },
        ],
      },
    ];
    const next = filterSpacingAgainstSheetAndLoanword(spacing, []);
    expect(next[0].instances).toHaveLength(1);
  });

  it('drops adnominal 만큼 that overlaps caution josa-uinoun-mankum', () => {
    const spacing = [
      {
        category: 'spacing:dependentRieulKka',
        moduleId: 'adnominal-dep',
        instances: [
          {
            pageNum: 1,
            index: 0,
            matchedText: '잊을만큼',
            suggestedText: '잊을 만큼',
          },
        ],
      },
    ];
    const sheet = [
      {
        category: 'caution',
        cautionId: 'josa-uinoun-mankum',
        instances: [{ pageNum: 1, index: 0, matchedText: '잊을만큼' }],
      },
    ];
    expect(filterSpacingAgainstSheetAndLoanword(spacing, sheet)).toEqual([]);
  });

  it('keeps adnominal 만큼 when caution 만큼 is off', () => {
    const spacing = [
      {
        category: 'spacing:dependentRieulKka',
        moduleId: 'adnominal-dep',
        instances: [
          {
            pageNum: 1,
            index: 0,
            matchedText: '잊을만큼',
            suggestedText: '잊을 만큼',
          },
        ],
      },
    ];
    const next = filterSpacingAgainstSheetAndLoanword(spacing, []);
    expect(next[0].instances).toHaveLength(1);
  });

  it('drops adnominal 뿐 that overlaps caution josa-uinoun-ppun', () => {
    const spacing = [
      {
        category: 'spacing:dependentRieulKka',
        moduleId: 'adnominal-dep',
        instances: [
          {
            pageNum: 1,
            index: 0,
            matchedText: '갈뿐',
            suggestedText: '갈 뿐',
          },
        ],
      },
    ];
    const sheet = [
      {
        category: 'caution',
        cautionId: 'josa-uinoun-ppun',
        instances: [{ pageNum: 1, index: 0, matchedText: '갈뿐' }],
      },
    ];
    expect(filterSpacingAgainstSheetAndLoanword(spacing, sheet)).toEqual([]);
  });

  it('keeps adnominal 대로 even if caution josa-uinoun-daero overlaps', () => {
    const spacing = [
      {
        category: 'spacing:dependentRieulKka',
        moduleId: 'adnominal-dep',
        instances: [
          {
            pageNum: 1,
            index: 0,
            matchedText: '원하는대로',
            suggestedText: '원하는 대로',
          },
        ],
      },
    ];
    const sheet = [
      {
        category: 'caution',
        cautionId: 'josa-uinoun-daero',
        instances: [{ pageNum: 1, index: 0, matchedText: '원하는대로' }],
      },
    ];
    const next = filterSpacingAgainstSheetAndLoanword(spacing, sheet);
    expect(next[0].instances).toHaveLength(1);
    expect(next[0].instances[0].matchedText).toBe('원하는대로');
  });

  it('dropCautionOwnedByKeptAdnominalDaero: 관형형+대로는 ③을 빼고 체언 띄움 대로는 남긴다', () => {
    const spacing = [
      {
        moduleId: 'adnominal-dep',
        instances: [
          {
            pageNum: 1,
            index: 0,
            matchedText: '원하는대로',
            suggestedText: '원하는 대로',
          },
        ],
      },
    ];
    const sheet = [
      {
        category: 'caution',
        cautionId: 'josa-uinoun-daero',
        instances: [
          { pageNum: 1, index: 0, matchedText: '원하는대로' },
          { pageNum: 2, index: 4, matchedText: '법 대로' },
        ],
      },
      {
        category: 'caution',
        cautionId: 'josa-uinoun-ppun',
        instances: [{ pageNum: 1, index: 0, matchedText: '갈뿐' }],
      },
    ];
    const next = dropCautionOwnedByKeptAdnominalDaero(sheet, spacing);
    expect(next).toHaveLength(2);
    const daero = next.find((g) => g.cautionId === 'josa-uinoun-daero');
    expect(daero.instances).toEqual([
      { pageNum: 2, index: 4, matchedText: '법 대로' },
    ]);
    expect(next.find((g) => g.cautionId === 'josa-uinoun-ppun').instances).toHaveLength(
      1,
    );
  });

  it('dropCautionOwnedByKeptJosaAttach: ①이 잡은 투성이는 ③을 빼고 밖에는 남긴다', () => {
    const spacing = [
      {
        moduleId: 'josa-attach',
        instances: [
          {
            pageNum: 1,
            index: 0,
            matchedText: '일 투성이',
            suggestedText: '일투성이',
          },
        ],
      },
    ];
    const sheet = [
      {
        category: 'caution',
        cautionId: 'jubsa-attach-tuseongi',
        instances: [
          { pageNum: 1, index: 2, matchedText: '투성이' },
          { pageNum: 2, index: 0, matchedText: '흙 투성이' },
        ],
      },
      {
        category: 'caution',
        cautionId: 'josa-attach-bakke',
        instances: [{ pageNum: 1, index: 0, matchedText: '밥 밖에' }],
      },
    ];
    const next = dropCautionOwnedByKeptJosaAttach(sheet, spacing);
    const tuseongi = next.find((g) => g.cautionId === 'jubsa-attach-tuseongi');
    expect(tuseongi.instances).toEqual([
      { pageNum: 2, index: 0, matchedText: '흙 투성이' },
    ]);
    expect(
      next.find((g) => g.cautionId === 'josa-attach-bakke').instances,
    ).toHaveLength(1);
  });

  it('drops adnominal 때 that overlaps caution noun-ttae', () => {
    const spacing = [
      {
        category: 'spacing:dependentRieulKka',
        moduleId: 'adnominal-dep',
        instances: [
          {
            pageNum: 1,
            index: 0,
            matchedText: '갈때',
            suggestedText: '갈 때',
          },
        ],
      },
    ];
    const sheet = [
      {
        category: 'caution',
        cautionId: 'noun-ttae',
        instances: [{ pageNum: 1, index: 0, matchedText: '갈때' }],
      },
    ];
    expect(filterSpacingAgainstSheetAndLoanword(spacing, sheet)).toEqual([]);
  });

  it('keeps adnominal 수 even if caution 것 is on another span', () => {
    const spacing = [
      {
        category: 'spacing:dependentRieulKka',
        moduleId: 'adnominal-dep',
        instances: [
          {
            pageNum: 1,
            index: 0,
            matchedText: '있을수',
            suggestedText: '있을 수',
          },
        ],
      },
    ];
    const sheet = [
      {
        category: 'caution',
        cautionId: 'uinoun-geot',
        instances: [{ pageNum: 1, index: 10, matchedText: '좋은것' }],
      },
    ];
    const next = filterSpacingAgainstSheetAndLoanword(spacing, sheet);
    expect(next[0].instances).toHaveLength(1);
  });

  it('drops module hit overlapping loanword', () => {
    const spacing = [
      {
        category: 'spacing:numberUnit',
        moduleId: 'digit-unit',
        instances: [{ pageNum: 1, index: 0, matchedText: '10kg' }],
      },
    ];
    const sheet = [
      {
        category: 'loanword',
        instances: [{ pageNum: 1, index: 2, matchedText: 'kg' }],
      },
    ];
    expect(filterSpacingAgainstSheetAndLoanword(spacing, sheet)).toEqual([]);
  });

  it('dedupe sequential: A∩B, B∩C, A∩C=∅ keeps A and C (synthetic)', () => {
    const enabled = {
      numberUnit: true,
      dependentRieulKka: true,
    };
    // numberUnit first module numeral, then dependent first adnominal-dep, then n-ji
    const groups = [
      {
        category: 'spacing:numberUnit',
        moduleId: 'numeral',
        label: 'A',
        instances: [{ pageNum: 1, index: 0, matchedText: 'AAAA' }],
      },
      {
        category: 'spacing:dependentRieulKka',
        moduleId: 'adnominal-dep',
        label: 'B',
        instances: [{ pageNum: 1, index: 2, matchedText: 'AABB' }],
      },
      {
        category: 'spacing:dependentRieulKka',
        moduleId: 'n-ji',
        label: 'C',
        instances: [{ pageNum: 1, index: 4, matchedText: 'BBCC' }],
      },
    ];
    const next = dedupeSpacingModulesSequential(groups, enabled);
    expect(next.map((g) => g.label)).toEqual(['A', 'C']);
  });

  it('sheet filter before module dedupe: A∩sheet, B∩A only → B remains', () => {
    const enabled = {
      numberUnit: true,
      dependentRieulKka: true,
    };
    const spacing = [
      {
        category: 'spacing:numberUnit',
        moduleId: 'numeral',
        label: 'A',
        instances: [{ pageNum: 1, index: 0, matchedText: 'AAAA' }],
      },
      {
        category: 'spacing:dependentRieulKka',
        moduleId: 'adnominal-dep',
        label: 'B',
        instances: [{ pageNum: 1, index: 2, matchedText: 'AABB' }],
      },
    ];
    const sheet = [
      {
        category: 'spelling',
        instances: [{ pageNum: 1, index: 0, matchedText: 'AA' }],
      },
    ];
    const afterSheet = filterSpacingAgainstSheetAndLoanword(spacing, sheet);
    const next = dedupeSpacingModulesSequential(afterSheet, enabled);
    expect(next.map((g) => g.label)).toEqual(['B']);
  });

  it('띄어쓰기 폴더는 기본 켠 칸이 있으면 모듈을 돌린다', () => {
    const groups = mergeSpacingFolderIntoSpellingResults(
      [{ pageNum: 1, text: '할까보다' }],
      [],
      { nonAeoAux: false },
    );
    expect(groups.length).toBeGreaterThan(0);
  });

  it('merge collects rieul-kka hit when dependent bundle on', () => {
    const groups = mergeSpacingFolderIntoSpellingResults(
      [{ pageNum: 1, text: '할까보다 내일' }],
      [],
      { dependentRieulKka: true },
    );
    expect(groups.length).toBeGreaterThan(0);
    expect(groups[0].category).toBe('spacing:dependentRieulKka');
    expect(groups[0].moduleId).toBe('rieul-kka');
    // 결과 카드 설명 = 모듈 팁 (고정 문구 아님)
    expect(groups[0].tip).toContain('-ㄹ까 보다');
    expect(groups[0].instances[0].moduleId).toBe('rieul-kka');
  });
});
