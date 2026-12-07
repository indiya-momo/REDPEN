import { readFileSync } from 'node:fs'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import {
  clearStdictPosIndexCache,
  setStdictPosIndexForTests,
  stdictPosIndexBareKeyCount,
} from './stdictPosIndex.js'
import {
  buildUnlistedCompoundNounCautionGroups,
  findUnlistedCompoundNounCautionHits,
  pickUnlistedCompoundSplit,
  suggestUnlistedCompoundSplit,
} from './unlistedCompoundNounCaution.js'

describe('unlistedCompoundNounCaution', () => {
  beforeAll(() => {
    const posIndexData = JSON.parse(
      readFileSync(
        new URL('../../public/data/stdict-pos-index.json', import.meta.url),
        'utf8',
      ),
    )
    setStdictPosIndexForTests(posIndexData)
    expect(stdictPosIndexBareKeyCount()).toBeGreaterThan(1000)
  }, 30_000)

  afterAll(() => {
    clearStdictPosIndexCache()
  })

  it('취침의식·노리개젖꼭지 → 띄움 검토', () => {
    expect(pickUnlistedCompoundSplit('취침의식')).toEqual({
      left: '취침',
      right: '의식',
    })
    expect(suggestUnlistedCompoundSplit('노리개젖꼭지')).toEqual(
      expect.objectContaining({
        matchedText: '노리개젖꼭지',
        suggestedText: '노리개 젖꼭지',
      }),
    )
    expect(findUnlistedCompoundNounCautionHits('취침의식을 한다')).toEqual([
      expect.objectContaining({
        matchedText: '취침의식을',
        suggestedText: '취침 의식을',
      }),
    ])
  })

  it('등재 합성어·짧은 조각·조사 붙은 등재어는 안 건다', () => {
    expect(pickUnlistedCompoundSplit('놀이기구')).toBeNull()
    expect(pickUnlistedCompoundSplit('아기방')).toBeNull()
    expect(suggestUnlistedCompoundSplit('의식')).toBeNull()
    expect(suggestUnlistedCompoundSplit('장난감에')).toBeNull()
    expect(suggestUnlistedCompoundSplit('부모들이')).toBeNull()
  })

  it('카드 라벨은 띄움·붙임 두 후보(전문용어 붙임 유지 포함)', () => {
    const pages = [
      { pageNum: 1, text: '취침의식 취침의식 취침의식 취침의식' },
    ]
    const groups = buildUnlistedCompoundNounCautionGroups(pages)
    expect(groups).toHaveLength(1)
    expect(groups[0].label).toBe('취침 의식, 취침의식')
    expect(groups[0].replace).toBe('(검토)')
  })
})
