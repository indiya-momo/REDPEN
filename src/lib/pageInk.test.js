import { describe, expect, it } from 'vitest';
import { centerInkRatio, PAGE_INK_MIN_RATIO } from './pageInk.js';

/** @param {number} w @param {number} h @param {[number, number][]} dark */
function sheet(w, h, dark) {
  const px = new Uint8ClampedArray(w * h * 4).fill(255);
  for (const [x, y] of dark) px.fill(0, (y * w + x) * 4, (y * w + x) * 4 + 3);
  return px;
}

describe('centerInkRatio', () => {
  it('가장자리 재단선만 있으면 잉크가 없다', () => {
    const edge = [];
    for (let i = 0; i < 100; i += 1)
      edge.push([i, 0], [0, i], [i, 99], [99, i]);
    expect(centerInkRatio(sheet(100, 100, edge), 100, 100)).toBe(0);
  });

  it('가운데에 그린 글자가 있으면 잉크가 있다', () => {
    const word = [];
    for (let x = 40; x < 60; x += 1)
      for (let y = 48; y < 52; y += 1) word.push([x, y]);
    expect(centerInkRatio(sheet(100, 100, word), 100, 100)).toBeGreaterThan(
      PAGE_INK_MIN_RATIO,
    );
  });
});
