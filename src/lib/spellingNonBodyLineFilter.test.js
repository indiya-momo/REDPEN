import { describe, expect, it } from 'vitest';
import { pruneSpellingHitsOnNonBodyLines } from './spellingNonBodyLineFilter.js';

function line(text, y, fontH = 12) {
  return { text, y, fontH };
}

function page(pageNum, bodyLines, footer) {
  const lines = [
    ...bodyLines.map((t, i) => line(t, 800 - i * 40)),
    line(footer.text, footer.y, footer.fontH ?? 9),
  ];
  return {
    pageNum,
    text: `${lines.map((l) => l.text).join('\n')}\n`,
    joinLines: lines,
  };
}

function hit(pageNum, text, needle, extra = {}) {
  return {
    pageNum,
    index: text.indexOf(needle),
    matchedText: needle,
    ...extra,
  };
}

describe('pruneSpellingHitsOnNonBodyLines', () => {
  const p1 = page(1, ['첫 본문 줄', '둘째 본문 줄'], { text: '468', y: 20 });
  const p2 = page(2, ['셋째 본문 줄', '넷째 본문 줄'], { text: '469', y: 20 });

  it('쪽번호 줄 안의 지적만 뺀다', () => {
    const body = hit(1, p1.text, '본문');
    const folio = hit(1, p1.text, '468');
    const groups = [{ find: 'x', replace: 'y', instances: [body, folio] }];
    const next = pruneSpellingHitsOnNonBodyLines(groups, [p1, p2]);
    expect(next).toHaveLength(1);
    expect(next[0].instances).toEqual([body]);
  });

  it('지적이 전부 쪽번호 줄이면 그룹을 뺀다', () => {
    const groups = [
      { find: 'x', replace: 'y', instances: [hit(1, p1.text, '468')] },
    ];
    expect(pruneSpellingHitsOnNonBodyLines(groups, [p1, p2])).toEqual([]);
  });

  it('반복 머리말·바닥글 줄 안의 지적을 뺀다', () => {
    const mk = (n, bodyText) =>
      page(n, [bodyText, '다른 본문'], { text: '1부 난외 제목', y: 20 });
    const pages = [mk(2, '가 본문'), mk(4, '나 본문'), mk(6, '다 본문')];
    const folio = hit(2, pages[0].text, '난외');
    const body = hit(2, pages[0].text, '본문');
    const groups = [{ find: 'x', replace: 'y', instances: [folio, body] }];
    const next = pruneSpellingHitsOnNonBodyLines(groups, pages);
    expect(next[0].instances).toEqual([body]);
  });

  it('본문 줄과 걸친 지적은 남긴다', () => {
    const text = p1.text;
    const start = text.indexOf('줄\n468');
    const spanning = {
      pageNum: 1,
      index: start,
      matchedText: '줄\n468',
    };
    const groups = [{ find: 'x', replace: 'y', instances: [spanning] }];
    const next = pruneSpellingHitsOnNonBodyLines(groups, [p1, p2]);
    expect(next[0].instances).toEqual([spanning]);
  });

  it('앞에 쪽수가 붙은 바닥글이 page.text에서 쪼개져도 뺀다', () => {
    const mk = (n, folio, body) => {
      const lines = [
        line(body, 800),
        line('다른 본문 줄', 760),
        line(`${folio} 세이노의 가르침`, 20, 7),
      ];
      return {
        pageNum: n,
        text: `${body}\n다른 본문 줄\n${folio} \n세이노\n의 가르침\n`,
        joinLines: lines,
      };
    };
    const pages = [mk(2, 400, '가 본문'), mk(4, 402, '나 본문'), mk(6, 404, '다 본문')];
    const folio = hit(2, pages[0].text, '400');
    const body = hit(2, pages[0].text, '본문');
    const groups = [{ find: 'x', replace: 'y', instances: [folio, body] }];
    const next = pruneSpellingHitsOnNonBodyLines(groups, pages);
    expect(next[0].instances).toEqual([body]);
  });

  it('줄 정보가 없는 쪽·이음 인스턴스는 건드리지 않는다', () => {
    const bare = { pageNum: 3, text: '468\n본문\n' };
    const joined = hit(1, p1.text, '468', {
      pageBoundaryJoin: { pairId: 'p', role: 'head', otherPageNum: 2 },
    });
    const onBare = hit(3, bare.text, '468');
    const groups = [{ find: 'x', replace: 'y', instances: [joined, onBare] }];
    const next = pruneSpellingHitsOnNonBodyLines(groups, [p1, p2, bare]);
    expect(next[0].instances).toEqual([joined, onBare]);
  });

  it('쪽번호 줄에서 시작해 다음 본문 줄로 넘어가는 지적을 뺀다', () => {
    const mk = (n, folio, bodyLine, tail) => ({
      pageNum: n,
      text: `베이비 위스퍼 골드 \n${folio} \n${bodyLine}\n${tail}\n`,
      joinLines: [
        line(`${folio} 베이비 위스퍼 골드`, 20, 7),
        line(bodyLine, 800),
        line(tail, 760),
      ],
    });
    const pages = [
      mk(2, 152, '만 괄약근이 미성숙하면', '첫째 꼬리 줄'),
      mk(4, 154, '나 본문 한 줄', '나 꼬리 줄'),
      mk(6, 156, '다 본문 한 줄', '다 꼬리 줄'),
    ];
    const folio = hit(2, pages[0].text, '152 \n만');
    const body = hit(2, pages[0].text, '첫째 꼬리');
    const groups = [{ find: 'x', replace: 'y', instances: [folio, body] }];
    const next = pruneSpellingHitsOnNonBodyLines(groups, pages);
    expect(next[0].instances).toEqual([body]);
  });

  it('쪽번호가 아닌 숫자가 줄 끝에 걸린 본문 지적은 남긴다', () => {
    const mk = (n, folio, bodyLine, tail) => ({
      pageNum: n,
      text: `베이비 위스퍼 골드 \n${folio} \n${bodyLine}\n2\n백 ${tail}\n`,
      joinLines: [
        line(`${folio} 베이비 위스퍼 골드`, 20, 7),
        line(bodyLine, 800),
        line(`2 백 ${tail}`, 760),
      ],
    });
    const pages = [
      mk(2, 152, '가 본문 한 줄', '시간 하나'),
      mk(4, 154, '나 본문 한 줄', '시간 둘'),
      mk(6, 156, '다 본문 한 줄', '시간 셋'),
    ];
    const bodyNum = hit(2, pages[0].text, '2\n백');
    const groups = [{ find: 'x', replace: 'y', instances: [bodyNum] }];
    const next = pruneSpellingHitsOnNonBodyLines(groups, pages);
    expect(next[0].instances).toEqual([bodyNum]);
  });

  it('글꼴이 깨진 줄 안의 지적을 뺀다', () => {
    const garbled =
      '穗捿랍락!;릅!❺빞차⃝!빘빓빘빟뼒!빟뼒!㉣㉣뼒!빖빓뾎빜빖';
    const page = {
      pageNum: 11,
      text: `${garbled}\n16세기 후반 근세 군사혁신의 일례로서\n`,
    };
    const onGarbled = hit(11, page.text, '!빟');
    const body = hit(11, page.text, '군사');
    const groups = [{ find: 'x', replace: 'y', instances: [onGarbled, body] }];
    const next = pruneSpellingHitsOnNonBodyLines(groups, [page]);
    expect(next[0].instances).toEqual([body]);
  });

  it('page.text를 바꾸지 않는다', () => {
    const before = p1.text;
    pruneSpellingHitsOnNonBodyLines(
      [{ find: 'x', replace: 'y', instances: [hit(1, p1.text, '468')] }],
      [p1, p2],
    );
    expect(p1.text).toBe(before);
  });

  it('면주가 joinLines는 띄어 쓰고 page.text는 붙여 써도 뺀다', () => {
    const mk = (n, bodyText) => {
      const lines = [
        line('12장 겉과 속을 같게 하라', 900, 8),
        line(bodyText, 500),
        line('다른 본문', 460),
      ];
      return {
        pageNum: n,
        // page.text 면주는 붙여 씀
        text: `12장 겉과속을같게하라\n${bodyText}\n다른 본문\n`,
        joinLines: lines,
      };
    };
    const pages = [
      mk(2, '본문에 겉과 속이 있다'),
      mk(4, '여기도 겉과 속이 나온다'),
      mk(6, '마지막 겉과 속이 한 줄'),
    ];
    const header = hit(2, pages[0].text, '겉과속을');
    const body = hit(2, pages[0].text, '겉과 속이');
    const groups = [{ find: 'x', replace: 'y', instances: [header, body] }];
    const next = pruneSpellingHitsOnNonBodyLines(groups, pages);
    expect(next[0].instances).toEqual([body]);
  });
});
