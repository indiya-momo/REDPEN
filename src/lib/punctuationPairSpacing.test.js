import { describe, expect, it } from 'vitest';
import { findPunctPairBookHits, findPunctShapeBookHits } from './punctuationPairSpacing.js';
import { collectSpacingFolderGroups } from './spacingFolderCheck.js';

describe('짝 맞춤 기호 → 띄어쓰기 결과 모양', () => {
  it('모양 오류 카드는 쪽 번호·위치·기호로 나온다 (자동 수정 없음)', () => {
    const hits = findPunctShapeBookHits([{ pageNum: 7, text: '’여기’에서 말했다.' }]);
    expect(hits).toEqual([{ pageNum: 7, index: 0, matchedText: '’', suggestedText: '' }]);
  });

  it('짝 없는 열림은 짝 맞춤 쪽에만 들어가고 모양 쪽에는 들어가지 않는다', () => {
    const pages = [{ pageNum: 3, text: '가 “나다 말' }];
    const pair = findPunctPairBookHits(pages);
    const shape = findPunctShapeBookHits(pages);
    expect(pair).toEqual([{ pageNum: 3, index: 2, matchedText: '“', suggestedText: '' }]);
    expect(shape).toEqual([]);
  });

  it('쪽 번호가 없는 페이지는 건너뛴다', () => {
    expect(findPunctShapeBookHits([{ text: '’여기’' }])).toEqual([]);
  });

  it('collectSpacingFolderGroups에서 기호 모양 칸을 켜면 그 모듈 그룹이 나온다', () => {
    const pages = [{ pageNum: 7, text: '’여기’에서 말했다.' }];
    const groups = collectSpacingFolderGroups(pages, { punctShape: true });
    const shapeGroup = groups.find((g) => g.moduleId === 'punct-shape');
    expect(shapeGroup).toBeTruthy();
    expect(shapeGroup.instances[0]).toMatchObject({ pageNum: 7, index: 0, matchedText: '’' });
  });

  it('기호 모양·짝 맞춤은 기본 꺼져서 칸을 켜기 전에는 그룹이 없다', () => {
    const pages = [{ pageNum: 7, text: '’여기’에서 말했다.' }];
    const groups = collectSpacingFolderGroups(pages, { punct: true });
    expect(groups.some((g) => g.moduleId === 'punct-shape' || g.moduleId === 'punct-pair')).toBe(false);
  });
});
