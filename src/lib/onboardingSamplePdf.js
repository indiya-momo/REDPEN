/**
 * 온보딩 가이드용 데모 원고 (public/demo)
 */

export const ONBOARDING_SAMPLE_PDF_PATH = '/demo/onboarding-sample.pdf';

/** UI·세션에 보이는 파일명 */
export const ONBOARDING_SAMPLE_PDF_DISPLAY_NAME = '데모 원고.pdf';

/** 입장(?enter=1) 샘플. 둘러보기 원고와 다르다. */
export const GUEST_ENTRY_SAMPLE_PDF_PATH = '/demo/korea-tourism-2025.pdf';

/** UI·세션에 보이는 입장 원고 이름 */
export const GUEST_ENTRY_SAMPLE_PDF_DISPLAY_NAME =
  '2025 데이터로 보는 한국관광.pdf';

/**
 * @param {string | null | undefined} fileName
 */
export function isOnboardingSamplePdfName(fileName) {
  const name = String(fileName ?? '').trim();
  if (!name) return false;
  return (
    name === ONBOARDING_SAMPLE_PDF_DISPLAY_NAME ||
    name === 'onboarding-sample.pdf' ||
    name === GUEST_ENTRY_SAMPLE_PDF_DISPLAY_NAME ||
    name === 'korea-tourism-2025.pdf'
  );
}

/**
 * @param {string} path
 * @param {string} displayName
 * @returns {Promise<File>}
 */
async function fetchDemoPdfFile(path, displayName) {
  const res = await fetch(path);
  if (!res.ok) {
    throw new Error(`데모 원고를 불러오지 못했습니다 (${res.status})`);
  }
  const buf = await res.arrayBuffer();
  return new File([buf], displayName, {
    type: 'application/pdf',
  });
}

/**
 * @returns {Promise<File>}
 */
export async function fetchOnboardingSamplePdfFile() {
  return fetchDemoPdfFile(
    ONBOARDING_SAMPLE_PDF_PATH,
    ONBOARDING_SAMPLE_PDF_DISPLAY_NAME,
  );
}

/**
 * 입장 화면에 바로 여는 관광 책.
 * @returns {Promise<File>}
 */
export async function fetchGuestEntrySamplePdfFile() {
  return fetchDemoPdfFile(
    GUEST_ENTRY_SAMPLE_PDF_PATH,
    GUEST_ENTRY_SAMPLE_PDF_DISPLAY_NAME,
  );
}
