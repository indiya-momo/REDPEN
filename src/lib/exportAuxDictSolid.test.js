import { describe, expect, it } from 'vitest';
import { auxDictSolidExportFields } from './exportResults.js';

const DICT = (lemma) => `『표준국어대사전』 「${lemma}」 등재`;

describe('④ 엑셀 합성어 칸', () => {
  it('붙여 쓴 등재 합성어는 표제어를 쓰고 수정안은 비운다', () => {
    expect(
      auxDictSolidExportFields({
        matchedText: '태어난',
        auxDictSolid: true,
        tip: DICT('태어나다'),
      }),
    ).toEqual({
      lemma: '태어나다',
      tip: `합성어(붙여 씀) · ${DICT('태어나다')}`,
      suggested: '',
    });
  });

  it('띄어 쓴 등재 합성어는 붙인 꼴을 수정안으로 낸다', () => {
    const f = auxDictSolidExportFields({
      matchedText: '내버려 두라',
      suggestedText: '내버려두라',
      tip: DICT('내버려두다'),
    });
    expect(f.lemma).toBe('내버려두다');
    expect(f.suggested).toBe('내버려두라');
    expect(f.tip).toContain('합성어일 수 있음(띄어 씀)');
  });

  it('해보다는 뜻 확인 표시만 하고 수정안은 비운다', () => {
    const f = auxDictSolidExportFields({
      matchedText: '해 보면',
      suggestedText: '해보면',
      tip: DICT('해보다'),
    });
    expect(f.suggested).toBe('');
    expect(f.tip).toContain('뜻 확인');
  });

  it('합성어가 아니면 null', () => {
    expect(
      auxDictSolidExportFields({ matchedText: '안아 주고', suggestedText: '' }),
    ).toBeNull();
  });
});
