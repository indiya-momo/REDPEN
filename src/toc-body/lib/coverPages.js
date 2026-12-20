/**
 * 표지 쪽 가리기 — 표지와 한 세트로 만든 PDF는 맨 앞뒤에 표지·날개가 붙는다.
 * 표지는 본문 쪽과 크기가 달라서, 맨 앞과 맨 끝에 이어 붙은 「크기가 다른 쪽」을 표지로 본다.
 * 쪽 크기를 모르면(예전 자료) 아무것도 빼지 않는다.
 */

/** 크기를 같다고 볼 오차(pt) */
const SIZE_SLACK = 2;

/** @param {{ width?: number, height?: number }} page */
function sizeKey(page) {
  const w = Number(page?.width);
  const h = Number(page?.height);
  if (!(w > 0) || !(h > 0)) return null;
  return { w, h };
}

/**
 * @param {{ w: number, h: number }} a
 * @param {{ w: number, h: number }} b
 */
function sameSize(a, b) {
  return Math.abs(a.w - b.w) <= SIZE_SLACK && Math.abs(a.h - b.h) <= SIZE_SLACK;
}

/**
 * 본문 쪽 가족인가 — 같은 크기이거나, 펼침면 PDF의 맨 앞·맨 끝 한 쪽(높이는 같고 너비만 본문의 절반).
 * 펼침면(두 쪽 붙은 파일 쪽) 사이사이에 한 쪽짜리 파일 쪽이 끼어든 경우를 표지로 오인하지 않는다.
 * @param {{ w: number, h: number }} size
 * @param {{ w: number, h: number }} body
 */
function sameBodyFamily(size, body) {
  if (sameSize(size, body)) return true;
  if (Math.abs(size.h - body.h) > SIZE_SLACK) return false;
  return (
    Math.abs(size.w * 2 - body.w) <= SIZE_SLACK * 2 ||
    Math.abs(size.w - body.w * 2) <= SIZE_SLACK * 2
  );
}

/**
 * 가장 많은 쪽이 가진 크기(본문 쪽 크기).
 * @param {{ w: number, h: number }[]} sizes
 */
function bodySize(sizes) {
  /** @type {{ size: { w: number, h: number }, count: number }[]} */
  const groups = [];
  for (const size of sizes) {
    const g = groups.find((item) => sameSize(item.size, size));
    if (g) g.count += 1;
    else groups.push({ size, count: 1 });
  }
  groups.sort((a, b) => b.count - a.count);
  return groups[0]?.size ?? null;
}

/**
 * 맨 앞·맨 끝에서 본문과 크기가 다른 쪽 번호(PDF 쪽).
 * @param {import('../../lib/pdfService.js').PageData[]} pages
 * @returns {Set<number>}
 */
export function coverPageNums(pages) {
  /** @type {Set<number>} */
  const out = new Set();
  const list = [...(pages ?? [])].sort((a, b) => a.pageNum - b.pageNum);
  const sizes = list.map(sizeKey);
  if (list.length < 3 || sizes.some((s) => s == null)) return out;
  const body = bodySize(/** @type {{ w: number, h: number }[]} */ (sizes));
  if (!body) return out;
  for (let i = 0; i < list.length && !sameBodyFamily(/** @type {{ w: number, h: number }} */ (sizes[i]), body); i += 1) {
    out.add(list[i].pageNum);
  }
  for (let i = list.length - 1; i >= 0 && !sameBodyFamily(/** @type {{ w: number, h: number }} */ (sizes[i]), body); i -= 1) {
    out.add(list[i].pageNum);
  }
  // 모든 쪽이 다르면(본문이 없는 셈) 빼지 않는다
  return out.size >= list.length ? new Set() : out;
}

/**
 * 표지 쪽을 뺀 책 쪽.
 * @param {import('../../lib/pdfService.js').PageData[]} pages
 */
export function withoutCoverPages(pages) {
  const covers = coverPageNums(pages);
  if (!covers.size) return pages ?? [];
  return pages.filter((p) => !covers.has(p.pageNum));
}
