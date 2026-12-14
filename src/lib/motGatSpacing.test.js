import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  clearStdictPosIndexCache,
  setStdictPosIndexForTests,
} from './stdictPosIndex.js';
import { findMotGatSpacingHits } from './motGatSpacing.js';

function bySuggested(text) {
  return Object.fromEntries(
    findMotGatSpacingHits(text).map((hit) => [hit.matchedText, hit.suggestedText]),
  );
}

describe('-지 못하다 붙임·명사+같다 띄움 → ①', () => {
  beforeAll(() => {
    setStdictPosIndexForTests(
      JSON.parse(
        readFileSync(
          new URL('../../public/data/stdict-pos-index.json', import.meta.url),
          'utf8',
        ),
      ),
    );
  }, 30_000);

  afterAll(() => {
    clearStdictPosIndexCache();
  });

  it('잊지 못 할·돌아가지 못 하고를 붙인다', () => {
    expect(bySuggested('잊지 못 할 날. 집으로 돌아가지 못 하고 섰다.')).toEqual({
      '잊지 못 할': '잊지 못할',
      '돌아가지 못 하': '돌아가지 못하',
    });
  });

  it('천사같은을 띄운다', () => {
    expect(bySuggested('천사같은 얼굴')).toEqual({ '천사같은': '천사 같은' });
  });

  it('등재어·부사·같이는 두고, 이미 맞은 형태도 둔다', () => {
    expect(
      bySuggested(
        '귀신같은 솜씨, 한결같은 마음, 감쪽같다, 똑같은 말, 너처럼 같이 가자, 잊지 못할 일, 천사 같은 얼굴, 못 해 본 일',
      ),
    ).toEqual({});
  });
});
