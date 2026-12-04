/** 프록시가 국립국어원으로 넘기는 경로만 */
export const KORNORMS_ALLOWED_PATHS = Object.freeze(['exampleReqList.do']);

/** @param {string} pathSeg */
export function isKornormsPathAllowed(pathSeg) {
  const p = String(pathSeg ?? '')
    .replace(/^\/+|\/+$/g, '')
    .trim();
  return KORNORMS_ALLOWED_PATHS.includes(p);
}
