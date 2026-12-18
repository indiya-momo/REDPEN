import { describe, expect, it } from 'vitest';
import { classifyTocTitle, stripBodyFootnoteMarks } from './tocBodyCheck.js';
import { buildVisualLines } from './titleLine.js';

describe('본문 제목에 붙은 각주 번호', () => {
  it('글자 뒤에 붙은 1)·위첨자·별표만 뺀다', () => {
    expect(stripBodyFootnoteMarks('2) 바다 산책1) 기록')).toBe('2) 바다 산책 기록');
    expect(stripBodyFootnoteMarks('바다 산책² 기록')).toBe('바다 산책 기록');
    expect(stripBodyFootnoteMarks('바다 산책* 기록')).toBe('바다 산책 기록');
    expect(stripBodyFootnoteMarks('2) 바다 산책')).toBe('2) 바다 산책');
    expect(stripBodyFootnoteMarks('바다 2024) 기록')).toBe('바다 2024) 기록');
  });

  it('각주 번호만 다른 제목은 일치', () => {
    expect(
      classifyTocTitle('2) 바다 산책 기록', [{ matchedText: '2) 바다 산책1) 기록' }]),
    ).toBe('match');
  });
});

describe('눈에 보이는 줄 — 조각 사이 띄어쓰기', () => {
  const item = (str, x, y, fs, width) => ({ str, transform: [fs, 0, 0, fs, x, y], width });

  it('위첨자가 빠져 벌어진 자리는 한 칸 띄운다', () => {
    const page = {
      items: [
        item('3) 바다 산책', 65.2, 320.3, 10, 71.1),
        item('1)', 136.3, 323.4, 4, 3.5),
        item('기록', 144.8, 320.3, 10, 17.4),
      ],
    };
    const texts = buildVisualLines(page).map((l) => l.text);
    expect(texts).toContain('3) 바다 산책 기록');
  });

  it('바로 붙은 조각은 그대로 잇는다', () => {
    const page = {
      items: [item('바다', 10, 100, 10, 20), item('산책', 30.5, 100, 10, 20)],
    };
    expect(buildVisualLines(page).map((l) => l.text)).toEqual(['바다산책']);
  });
});
