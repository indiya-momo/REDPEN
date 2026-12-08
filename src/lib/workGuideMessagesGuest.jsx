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
  ExportResultsBtnLook,
  ManualListAddBtnLook,
  TextEditModeLook,
} from './workGuideMessageUi.jsx';

/** 1 — 자동 검수 탭 소개 */
export function LeftCriteriaMessage() {
  return (
    <>
      나는 검수냥 &apos;모모&apos; 만나서 반갑다냥
      <br />
      먼저 <AutoCheckTabChip /> 탭이다냥
      <br />
      5단계를 브라우저에서 한 번에 검수할 수 있다냥(원고가 서버에 올라가지 않는다냥)
    </>
  );
}

/** 2 — 기준 검수 안내 (확인 버튼 없음) */
export function SpellingStartCheckMessage() {
  return (
    <>
      <CriteriaSummaryLabel>편집자 검토 필요</CriteriaSummaryLabel>{' '}
      <CriteriaSummaryLabel>맞춤법 규칙</CriteriaSummaryLabel>은 특히 결과를 직접
      확인해달라냥(AI가 판정하지 않는다냥)
      <br />
      📁 누르면 설명도 볼 수 있다냥
      <br />
      <CriteriaRunBtnLook />를 시작해 보자냥
    </>
  );
}

/** 3 — 첫 검수 결과 */
export function FirstResultMessage() {
  return (
    <>
      검수가 완료되었다냥!
      <br />
      왼쪽은 결과창, 오른쪽은 원고창,
      <br />
      <span className="tooltip-guide__pdf-highlight-look">하이라이트</span>를
      클릭하면
      <br />
      기준에 대한 <span className="tooltip-guide__explain-badge">설명</span>이
      나온다냥
      <br />
      스크롤하며 천천히 살펴보라냥
    </>
  );
}

/** 4 — ⑤ 표기 통일 */
export function ConsistencyIntroMessage() {
  return (
    <>
      <CriteriaSummaryLabel>표기 통일</CriteriaSummaryLabel>은 원고에서 자동으로
      <br />
      통일이 필요한 단어를 찾아 제안한다냥✋
      <br />
      정말 편하니 꼭 활용하라냥
      <br />
      반영할 사항은 <ManualListAddBtnLook /> 를 누르라냥
    </>
  );
}

/** 5 — 직접 편집 탭 툴바 */
export function DirectWorkToolboxMessage() {
  return (
    <>
      이제 <DirectEditTabChip /> 탭으로 가보자냥
      <br />
      툴바에서는 4가지 편집을 할 수 있다냥
      <br />
      붙임과 띄움, 내용 교체는 <TextEditModeLook />이다냥
    </>
  );
}

/** 6 — 검수 결과 다운로드 */
export function RuleSetSaveMessage() {
  return (
    <>
      수정 리스트에 추가해서 원고에 반영되었다면
      <br />
      <ExportResultsBtnLook />하라냥
      <br />
      PDF로 다운받아서 인디자인으로 실행하면
      <br />
      반자동으로 반영된다냥
    </>
  );
}

/** 7 — 프로젝트 저장 (로그아웃 문구 합침) */
export function ProjectSaveMessage() {
  return (
    <>
      작업한 내용은 프로젝트로 저장할 수 있다냥
      <br />
      처음은 어색해도, 조금씩 해보면
      <br />
      편집이 훨씬 편해질 거다냥
      <br />
      로그아웃 후 인디야에서 만나자냥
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
