/**
 * 로그인 온보딩 작업 가이드 말풍선 문구.
 * 둘러보기 문구는 workGuideMessagesGuest.jsx — 여기서 가져오지 않는다.
 */
import { Check, FilePlus, LogOut, MessageSquare, Save } from 'lucide-react';
import { AUXILIARY_VERB_FEATURE_LABEL } from './bonBojoRules.js';
import { ConsistencyTabChip, FindBtnLook, SeriesSpacingBtnsLook, SpellingTabChip } from './workGuideMessageUi.jsx';

/** 0 — 맞춤법 탭·외래어 소개 */
export function SpellingTabIntroMessage() {
  return (
    <>
      교정냥 &apos;모모&apos;다냥
      <br />
      먼저 <SpellingTabChip /> 탭을 소개한다냥
      <br />
      <span className="tooltip-guide__gothic-label">외래어 표기</span>는
      무제한이다냥
      <br />
      필요한 만큼 마음껏 사용하라냥
    </>
  );
}

/** 1 — 검수 기준 */
export function LeftCriteriaMessage() {
  return (
    <>
      <span className="tooltip-guide__gothic-label">편집자 검토 필요</span>,{' '}
      <span className="tooltip-guide__gothic-label">맞춤법 규칙</span>이다냥
      <br />
      <span className="tooltip-guide__folder-icon" aria-hidden>
        📁
      </span>{' '}
      클릭하면 맞춤법 기준을 볼 수 있고
      <br />
      기준을 누르면{' '}
      <span className="tooltip-guide__explain-badge">설명</span>이 나온다냥
      <br />
      <span
        className="tooltip-guide__checkbox-look tooltip-guide__checkbox-look--checked"
        aria-hidden
      >
        <Check size={10} strokeWidth={3} />
      </span>{' '}
      로 넣고 뺄 수 있다냥!
    </>
  );
}

/**
 * 1b — 업로드 (옛 0).
 * 회원 체인에서만 사용. 둘러보기 1b(SPELLING_START_CHECK)와 별개.
 */
export function PreUploadMessage() {
  return (
    <>
      인디야는 브라우저 프로그램(웹앱)이라
      <br />
      PDF 파일은 서버에 올라가지 않는다냥
      <br />
      분석용 문장은 외부 분석 서버로 보내진다냥
      <br />
      유료 검수 결과 문구는 저장된다냥
      <br />
      업로드 후 설명을 계속한다냥
    </>
  );
}

/**
 * 업로드 직후 — 기준 검수 안내.
 * 둘러보기 SpellingStartCheckMessage 와 문구·시점 모두 다름.
 */
export function SpellingStartCheckMessage() {
  return (
    <>
      업로드 성공!
      <br />
      이제 <span className="tooltip-guide__gothic-label">편집자 검토 필요</span>,{' '}
      <span className="tooltip-guide__gothic-label">맞춤법 규칙</span>,{' '}
      <span className="tooltip-guide__gothic-label">외래어 표기법</span>
      <br />
      세 가지 체크박스에서 적용할 기준을 확인하고
      <br />
      <span className="tooltip-guide__run-btn-look">기준 검수</span>를 해
      보자냥
    </>
  );
}

export function FirstResultMessage() {
  return (
    <>
      왼쪽은 결과창, 오른쪽은 원고창이다냥
      <br />
      위{' '}
      <span
        className="tooltip-guide__inline-real-btn pdf-zoom-bar"
        aria-hidden
      >
        <span className="pdf-zoom-bar__btn">
          <span className="pdf-zoom-bar__sign">−</span>
        </span>
        <span className="pdf-zoom-bar__btn">
          <span className="pdf-zoom-bar__sign">+</span>
        </span>
      </span>
      로 크기를 조절할 수 있고
      <br />
      아래{' '}
      <span
        className="tooltip-guide__inline-real-btn tooltip-guide__pdf-page-nav-look"
        aria-hidden
      >
        <span className="pdf-preview-bar__nav">◀</span>
        <span className="pdf-preview-bar__nav">▶</span>
      </span>
      로 페이지를 이동할 수 있다냥
    </>
  );
}

/** @param {{ literalAddClicked?: boolean }} _props */
export function ConsistencyIntroMessage(_props = {}) {
  return (
    <>
      <ConsistencyTabChip /> 고민이었다면 ✋
      <br />
      <span className="tooltip-guide__criteria-summary-label">
        표기 통일 추천
      </span>
      은 원고에서 자동으로!
      <br />
      통일이 필요한 단어를 <FindBtnLook /> 제안한다냥
      <br />
      좋은 기능이니 꼭 활용해달라냥
    </>
  );
}

export function ConsistencyUnifyPinMessage() {
  return (
    <>
      표기 통일이 필요한 페이지를 볼 수 있고
      <br />
      <SeriesSpacingBtnsLook /> 하나를 결정하면
      <br />
      원고에 자동으로 반영된다냥
    </>
  );
}

/** 둘러보기 전용 — 로그인 온보딩 체인에서는 쓰지 않음 */
export function ConsistencyLiteralFindMessage() {
  return null;
}

export function AuxiliaryVerbMessage() {
  return (
    <>
      <span className="tooltip-guide__gothic-label">
        {AUXILIARY_VERB_FEATURE_LABEL}
      </span>
      <br />
      집사가 많이 고민했던 부분인데
      <br />
      「한글 맞춤법」 기준으로 정리했다냥
      <br />
      필요에 따라{' '}
      <span
        className="tooltip-guide__checkbox-look tooltip-guide__checkbox-look--checked"
        aria-hidden
      >
        <Check size={10} strokeWidth={3} />
      </span>
      해서 쓰라냥
    </>
  );
}

export function RuleSetSaveMessage() {
  return (
    <>
      <span className="tooltip-guide__message-line">
        <span className="tooltip-guide__export-btn-look">검수 결과 다운받기</span>
        도 가능하다냥
      </span>
      <span className="tooltip-guide__message-line">
        선택한 검수 기준에 이름을 붙여
      </span>
      <span className="tooltip-guide__message-line">
        프로젝트로{' '}
        <span className="tooltip-guide__save-rules-btn-look" aria-hidden>
          <Save size={16} strokeWidth={2} />
        </span>{' '}
        하면
      </span>
      <span className="tooltip-guide__message-line">
        같은 기준으로 편집을 계속할 수 있다냥
      </span>
    </>
  );
}

export function WorkExitMessage() {
  return (
    <>
      <span className="tooltip-guide__message-line">
        <span className="tooltip-guide__aux-btn-look">
          <FilePlus
            size={16}
            strokeWidth={2}
            aria-hidden
            className="tooltip-guide__aux-btn-look__icon"
          />
          새 업로드
        </span>
        와{' '}
        <span className="tooltip-guide__aux-btn-look">
          <LogOut
            size={16}
            strokeWidth={2}
            aria-hidden
            className="tooltip-guide__aux-btn-look__icon"
          />
          로그아웃
        </span>
        은 여기에서
      </span>
      <span className="tooltip-guide__message-line">
        인디야가 도움이 되었는지 궁금하다냥
      </span>
      <span className="tooltip-guide__message-line">
        <span className="tooltip-guide__feedback-btn-look">
          <MessageSquare
            size={18}
            aria-hidden
            className="tooltip-guide__feedback-btn-look__icon"
          />
          피드백
        </span>
        을 보내면
      </span>
      <span className="tooltip-guide__message-line">
        검수 쿠폰을 선물한다냥!
      </span>
    </>
  );
}
