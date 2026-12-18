/**
 * 둘러보기(게스트) 작업 가이드 말풍선 문구.
 * 로그인 온보딩 문구는 workGuideMessagesMember.jsx — 여기서 가져오지 않는다.
 * 문구의 「/」는 줄바꿈. 버튼·탭·기능 이름은 UI 칩/버튼 크롬.
 */
import {
  AutoCheckTabChip,
  CriteriaRunBtnLook,
  CriteriaSummaryLabel,
  DirectEditTabChip,
  ManualListAddBtnLook,
} from './workGuideMessageUi.jsx';

/** 1 — 자동 검수·기준 검수 */
export function LeftCriteriaMessage() {
  return (
    <>
      나는 검수냥 모모! 만나서 반갑다냥
      <br />
      <AutoCheckTabChip /> 탭에서 <CriteriaRunBtnLook />를 눌러보라냥
      <br />
      AI 대신 코드로 작동한다냥
    </>
  );
}

/** 기준 검수 안내는 1번에 합침 */
export function SpellingStartCheckMessage() {
  return null;
}

/** 2 — 첫 검수 결과 */
export function FirstResultMessage() {
  return (
    <>
      검수가 완료되었다냥!
      <br />
      왼쪽은 결과창 오른쪽은 원고창,
      <br />
      <span className="tooltip-guide__pdf-highlight-look">하이라이트</span>를
      클릭하면 설명이 나온다냥
    </>
  );
}

/** 3 — ⑤ 표기 통일 */
export function ConsistencyIntroMessage() {
  return (
    <>
      <CriteriaSummaryLabel>표기 통일</CriteriaSummaryLabel>은 원고에서 자동으로
      찾는 기능이다냥 반영할 사항은 <ManualListAddBtnLook /> 를 누르라냥
    </>
  );
}

/** 4 — 직접 편집·다운로드 */
export function DirectWorkToolboxMessage() {
  return (
    <>
      <DirectEditTabChip /> 탭에서는 툴바에서 편집할 수 있다냥 수정 리스트를
      PDF로 다운받아서 인디자인으로 실행하면 반자동으로 반영된다냥, 편집배열표는
      엑셀로 다운받기를 추천한다냥
    </>
  );
}

/** 다운로드 안내는 4번에 합침 */
export function RuleSetSaveMessage() {
  return null;
}

/** 5 — 프로젝트 저장 */
export function ProjectSaveMessage() {
  return (
    <>
      작업한 내용은 프로젝트로 저장할 수 있다냥 여러 기능을 활용하면 편집이 훨씬
      편해질 거다냥 이제 인디야에서 만나자냥
    </>
  );
}

/** @deprecated 둘러보기 7번은 ProjectSaveMessage */
export function WorkExitMessage() {
  return <ProjectSaveMessage />;
}

/** 회원 전용 컴포넌트 자리 — 둘러보기 체인에서는 쓰지 않음 */
export function SpellingTabIntroMessage() {
  return null;
}

export function ConsistencyUnifyPinMessage() {
  return null;
}

export function ConsistencyLiteralFindMessage() {
  return null;
}

export function AuxiliaryVerbMessage() {
  return null;
}
