import { describe, expect, it } from 'vitest';
import {
  hangulOnlyKey,
  omitCautionGroupsOverlappingUnify,
} from './omitUnlistedCautionUnifyOverlap.js';

const UNLISTED = {
  category: 'caution',
  unlistedCompoundNoun: true,
  dividerGroup: 'unlisted-compound',
  cautionId: 'unlisted-compound-noun-caution:박물관 연구',
  find: '박물관 연구',
  cautionStems: ['박물관 연구', '박물관연구'],
};

const CAUTION = {
  category: 'caution',
  find: '한 번',
  cautionStems: ['한 번', '한번'],
  label: '한 번, 한번',
};

describe('hangulOnlyKey', () => {
  it('한글만 남긴다', () => {
    expect(hangulOnlyKey('박물관 연구')).toBe('박물관연구');
    expect(hangulOnlyKey('박물관연구.')).toBe('박물관연구');
  });
});

describe('omitCautionGroupsOverlappingUnify', () => {
  it('⑤를 안 돌렸으면 ③을 그대로 둔다', () => {
    const groups = [UNLISTED, CAUTION, { find: '띄어쓰기' }];
    expect(
      omitCautionGroupsOverlappingUnify(groups, [
        { variants: ['박물관 연구', '한 번'] },
      ]),
    ).toEqual(groups);
  });

  it('⑤ 세트와 한글만 같으면 편집자 검토만 빼고 ⑤에 둔다', () => {
    const other = { category: 'builtin', find: '띄어쓰기' };
    const keptCaution = {
      ...CAUTION,
      find: '별도 말',
      cautionStems: ['별도 말'],
      label: '별도 말',
    };
    const out = omitCautionGroupsOverlappingUnify(
      [UNLISTED, CAUTION, keptCaution, other],
      [
        { variants: ['박물관연구', '박물관 연구'] },
        { variants: ['한번', '한 번'] },
      ],
      { unifyRan: true },
    );
    expect(out).toEqual([keptCaution, other]);
  });

  it('⑤를 돌렸으면 미등재 복합명사 이분 카드는 세트가 비어도 ③에서 뺀다', () => {
    const groups = [UNLISTED, CAUTION];
    expect(
      omitCautionGroupsOverlappingUnify(groups, [], { unifyRan: true }),
    ).toEqual([CAUTION]);
  });
});
