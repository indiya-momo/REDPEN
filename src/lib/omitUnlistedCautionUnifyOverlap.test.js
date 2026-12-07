import { describe, expect, it } from 'vitest';
import {
  hangulOnlyKey,
  omitUnlistedCautionGroupsOverlappingUnify,
} from './omitUnlistedCautionUnifyOverlap.js';

const UNLISTED = {
  unlistedCompoundNoun: true,
  dividerGroup: 'unlisted-compound',
  cautionId: 'unlisted-compound-noun-caution:박물관 연구',
  find: '박물관 연구',
  cautionStems: ['박물관 연구', '박물관연구'],
};

describe('hangulOnlyKey', () => {
  it('한글만 남긴다', () => {
    expect(hangulOnlyKey('박물관 연구')).toBe('박물관연구');
    expect(hangulOnlyKey('박물관연구.')).toBe('박물관연구');
  });
});

describe('omitUnlistedCautionGroupsOverlappingUnify', () => {
  it('⑤를 안 돌렸으면 ③을 그대로 둔다', () => {
    const groups = [UNLISTED, { find: '띄어쓰기' }];
    expect(
      omitUnlistedCautionGroupsOverlappingUnify(groups, [
        { variants: ['박물관 연구', '박물관연구'] },
      ]),
    ).toEqual(groups);
  });

  it('⑤ 세트와 한글만 같으면 ③ 명사+명사만 뺀다', () => {
    const other = { find: '띄어쓰기', rule: 'builtin' };
    const keptUnlisted = {
      ...UNLISTED,
      find: '별도 말',
      cautionStems: ['별도 말', '별도말'],
      cautionId: 'unlisted-compound-noun-caution:별도 말',
    };
    const out = omitUnlistedCautionGroupsOverlappingUnify(
      [UNLISTED, keptUnlisted, other],
      [{ variants: ['박물관연구', '박물관 연구'] }],
      { unifyRan: true },
    );
    expect(out).toEqual([keptUnlisted, other]);
  });

  it('⑤ 세트가 비면 ③을 그대로 둔다', () => {
    const groups = [UNLISTED];
    expect(
      omitUnlistedCautionGroupsOverlappingUnify(groups, [], { unifyRan: true }),
    ).toEqual(groups);
  });
});
