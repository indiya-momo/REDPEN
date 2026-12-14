import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  clearStdictPosIndexCache,
  setStdictPosIndexForTests,
  stdictPosIndexBareKeyCount,
} from './stdictPosIndex.js';
import {
  findJosaAttachSpacingHits,
} from './josaAttachSpacing.js';
import { mergeSpacingFolderIntoSpellingResults } from './spacingFolderCheck.js';

function bySuggested(text) {
  return Object.fromEntries(
    findJosaAttachSpacingHits(text).map((hit) => [
      hit.matchedText,
      hit.suggestedText,
    ]),
  );
}

describe('붙여 쓰는 경우 → ① 띄어쓰기', () => {
  beforeAll(() => {
    const posIndexData = JSON.parse(
      readFileSync(
        new URL('../../public/data/stdict-pos-index.json', import.meta.url),
        'utf8',
      ),
    );
    setStdictPosIndexForTests(posIndexData);
    expect(stdictPosIndexBareKeyCount()).toBeGreaterThan(1000);
  }, 30_000);

  afterAll(() => {
    clearStdictPosIndexCache();
  });

  it('일 투성이·말은 커녕·열 가량·꽃 처럼·학교 에서부터를 붙인다', () => {
    expect(bySuggested('방이 일 투성이였다.')).toEqual({
      '일 투성이': '일투성이',
    });
    expect(bySuggested('말은 커녕 듣지도 못했다.')).toEqual({
      '말은 커녕': '말은커녕',
    });
    expect(bySuggested('열 가량 모였다.')).toEqual({
      '열 가량': '열가량',
    });
    expect(bySuggested('일주일 쯤 걸렸다.')).toEqual({
      '일주일 쯤': '일주일쯤',
    });
    expect(bySuggested('꽃 처럼 피었다.')).toEqual({
      '꽃 처럼': '꽃처럼',
    });
    expect(bySuggested('학교 에서부터 걸어왔다.')).toEqual({
      '학교 에서부터': '학교에서부터',
    });
  });

  it('붙여 쓴 정상형은 잡지 않는다', () => {
    expect(findJosaAttachSpacingHits('방이 일투성이였다.')).toEqual([]);
    expect(findJosaAttachSpacingHits('말은커녕 듣지도 못했다.')).toEqual([]);
    expect(findJosaAttachSpacingHits('열가량 모였다.')).toEqual([]);
    expect(findJosaAttachSpacingHits('일주일쯤 걸렸다.')).toEqual([]);
    expect(findJosaAttachSpacingHits('꽃처럼 피었다.')).toEqual([]);
    expect(findJosaAttachSpacingHits('학교에서부터 걸어왔다.')).toEqual([]);
  });

  it('밥 밖에는 올리지 않고, 앞말이 명사가 아니면 내지 않는다', () => {
    expect(findJosaAttachSpacingHits('밥 밖에 없었다.')).toEqual([]);
    expect(findJosaAttachSpacingHits('꽤 투성이였다.')).toEqual([]);
    expect(findJosaAttachSpacingHits('갔다 처럼 보였다.')).toEqual([]);
  });

  it('띄어쓰기 폴더에 켜면 ① 카드로 붙는다', () => {
    const pages = [{ pageNum: 1, text: '방이 일 투성이였다.' }];
    const enabled = {
      josaAttach: true,
      numberUnit: false,
      dependentRieulKka: false,
      punct: false,
      punctShape: false,
      punctPair: false,
      nonAeoAux: false,
      unlistedNounNoun: false,
    };
    const groups = mergeSpacingFolderIntoSpellingResults(pages, [], enabled);
    expect(groups).toHaveLength(1);
    expect(groups[0].category).toBe('spacing:josaAttach');
    expect(groups[0].moduleId).toBe('josa-attach');
    expect(groups[0].instances[0]).toMatchObject({
      matchedText: '일 투성이',
      suggestedText: '일투성이',
    });
  });
});
