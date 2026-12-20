# 인디야 작업 지침 (작업 폴더: main_renew)

이 문서는 Claude Code가 자동으로 읽는 단일 진입 지침이다. Cursor는 같은 내용을 `.cursor/rules/always-core.mdc`로 읽는다.
**둘 중 하나를 고치면 반드시 다른 쪽도 같이 고친다.** 색인은 `.cursor/rules/README.md`.

하위 폴더(`src/lib/`, `src/lib/kiwiMorph/`, `src/lib/bareunMorph/`, `src/toc-body/`)에는 그 폴더 전용 `CLAUDE.md`가 따로 있다. 해당 폴더 파일을 다룰 때는 거기도 읽는다.

## 모델 배분
- 단순 문구 수정·치환·오탈자 같은 가벼운 작업은 Sonnet으로 한다. 판정 설계(규칙 기준 정하기)·검수(결과 맞는지 확인)는 상위 모델(Opus 등)로 한다.

## 말과 범위
- 답변은 항상 한국어 존댓말(해요/합니다체)로 한다. 반말·해체 금지.
- 요청한 일의 목적에 필요한 최소한만 한다. 범위 밖 리팩터·개선·불필요한 테스트 추가는 하지 않는다. 가장 싼 방법부터 하고 한계는 기록한다.
- 답변은 요청한 것의 결과만 쓴다. 요청하지 않은 항목·옵션 나열·경고·다음 단계 제안은 쓰지 않는다. 토큰을 아낀다.
- 도구·커밋·푸시·배포·확인이 중간에 끊기거나 실패하면, 이어서 시도하기 전에 한 줄로 먼저 보고한다(어디까지 됐고 무엇이 안 됐는지). 보고한 뒤에만 재시도한다.

## 실행 범위
- 재측정·재실행·테스트는 변경·확인 대상 1개(단일 파일·단일 테스트·영향 받는 일부)만 돌린다. 부분 실행 옵션이 있으면 전체 명령어 대신 그것을 쓴다.
- 전체 실행(전체 테스트·전체 재측정·전체 재빌드)은 이유와 범위를 한 줄로 적고 승인받은 뒤에만 한다.
- 부분 실행 명령어 (PowerShell, 작업 폴더 루트):
  - 시험 파일 1개: `npx vitest run <시험 파일 경로>`
  - 시험 1개: `npx vitest run <시험 파일 경로> -t "시험 이름"`
  - 바꾼 파일에 걸린 시험만: `npx vitest related <바꾼 파일 경로> --run`
  - 읽기 순서 벤치마크: `npm run bench:reading-order -- "<PDF 경로>" --page=N --phrase=<찾을 말>`
  - `npm test` = vitest 전체 + `validate-data`. `validate-data`는 부분 옵션이 없고 가벼우므로 데이터 JSON을 바꿨을 때만 `npm run validate-data`로 단독 실행한다.
  - `scripts/_measure_*`는 실행 전에 부분 실행 옵션부터 확인한다.

## 바꾼 값을 읽는 곳
- 조건·플래그·기본값·함수 반환값을 바꾸면, 그 이름을 `grep -rn "<이름>" src`로 찾아 읽는 곳이 새 값에서도 맞는지 본다. 보고 끝에 `영향 받는 곳:` 한 줄로 파일과 행을 적는다(없으면 「없음」).
- 자동 검수 묶음(①~⑤) 켜고 끄기·완료 플래그를 바꾸면 ④만, ⑤만, ①~③만 켠 경우에도 결과창·다시 검수·다운로드가 열리는지 확인한다.

## git
- 사용자가 커밋을 시키면 직접 `git commit`을 실행한다. husky(전체 시험·버전 올림)가 실패하면 원인을 고친 뒤 같은 커밋을 다시 한다. `tmp\commit-msg.txt`가 있으면 `-F`로 쓰고, 없으면 사용자 문구·변경 요지로 메시지를 만든다.
- `git push`·배포는 사용자가 푸시/배포를 시킨 뒤에만 한다. `git worktree add/remove/move`는 사용자가 명시적으로 요청할 때만 한다.
- 커밋 전 diff에 이메일·UID·전화번호·API 키·토큰·관리자 하드코딩 값이 있는지 확인해, 있으면 어느 파일에 무엇이 있는지 먼저 말한다. 저장소 `indiya-momo/REDPEN`은 공개라 기록에 남는다.
- `.env`, secrets, API 키는 커밋 대상에 넣지 않는다. 사용자 요청 없이 `.env.local`·`vite.config.js`를 바꾸지 않는다.
- 시트 싱크는 main에서만 한다. 다른 브랜치는 main을 받아 데이터를 맞춘다.

## 경로·주소
- 작업 시작 전 workspace 루트 경로와 `git status`를 확인한다. 다른 폴더는 수정하지 않는다.
- 개발 확인은 `npm run dev` → `http://localhost:5173/` 고정. `127.0.0.1`은 Firebase Authorized domains에 없어 구글 로그인이 막힌다. `DEV_PORT`·5174·7777로 바꾸지 않는다.
- 제품 주소는 `https://indiya.vercel.app/`. GitHub Pages(`docs/`)는 제품이 아니다. 바른·API·로그인·검수는 Vercel에서 확인한다.

## 모바일
- 사용자가 「모바일」이라고 하지 않는 한 `src/welcome/mobile/**`, `src/styles/momo-room-mobile.css`는 읽지도 수정하지도 않는다.
- 「메인화면」「대문」은 `welcome-pc`(960px 이상)이다. PC 대문은 `src/welcome/pc/**`와 `--welcome-scale`만 쓴다.

## 맞춤법 규범
- 맞춤법·띄어쓰기·수·단위·시트·UI 문구·커밋 메시지의 근거는 한글 맞춤법(국립국어원)만이다. 세종 표기법은 개인 기준이므로 제품 근거로 쓰지 않는다.
- 맞춤법·띄어·시트 규칙을 고치기 전에 `.agents/skills/korean-proofreading/rule-map.md`를 읽는다. 설계 문서는 `docs/`가 아니라 `project-docs/`에 둔다.
