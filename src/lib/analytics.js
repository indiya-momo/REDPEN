/**
 * PostHog 초기화·opt-out·pending capture/identify 큐.
 * identifyAnalyticsUser/ensureAnalyticsIdentified — 로그인 uid와 check_run 연결.
 * session_start, pdf_opened, check_run, user_identified 등 제품 이벤트.
 */
import { APP_VERSION, UI_BUILD_ID, deployModeLabel } from './appVersion.js';
import { isBetaQuotaAdminExempt } from './betaDailyQuota.js';
import { isGuestBrowseActive } from './guestBrowseSession.js';
import { resolvePostHogHost, resolvePostHogKey } from './posthogEnv.js';

const OPT_OUT_KEY = 'pdf-proofread-analytics-opt-out';
const SESSION_SENT_KEY = 'pdf-proofread-analytics-session';
const PDF_UPLOAD_COUNT_KEY = 'pdf-proofread-analytics-upload-count';

/**
 * @param {unknown} raw
 * @param {{ lowercase?: boolean }} [options]
 * @returns {string[]}
 */
function parseCsvAllowlist(raw, options = {}) {
  return String(raw ?? '')
    .split(',')
    .map((entry) => {
      const trimmed = entry.trim();
      return options.lowercase ? trimmed.toLowerCase() : trimmed;
    })
    .filter(Boolean);
}

/**
 * 통계 제외용 내부 테스터 (어드민 권한 없음).
 * VITE_ANALYTICS_INTERNAL_EMAILS / VITE_ANALYTICS_INTERNAL_UIDS
 * @param {string} uid
 * @param {string} [email]
 */
export function isAnalyticsInternalTester(uid, email = '') {
  const id = String(uid ?? '').trim();
  const mail = String(email ?? '').trim().toLowerCase();
  const emails = new Set(
    parseCsvAllowlist(import.meta.env.VITE_ANALYTICS_INTERNAL_EMAILS, {
      lowercase: true,
    }),
  );
  const uids = new Set(
    parseCsvAllowlist(import.meta.env.VITE_ANALYTICS_INTERNAL_UIDS),
  );
  if (id && uids.has(id)) return true;
  if (mail && emails.has(mail)) return true;
  return false;
}

/**
 * localhost / 127.0.0.1 — PostHog로 보내지 않음 (로컬 키가 있어도)
 * @returns {boolean}
 */
export function isLocalAnalyticsHost() {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname;
  return host === 'localhost' || host === '127.0.0.1' || host === '[::1]';
}

/** @type {import('posthog-js').PostHog | null} */
let posthogClient = null;

/** initAnalytics 완료 전 capture — PDF가 빠르게 열릴 때 pdf_opened 유실 방지 */
/** @type {{ event: string, properties: Record<string, string | number | boolean> }[]} */
const pendingCaptures = [];

/** initAnalytics 완료 전 identify — 로그인 직후 person 속성 유실 방지 */
/** @type {{ uid: string, properties: Record<string, boolean> } | null} */
let pendingIdentify = null;

function flushPendingCaptures() {
  if (!posthogClient || isAnalyticsOptedOut()) {
    pendingCaptures.length = 0;
    return;
  }
  for (const item of pendingCaptures) {
    posthogClient.capture(item.event, item.properties);
  }
  pendingCaptures.length = 0;
}

function applyIdentify(id, properties) {
  if (!posthogClient || isAnalyticsOptedOut()) return;
  posthogClient.identify(id, properties);
  posthogClient.register({
    is_internal: properties.is_internal,
    is_logged_in: true,
  });
  if (typeof posthogClient.setPersonProperties === 'function') {
    posthogClient.setPersonProperties({
      pdf_upload_count: readPdfUploadCount(),
    });
  }
  // Live events에서 $identify 대신 확인하기 쉬운 커스텀 이벤트 (uid·이메일 없음)
  posthogClient.capture('user_identified', {
    is_internal: properties.is_internal,
    deploy_mode: deployModeLabel(),
    build_id: UI_BUILD_ID,
  });
}

function flushPendingIdentify() {
  if (!posthogClient || isAnalyticsOptedOut() || !pendingIdentify) {
    pendingIdentify = null;
    return;
  }
  const { uid, properties } = pendingIdentify;
  pendingIdentify = null;
  applyIdentify(uid, properties);
}

/** @type {Promise<void> | null} */
let analyticsInitPromise = null;

/** PostHog init 완료까지 대기 (identify 타이밍 보장) */
export function waitForAnalyticsReady() {
  if (!analyticsInitPromise) {
    // 광고 차단 등으로 init이 실패해도 검수 경로의 await가 끊기지 않게 한다.
    analyticsInitPromise = initAnalytics().catch(() => {});
  }
  return analyticsInitPromise;
}

/** @returns {boolean} */
export function isAnalyticsConfigured() {
  return Boolean(resolvePostHogKey());
}

/**
 * PostHog person — 이메일 없이 uid + 내부 여부만.
 * 어드민(VITE_BETA_QUOTA_ADMIN_*) 또는 테스터(VITE_ANALYTICS_INTERNAL_*) → is_internal
 * @param {string} uid
 * @param {string} [email]
 */
export function buildAnalyticsPersonProperties(uid, email = '') {
  return {
    is_internal:
      isBetaQuotaAdminExempt(uid, email) ||
      isAnalyticsInternalTester(uid, email),
  };
}

/**
 * @param {string} uid Firebase uid (distinct_id)
 * @param {string} [email] env 면제 목록 비교용 — PostHog로 전송하지 않음
 */
export function identifyAnalyticsUser(uid, email = '') {
  if (isLocalAnalyticsHost()) return;
  if (isAnalyticsOptedOut()) return;
  const id = uid.trim();
  if (!id) {
    resetAnalyticsUser();
    return;
  }
  const properties = buildAnalyticsPersonProperties(id, email);
  if (!posthogClient) {
    pendingIdentify = { uid: id, properties };
    return;
  }
  applyIdentify(id, properties);
}

/**
 * check_run 등 로그인 필수 이벤트 직전 — PostHog identify 타이밍 보장
 * @param {string} uid
 * @param {string} [email]
 */
export async function ensureAnalyticsIdentified(uid, email = '') {
  if (isAnalyticsOptedOut()) return;
  if (!uid.trim()) return;
  await waitForAnalyticsReady();
  identifyAnalyticsUser(uid, email);
}

export function resetAnalyticsUser() {
  pendingIdentify = null;
  if (!posthogClient) return;
  posthogClient.reset();
}

export function isAnalyticsOptedOut() {
  try {
    return localStorage.getItem(OPT_OUT_KEY) === '1';
  } catch {
    return false;
  }
}

/** @param {boolean} optOut */
export function setAnalyticsOptOut(optOut) {
  try {
    if (optOut) localStorage.setItem(OPT_OUT_KEY, '1');
    else localStorage.removeItem(OPT_OUT_KEY);
  } catch {
    /* private mode */
  }
  if (optOut) {
    pendingCaptures.length = 0;
    pendingIdentify = null;
    try {
      localStorage.removeItem(PDF_UPLOAD_COUNT_KEY);
    } catch {
      /* private mode */
    }
    if (posthogClient) posthogClient.opt_out_capturing();
    return;
  }
  if (posthogClient) {
    posthogClient.opt_in_capturing();
    flushPendingCaptures();
    flushPendingIdentify();
  }
}

/** @param {number} n */
export function bucketPageCount(n) {
  if (n <= 50) return '1-50';
  if (n <= 150) return '51-150';
  if (n <= 300) return '151-300';
  return '301+';
}

/** @param {number} bytes */
export function bucketFileSizeMb(bytes) {
  const mb = bytes / (1024 * 1024);
  if (mb <= 10) return '0-10';
  if (mb <= 30) return '10-30';
  if (mb <= 50) return '30-50';
  return '50+';
}

/** @param {number} n */
export function bucketRuleCount(n) {
  if (n <= 0) return '0';
  if (n <= 10) return '1-10';
  if (n <= 30) return '11-30';
  if (n <= 100) return '31-100';
  return '101+';
}

/** @param {number} n */
export function bucketFindingCount(n) {
  if (n <= 0) return '0';
  if (n <= 20) return '1-20';
  if (n <= 100) return '21-100';
  if (n <= 500) return '101-500';
  return '501+';
}

/** @returns {number} */
export function readPdfUploadCount() {
  try {
    const n = Number.parseInt(localStorage.getItem(PDF_UPLOAD_COUNT_KEY) ?? '0', 10);
    return Number.isFinite(n) && n >= 0 ? n : 0;
  } catch {
    return 0;
  }
}

/**
 * PDF 업로드 누적 횟수 +1 후 이번 업로드 순번(1부터).
 * @returns {number}
 */
export function nextPdfUploadIndex() {
  const next = readPdfUploadCount() + 1;
  try {
    localStorage.setItem(PDF_UPLOAD_COUNT_KEY, String(next));
  } catch {
    /* private mode */
  }
  return next;
}

/** @param {number} n */
export function bucketUploadIndex(n) {
  if (n <= 1) return '1';
  if (n === 2) return '2';
  if (n === 3) return '3';
  return '4+';
}

/**
 * @param {string} event
 * @param {Record<string, string | number | boolean>} [properties]
 */
export function captureAnalytics(event, properties = {}) {
  if (isLocalAnalyticsHost()) return;
  if (isAnalyticsOptedOut()) return;
  if (!posthogClient) {
    pendingCaptures.push({ event, properties });
    return;
  }
  posthogClient.capture(event, properties);
}

export async function initAnalytics() {
  if (isLocalAnalyticsHost()) {
    pendingCaptures.length = 0;
    pendingIdentify = null;
    return;
  }
  if (isAnalyticsOptedOut()) {
    pendingCaptures.length = 0;
    return;
  }
  const key = resolvePostHogKey();
  if (!key) {
    pendingCaptures.length = 0;
    pendingIdentify = null;
    return;
  }

  try {
    const { default: posthog } = await import('posthog-js');
    const host = resolvePostHogHost();

    posthog.init(key, {
      api_host: host,
      autocapture: false,
      capture_pageview: false,
      capture_pageleave: false,
      disable_session_recording: true,
      persistence: 'localStorage',
      person_profiles: 'identified_only',
    });

    posthogClient = posthog;
    posthog.opt_in_capturing();

    try {
      if (!sessionStorage.getItem(SESSION_SENT_KEY)) {
        sessionStorage.setItem(SESSION_SENT_KEY, '1');
        captureAnalytics('session_start', {
          app_version: APP_VERSION,
          build_id: UI_BUILD_ID,
          deploy_mode: deployModeLabel(),
        });
      }
    } catch {
      captureAnalytics('session_start', {
        app_version: APP_VERSION,
        build_id: UI_BUILD_ID,
        deploy_mode: deployModeLabel(),
      });
    }

    flushPendingCaptures();
    flushPendingIdentify();
  } catch {
    pendingCaptures.length = 0;
    pendingIdentify = null;
  }
}

/**
 * @param {{ pageCount: number, sizeBytes: number, textExtracted: boolean }} input
 */
export function trackPdfOpened(input) {
  const uploadIndex = nextPdfUploadIndex();
  captureAnalytics('pdf_opened', {
    page_count_bucket: bucketPageCount(input.pageCount),
    size_mb_bucket: bucketFileSizeMb(input.sizeBytes),
    text_extracted: input.textExtracted,
    upload_index_bucket: bucketUploadIndex(uploadIndex),
    is_return_upload: uploadIndex > 1,
  });
  if (
    posthogClient &&
    typeof posthogClient.setPersonProperties === 'function'
  ) {
    posthogClient.setPersonProperties({ pdf_upload_count: uploadIndex });
  }
}

/**
 * @param {{
 *   scope: string,
 *   findingCount: number,
 *   activeRuleCount: number,
 * }} input
 * @param {{ uid?: string, email?: string }} [identity]
 */
export async function trackCheckRun(input, identity = {}) {
  await ensureAnalyticsIdentified(identity.uid ?? '', identity.email ?? '');
  captureAnalytics('check_run', {
    scope: input.scope,
    finding_count_bucket: bucketFindingCount(input.findingCount),
    active_rule_count_bucket: bucketRuleCount(input.activeRuleCount),
  });
}

/**
 * 배포(경계 OFF)에서 형태소 prefetch가 일부만 채워졌을 때.
 * @param {{ pageCount: number, missingEojeolCount: number }} input
 */
export function trackMorphFillIncomplete(input) {
  captureAnalytics('morph_fill_incomplete', {
    page_count: input.pageCount,
    missing_eojeol_count: input.missingEojeolCount,
  });
}

/**
 * 외래어 표기(변환) 도구 — 「변환」성공 시. 입력 문자열은 보내지 않음.
 * @param {{
 *   mode?: string,
 *   hasOfficial?: boolean,
 *   hasEngine?: boolean,
 * }} [input]
 * @param {{ uid?: string, email?: string }} [identity]
 */
export async function trackLoanwordConvert(input = {}, identity = {}) {
  await ensureAnalyticsIdentified(identity.uid ?? '', identity.email ?? '');
  /** @type {Record<string, string | number | boolean>} */
  const props = {};
  if (typeof input.mode === 'string' && input.mode.trim()) {
    props.mode = input.mode.trim();
  }
  if (typeof input.hasOfficial === 'boolean') {
    props.has_official = input.hasOfficial;
  }
  if (typeof input.hasEngine === 'boolean') {
    props.has_engine = input.hasEngine;
  }
  captureAnalytics('loanword_convert', props);
}

/**
 * @param {{
 *   scope: 'spelling' | 'consistency',
 *   findingCount: number,
 * }} input
 */
export function trackResultViewed(input) {
  captureAnalytics('result_viewed', {
    scope: input.scope,
    finding_count_bucket: bucketFindingCount(input.findingCount),
  });
}

/**
 * @param {{
 *   builtinCount: number,
 *   spacingCount: number,
 *   consistencyCount: number,
 * }} input
 */
export function trackRulesetSaved(input) {
  captureAnalytics('ruleset_saved', {
    builtin_bucket: bucketRuleCount(input.builtinCount),
    spacing_bucket: bucketRuleCount(input.spacingCount),
    consistency_bucket: bucketRuleCount(input.consistencyCount),
  });
}

export function trackFeedbackOpened() {
  captureAnalytics('feedback_opened');
}

/**
 * 12월 무제한 쿠폰 등록 성공.
 * 코드·uid·이메일은 보내지 않음. 사람 수는 PostHog Unique users로 본다.
 * @param {{ kind?: string }} [input]
 */
export function trackCouponRegistered(input = {}) {
  const kind = String(input.kind ?? 'december_promo').trim() || 'december_promo';
  captureAnalytics('coupon_registered', { kind });
}

/**
 * 본조 결과 「합성어」접힌 칸 토글(레거시 · UI는 합 행으로 바뀜).
 * 원고 텍스트는 보내지 않음 — 펼침 여부·건수 버킷만.
 * @param {{ open: boolean, count: number }} input
 */
export function trackAuxSolidFold(input) {
  captureAnalytics('aux_solid_fold', {
    open: Boolean(input.open),
    count_bucket: bucketFindingCount(input.count),
  });
}

/** 대문 「먼저 둘러보기」 */
export function trackGuestBrowseStarted() {
  captureAnalytics('guest_browse_started', { source: 'welcome' });
}

/**
 * 대문 「입장하기」 또는 `?enter=1`.
 * utm_* 만 붙인다. 원고·uid·이메일은 보내지 않는다.
 * @param {{ source?: string, utm?: Record<string, string> }} [input]
 */
export function trackGuestEntryStarted(input = {}) {
  const source = input.source === 'link' ? 'link' : 'welcome';
  /** @type {Record<string, string>} */
  const props = { source };
  const utm = input.utm && typeof input.utm === 'object' ? input.utm : {};
  for (const [key, value] of Object.entries(utm)) {
    if (!key.startsWith('utm_')) continue;
    if (typeof value !== 'string' || !value) continue;
    props[key] = value.slice(0, 120);
  }
  captureAnalytics('guest_entry_started', props);
}

/**
 * 둘러보기 7번(`WORK_EXIT`) 완료 — 게스트 세션일 때만 전송
 */
export function trackGuestBrowseCompleted() {
  if (!isGuestBrowseActive()) return;
  captureAnalytics('guest_browse_completed', { source: 'work_exit_guide' });
}
