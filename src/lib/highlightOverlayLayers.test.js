import { describe, expect, it } from 'vitest';
import {
  applyHighlightOverlayLayers,
  expandHighlightOverlayLayers,
  filterPickedHighlightLayers,
  formatOverlayAsReplace,
  highlightToManualEditPayload,
  isDictLinkableHighlight,
  spellingSuggestedReplace,
  overlayDictLookupWord,
  stripListGrammarHyphen,
  resolveOverlayChoiceLayers,
  tipDictLinkWord,
  splitOverlayForms,
} from './highlightOverlayLayers.js';

describe('isDictLinkableHighlight', () => {
  it('맞춤법 탭 결과 카드와 같은 범위에만 사전 링크를 붙인다', () => {
    expect(isDictLinkableHighlight('spelling', 'spelling')).toBe(true);
    expect(isDictLinkableHighlight('spelling', 'spacing-folder')).toBe(false);
    expect(isDictLinkableHighlight('spelling', 'spacing:latinAcronymJosa')).toBe(
      false,
    );
    expect(isDictLinkableHighlight('spelling', 'caution')).toBe(false);
    expect(isDictLinkableHighlight('spelling', 'loanword')).toBe(false);
    expect(isDictLinkableHighlight('spelling', 'manual')).toBe(false);
    expect(isDictLinkableHighlight('consistency', 'consistency')).toBe(false);
    expect(isDictLinkableHighlight('consistency', 'custom')).toBe(false);
  });
});

describe('splitOverlayForms', () => {
  it('쉼표로 고칠 말 둘을 나눈다', () => {
    expect(splitOverlayForms('한 번, 한번')).toEqual(['한 번', '한번']);
    expect(splitOverlayForms('그렇다, 그했다')).toEqual(['그렇다', '그했다']);
  });

  it('이미 →수정형이면 나누지 않는다', () => {
    expect(splitOverlayForms('→ 맞혀')).toEqual(['→ 맞혀']);
    expect(splitOverlayForms('→가⁀닿')).toEqual(['→가⁀닿']);
  });

  it('띄움·붙임 두 형태를 나눈다', () => {
    expect(splitOverlayForms('∨뿐 ⁀뿐')).toEqual(['∨뿐', '⁀뿐']);
  });
});

describe('overlayDictLookupWord', () => {
  it('고칠 말이 하나면 suggestedText를 쓴다', () => {
    expect(overlayDictLookupWord('→우는소리', '우는소리')).toBe('우는소리');
    expect(overlayDictLookupWord('한∨번', '한 번')).toBe('한 번');
  });

  it('쉼표 후보면 지금 보이는 오버레이 글자를 쓴다', () => {
    expect(overlayDictLookupWord('가늘다', '얇다, 가늘다')).toBe('가늘다');
  });
});

describe('tipDictLinkWord', () => {
  it('고칠 말이 있으면 그 말을 쓴다', () => {
    expect(
      tipDictLinkWord({
        overlayReplace: '→큰소리',
        suggestedText: '큰소리',
        matchedText: '큰 소리',
      }),
    ).toBe('큰소리');
  });

  it('고칠 말이 없으면 찾은 말의 공백을 붙여 사전 표제어로 쓴다', () => {
    expect(tipDictLinkWord({ matchedText: '큰 소리' })).toBe('큰소리');
  });
});

describe('expandHighlightOverlayLayers', () => {
  it('하이라이트는 하나, 그 위 레이어만 →수정형 둘', () => {
    const rows = expandHighlightOverlayLayers({
      id: '15-10-한번',
      start: 10,
      end: 12,
      overlayReplace: '한 번, 한번',
      matchedText: '한번',
    });
    expect(rows).toHaveLength(1);
    expect(rows[0].id).toBe('15-10-한번');
    expect(rows[0].overlayLayers).toHaveLength(2);
    expect(rows[0].overlayLayers[0].overlayLabel).toBe('한\u2228번');
    expect(rows[0].overlayLayers[0].overlayForm).toBe('한 번');
    expect(rows[0].overlayLayers[0].overlayReplace).toBe('→ 한\u2228번');
    expect(rows[0].overlayLayers[1].overlayReplace).toBe('→ 한번');
    expect(rows[0].overlayLayers[0].id).toBe('15-10-한번#0');
  });

  it('수정형 하나는 그대로', () => {
    const rows = expandHighlightOverlayLayers({
      id: '1-0-맞춰',
      overlayReplace: '→ 맞혀',
    });
    expect(rows).toHaveLength(1);
    expect(rows[0].overlayReplace).toBe('→ 맞혀');
    expect(rows[0].overlayLayers).toBeUndefined();
    expect(formatOverlayAsReplace('맞혀')).toBe('→ 맞혀');
  });
});

describe('applyHighlightOverlayLayers', () => {
  it('목록에서 하나를 고르면 겹친 다른 발견은 숨긴다', () => {
    const next = applyHighlightOverlayLayers([
      { id: 'a', start: 0, end: 2, primary: false, overlayReplace: '→ 가' },
      { id: 'b', start: 0, end: 2, primary: true, overlayReplace: '→ 나' },
    ]);
    expect(next).toHaveLength(1);
    expect(next[0].id).toBe('b');
  });

  it('두 형태도 하이라이트는 하나다', () => {
    const next = applyHighlightOverlayLayers([
      { id: 'p', start: 4, end: 6, overlayReplace: '한 번, 한번' },
    ]);
    expect(next).toHaveLength(1);
    expect(next[0].overlayLayers).toHaveLength(2);
  });

  it('검수에서 고른 primary와 수정 리스트가 겹치면 취소선 오버레이를 남긴다', () => {
    const next = applyHighlightOverlayLayers([
      {
        id: 'spelling',
        start: 10,
        end: 12,
        primary: true,
        overlayReplace: null,
        editPayload: { category: 'spelling' },
      },
      {
        id: 'manual',
        start: 10,
        end: 12,
        primary: false,
        overlayReplace: '→ 배 속',
        strikeReplace: true,
        category: 'manual',
        editPayload: { category: 'manual', suggestedText: '배 속' },
      },
    ]);
    expect(next).toHaveLength(1);
    expect(next[0].strikeReplace).toBe(true);
    expect(next[0].overlayReplace).toBe('→ 배 속');
    expect(next[0].editPayload.category).toBe('manual');
    expect(next[0].overlayLayers).toBeUndefined();
  });

  it('맞춤법 후보 레이어가 수정 리스트 교체 오버레이를 덮지 않는다', () => {
    const next = applyHighlightOverlayLayers([
      {
        id: 'spelling',
        start: 10,
        end: 12,
        primary: true,
        overlayChoiceSource: '배 속, 뱃속',
        overlayLayers: [
          { id: 'spelling#0', overlayReplace: '→ 배\u2228속' },
          { id: 'spelling#1', overlayReplace: '→ 뱃속' },
        ],
        editPayload: { category: 'spelling' },
      },
      {
        id: 'manual',
        start: 10,
        end: 12,
        overlayReplace: '→ 배 속',
        strikeReplace: true,
        category: 'manual',
        matchedText: '뱃속',
        editPayload: { category: 'manual', suggestedText: '배 속' },
      },
    ]);
    expect(next).toHaveLength(1);
    expect(next[0].overlayReplace).toBe('→ 배 속');
    expect(next[0].overlayLayers).toBeUndefined();
    expect(next[0].strikeReplace).toBe(true);
  });

  it('붙임 교체형은 취소선을 강제하지 않는다', () => {
    const next = applyHighlightOverlayLayers([
      {
        id: 'spelling',
        start: 0,
        end: 4,
        primary: true,
        overlayReplace: '→머지\u2040않',
      },
      {
        id: 'manual',
        start: 0,
        end: 4,
        overlayReplace: '→머지\u2040않',
        category: 'manual',
        editPayload: { category: 'manual', suggestedText: '머지않' },
      },
    ]);
    expect(next).toHaveLength(1);
    expect(next[0].strikeReplace).toBeFalsy();
    expect(next[0].overlayReplace).toBe('→머지\u2040않');
  });
});

describe('resolveOverlayChoiceLayers', () => {
  it('overlayChoiceSource만 있어도 얇다·가늘다 둘을 만든다', () => {
    const layers = resolveOverlayChoiceLayers({
      id: 'yalda',
      overlayChoiceSource: '얇다, 가늘다',
    });
    expect(layers).toHaveLength(2);
    expect(layers.map((l) => l.overlayForm)).toEqual(['얇다', '가늘다']);
    expect(layers[1].overlayReplace).toBe('→ 가늘다');
  });
});

describe('filterPickedHighlightLayers', () => {
  it('고른 레이어만 남기고 하이라이트는 유지한다', () => {
    const rows = expandHighlightOverlayLayers({
      id: 'p',
      start: 4,
      end: 6,
      overlayReplace: '한 번, 한번',
    });
    const next = filterPickedHighlightLayers(rows, rows[0].overlayLayers[1].id);
    expect(next).toHaveLength(1);
    expect(next[0].id).toBe('p');
    expect(next[0].overlayReplace).toBe('→ 한번');
    expect(next[0].overlayLayers).toBeUndefined();
  });

  it('다른 항목을 골라도 이미 고른 레이어는 하나인 채로 둔다', () => {
    const once = expandHighlightOverlayLayers({
      id: 'p',
      start: 4,
      end: 6,
      overlayReplace: '한 번, 한번',
    });
    const twice = expandHighlightOverlayLayers({
      id: 'q',
      start: 20,
      end: 22,
      overlayReplace: '그렇다, 그했다',
    });
    const picked = {
      p: once[0].overlayLayers[1].id,
    };
    const next = filterPickedHighlightLayers([...once, ...twice], picked);
    expect(next[0].overlayReplace).toBe('→ 한번');
    expect(next[0].overlayLayers).toBeUndefined();
    expect(next[1].overlayLayers).toHaveLength(2);
  });

  it('수정 리스트 글자 교체는 고른 맞춤법 레이어로 덮지 않는다', () => {
    const next = filterPickedHighlightLayers(
      [
        {
          id: 'manual',
          overlayReplace: '→ 배 속',
          overlayLayers: [
            {
              id: 'spelling#0',
              overlayReplace: '→ 배\u2228속',
            },
          ],
          strikeReplace: true,
          category: 'manual',
          editPayload: { category: 'manual', suggestedText: '배 속' },
        },
      ],
      { manual: 'spelling#0' },
    );
    expect(next[0].overlayReplace).toBe('→ 배 속');
  });
});

describe('highlightToManualEditPayload', () => {
  const page = { pageNum: 4, text: '마음가는 길', visualText: '마음가는 길' };

  it('원본은 하이라이트 상자 글자다', () => {
    const payload = highlightToManualEditPayload(
      {
        start: 2,
        end: 4,
        overlayReplace: '얇다, 가늘다',
        editPayload: {
          pageNum: 4,
          index: 2,
          matchedText: '가는',
          suggestedText: '가늘다',
          tip: '굵기',
        },
      },
      page,
      { overlayForm: '가늘다' },
    );
    expect(payload).toMatchObject({
      pageNum: 4,
      start: 2,
      end: 4,
      matchedText: '가는',
      replace: '가늘다',
      tip: '',
      fromHighlight: true,
    });
  });

  it('맞춤법 하이라이트는 ① 칸 id를 붙인다', () => {
    const payload = highlightToManualEditPayload(
      {
        start: 0,
        end: 3,
        category: 'spelling',
        editPayload: {
          pageNum: 4,
          index: 0,
          matchedText: '마음가',
          suggestedText: '마음 가',
          category: 'spelling',
        },
      },
      page,
    );
    expect(payload.checkId).toBe('spelling');
  });

  it('맞춤법 한 수정형은 제안 꼴을 넣고 메모는 비운다', () => {
    const payload = highlightToManualEditPayload(
      {
        start: 0,
        end: 3,
        overlayReplace: '→ 마음∨가',
        tip: '자동 팁',
        editPayload: {
          pageNum: 4,
          index: 0,
          matchedText: '마음가',
          suggestedText: '마음 가',
          tip: '자동 팁',
        },
      },
      page,
      { overlayReplace: '→ 마음∨가' },
    );
    expect(payload.matchedText).toBe('마음가');
    expect(payload.replace).toBe('마음 가');
    expect(payload.tip).toBe('');
  });

  it('붙여 쓴 수정형 머지않을 리스트 기본값으로 넣는다', () => {
    const pageWithSpace = {
      pageNum: 1,
      text: '머지 않아 완치',
      visualText: '머지 않아 완치',
    };
    const payload = highlightToManualEditPayload(
      {
        start: 0,
        end: 4,
        overlayReplace: '→머지\u2040않',
        editPayload: {
          pageNum: 1,
          index: 0,
          find: '머지 않',
          matchedText: '머지않',
          suggestedText: '머지않',
        },
      },
      pageWithSpace,
    );
    expect(payload.matchedText).toBe('머지 않');
    expect(payload.replace).toBe('머지않');
    expect(spellingSuggestedReplace(
      { overlayReplace: '→머지\u2040않' },
      null,
      { suggestedText: '머지않' },
    )).toBe('머지않');
  });
});

const LIST_AUTO_PHRASE_CASES = [
  ['놓아 주다', '놓아 주'],
  ['놓아주다', '놓아주'],
  ['찾아 보다', '찾아 보'],
  ['찾아보다', '찾아보'],
  ['잘 하다', '잘 하'],
  ['잘하다', '잘하'],
  ['안 되다', '안 되'],
  ['안되다', '안되'],
  ['들어 주다', '들어 주'],
  ['들어주다', '들어주'],
  ['귀신 같다', '귀신 같'],
  ['귀신같다', '귀신같'],
  ['지각 없다', '지각 없'],
  ['지각없다', '지각없'],
  ['먹고 살다', '먹고 살'],
  ['먹고살다', '먹고살'],
  ['못되다', '못되'],
  ['못 하다', '못 하'],
  ['못하다', '못하'],
  ['-로서', '로서'],
  ['-로써', '로써'],
  ['-던지', '던지'],
  ['-든지', '든지'],
  ['늘이다', '늘이'],
  ['늘리다', '늘리'],
  ['덥히다', '덥히'],
  ['데우다', '데우'],
  ['맞추다', '맞추'],
  ['맞히다', '맞히'],
  ['바라다', '바라'],
  ['바래다', '바래'],
  ['뺏다', '뺏'],
  ['뺐다', '뺐'],
  ['붙이다', '붙이'],
  ['부치다', '부치'],
];

const LIST_AUTO_PHRASE_UNCHANGED = ['실재', '실제', '때'];

function listAutoPhraseFromChoice(choice) {
  const matched = choice.startsWith('-') ? choice.slice(1) : choice;
  return spellingSuggestedReplace(
    { matchedText: matched, overlayReplace: choice },
    { overlayForm: choice, overlayReplace: `→ ${choice}` },
    { matchedText: matched },
  );
}

function listAutoPhrasePayload(choice) {
  const matched = choice.startsWith('-') ? choice.slice(1) : choice;
  const page = { pageNum: 1, text: matched };
  return highlightToManualEditPayload(
    {
      start: 0,
      end: matched.length,
      overlayReplace: choice,
      matchedText: matched,
      editPayload: {
        pageNum: 1,
        index: 0,
        matchedText: matched,
        suggestedText: choice,
      },
    },
    page,
    { overlayForm: choice, overlayReplace: `→ ${choice}` },
  )?.replace;
}

describe('stripListGrammarHyphen', () => {
  it('원고에 없는 앞 붙임표를 리스트 넣을 글자에서 뺀다', () => {
    expect(stripListGrammarHyphen('-든지', '던지')).toBe('든지');
    expect(stripListGrammarHyphen('-던지', '던지')).toBe('던지');
  });

  it('원고가 붙임표로 시작하면 빼지 않는다', () => {
    expect(stripListGrammarHyphen('-든지', '-던지')).toBe('-든지');
  });

  it.each(LIST_AUTO_PHRASE_CASES)(
    '수정안 자동 문구 %s → %s',
    (current, suggested) => {
      const matched = current.startsWith('-') ? current.slice(1) : current;
      expect(stripListGrammarHyphen(current, matched)).toBe(suggested);
      expect(listAutoPhraseFromChoice(current)).toBe(suggested);
      expect(listAutoPhrasePayload(current)).toBe(suggested);
    },
  );

  it.each(LIST_AUTO_PHRASE_UNCHANGED)(
    '목록 밖 %s는 수정안에 그대로 둔다',
    (word) => {
      expect(stripListGrammarHyphen(word, word)).toBe(word);
      expect(listAutoPhraseFromChoice(word)).toBe(word);
      expect(listAutoPhrasePayload(word)).toBe(word);
    },
  );

  it('말풍선 후보의 띄움 기호는 공백으로 바꾼 뒤 어미를 뗀다', () => {
    expect(stripListGrammarHyphen('놓아\u2228주다', '놓아주다')).toBe('놓아 주');
  });
});

describe('spellingSuggestedReplace 원고 붙임', () => {
  it('사전형 대신 원고의 활용을 붙인 말을 상자에 넣는다', () => {
    expect(
      spellingSuggestedReplace(
        { matchedText: '궁금해 했' },
        null,
        { suggestedText: '궁금해하', matchedText: '궁금해 했' },
      ),
    ).toBe('궁금해했');
    expect(
      spellingSuggestedReplace(
        { matchedText: '궁금해 했' },
        null,
        { suggestedText: '궁금해하다', matchedText: '궁금해 했' },
      ),
    ).toBe('궁금해했');
  });

  it('글자가 바뀌는 고침은 원고를 붙인 말로 바꾸지 않는다', () => {
    expect(
      spellingSuggestedReplace(
        { matchedText: '몇 일' },
        null,
        { suggestedText: '며칠', matchedText: '몇 일' },
      ),
    ).toBe('며칠');
  });
});

describe('spellingSuggestedReplace 영문 약어 조사', () => {
  it('→ 오버레이가 없어도 고칠 말을 상자용 수정안에 넣는다', () => {
    expect(
      spellingSuggestedReplace(
        { matchedText: 'SNS을' },
        null,
        { suggestedText: 'SNS를', matchedText: 'SNS을' },
      ),
    ).toBe('SNS를');
    const payload = highlightToManualEditPayload(
      {
        start: 0,
        end: 5,
        matchedText: 'SNS을',
        category: 'spacing:latinAcronymJosa',
        editPayload: {
          pageNum: 1,
          index: 0,
          find: 'SNS을',
          matchedText: 'SNS을',
          suggestedText: 'SNS를',
          replace: 'SNS를',
        },
      },
      { pageNum: 1, text: 'SNS을 쓴다' },
    );
    expect(payload.replace).toBe('SNS를');
  });
});

describe('spellingSuggestedReplace 주의 어미', () => {
  it('-든지 후보를 리스트에는 든지로 넣는다', () => {
    expect(
      spellingSuggestedReplace(
        { matchedText: '던지', overlayReplace: '-던지, -든지' },
        { overlayForm: '-든지', overlayReplace: '→ -든지' },
        { matchedText: '던지' },
      ),
    ).toBe('든지');
  });
});
