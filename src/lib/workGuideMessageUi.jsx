/**
 * 작업 가이드 말풍선 공통 UI — 둘러보기·로그인 문구에서 같이 쓴다.
 * 버튼·탭·기능 이름은 실제 UI와 같은 칩/버튼 크롬을 쓴다.
 */
import { LogOut } from 'lucide-react';
import { publicAssetUrl } from './publicAssetUrl.js';

const FAQ_PAW_ICON = publicAssetUrl('momo/faq-paw.png', { cacheBust: true });

/** @deprecated 회원 온보딩 — 옛 「맞춤법」탭 칩 */
export function SpellingTabChip() {
  return (
    <span className="tooltip-guide__work-tab-chip tooltip-guide__work-tab-chip--spelling">
      맞춤법
    </span>
  );
}

/** 자동 검수 탭 칩 */
export function AutoCheckTabChip() {
  return (
    <span className="tooltip-guide__work-tab-chip tooltip-guide__work-tab-chip--spelling">
      자동 검수
    </span>
  );
}

/** @deprecated 회원 — 옛 「표기 통일」탭 칩 */
export function ConsistencyTabChip() {
  return (
    <span className="tooltip-guide__work-tab-chip tooltip-guide__work-tab-chip--consistency">
      표기 통일
    </span>
  );
}

/** 직접 편집 탭 칩 */
export function DirectEditTabChip() {
  return (
    <span className="tooltip-guide__work-tab-chip tooltip-guide__work-tab-chip--consistency">
      직접 편집
    </span>
  );
}

/** 말풍선 안 — 외래어 표기 「찾기」버튼 모양 */
export function LoanwordConvertBtnLook() {
  return (
    <span className="tooltip-guide__loanword-convert-btn-look" aria-hidden>
      찾기
    </span>
  );
}

/** 말풍선 안 — 통일형 「등록」버튼 모양 */
export function RegisterBtnLook() {
  return (
    <span className="tooltip-guide__register-btn-look" aria-hidden>
      등록
    </span>
  );
}

/** 말풍선 안 — 「수정 리스트에 담기」액션 버튼 */
export function ManualListAddBtnLook() {
  return (
    <span className="tooltip-guide__manual-list-add-btn-look" aria-hidden>
      수정 리스트에 담기
    </span>
  );
}

/** 말풍선 안 — 표기 통일 추천 「찾기」버튼 모양 */
export function FindBtnLook() {
  return (
    <span className="tooltip-guide__register-btn-look" aria-hidden>
      찾기
    </span>
  );
}

/** 말풍선 안 — 계열 「붙여쓰기|띄어쓰기」세그먼트 버튼 모양 */
export function SeriesSpacingBtnsLook() {
  return (
    <span className="tooltip-guide__series-spacing-btns-look" aria-hidden>
      <span className="tooltip-guide__series-spacing-btn-look">붙여쓰기</span>
      <span className="tooltip-guide__series-spacing-btn-look">띄어쓰기</span>
    </span>
  );
}

/** 말풍선 안 — FAQ 원형 발바닥 버튼 모양 */
export function FaqBtnLook() {
  return (
    <span className="tooltip-guide__faq-fab-look" aria-hidden>
      <img src={FAQ_PAW_ICON} alt="" width={16} height={16} draggable={false} />
    </span>
  );
}

/** 말풍선 안 — 「로그아웃」aux 버튼 모양 */
export function LogoutBtnLook() {
  return (
    <span className="tooltip-guide__aux-btn-look" aria-hidden>
      <LogOut
        size={16}
        strokeWidth={2}
        className="tooltip-guide__aux-btn-look__icon"
      />
      로그아웃
    </span>
  );
}

/** 말풍선 안 — 브랜드 「인디야」 */
export function IndiyaBrandLook() {
  return (
    <span className="tooltip-guide__indiya-brand-look" aria-hidden>
      인디야
    </span>
  );
}

/** 말풍선 안 — 「기준 검수」primary 버튼 */
export function CriteriaRunBtnLook() {
  return (
    <span className="tooltip-guide__run-btn-look" aria-hidden>
      기준 검수
    </span>
  );
}

/** 말풍선 안 — 「검수 결과 다운로드」secondary 버튼 */
export function ExportResultsBtnLook() {
  return (
    <span className="tooltip-guide__export-btn-look" aria-hidden>
      검수 결과 다운로드
    </span>
  );
}

/** 말풍선 안 — 툴바 「텍스트 수정」모드 */
export function TextEditModeLook() {
  return (
    <span className="tooltip-guide__toolbox-mode-look" aria-hidden>
      텍스트 수정
    </span>
  );
}

/** 말풍선 안 — 결과 칸 고딕 라벨 */
export function CriteriaSummaryLabel({ children }) {
  return (
    <span className="tooltip-guide__criteria-summary-label">{children}</span>
  );
}
