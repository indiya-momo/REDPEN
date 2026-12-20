# Cursor project rules (작업 폴더: 바탕화면 `main_renew`)

Claude Code는 루트 `CLAUDE.md`(이 문서들과 같은 내용 요약)와, `src/lib/`·`src/lib/kiwiMorph/`·`src/lib/bareunMorph/`·`src/toc-body/`의 폴더별 `CLAUDE.md`를 읽는다. `always-core.mdc`를 고치면 루트 `CLAUDE.md`도 같이 고친다.

## 항상 적용 (`alwaysApply: true`)

| 파일 | 내용 |
|------|------|
| `always-core.mdc` | 존댓말, 최소 범위·결과만, 부분 실행, 커밋·푸시 금지, 경로·주소, 모바일 금지, 맞춤법 규범 |
| `obey-user-instruction.mdc` | 사용자 지시 우선 |
| `user-goal-no-narrow.mdc` | 목표 축소 금지 · 샘플 먼저 (목표·성공 기준이 적힌 요청, 비용 큰 작업에만 양식) |
| `structure-before-symptom.mdc` | 표기 통일 Preview 등 구조 먼저 |
| `user-work-form.mdc` | 사용자가 붙이거나 실행할 산출물 형태 |
| `format-interop-golden-gate.mdc` | 외부 포맷·변환은 골든 대조 |
| `internal-engine-first.mdc` | 제품 내부 엔진 우선(PDF·HWP 등 우회 금지) |
| `ask-before-user-pc.mdc` | 사용자 PC(바탕화면·실제 Chrome·다른 앱)를 직접 쓰기 전 허락 |

## 파일을 열 때만 (`globs`)

| 파일 | 대상 |
|------|------|
| `beta-freeze.mdc` | `ruleEngine.js`, `cautionRules.js`, `MainScreen.jsx`, `App.jsx`, `index.css`, `docs/**` |
| `panel-left-ui-chrome.mdc` | 좌측 패널 CSS·기준 카드·run-row 버튼 |
| `pc-welcome-momo.mdc` | welcome-pc·MainScreen·momo-room |
| `mypage-project-hub-split.mdc` | 마이페이지 프로젝트 허브 |
| `shared-policy-functions.mdc` | `unify*` 공유 정책 함수 |
| `unify-noise-list.mdc` | 표기통일 잡음 리스트 |

## 작업 종류에 따라 (`alwaysApply: false`, description 기반)

| 파일 | 때 |
|------|----|
| `sheet-sync-all.mdc` | 시트 싱크 요청 |
| `sheet-finds-paste.mdc` | 시트 finds를 줄 때 |
| `vite-env-flag-commands.mdc` | `VITE_*` 플래그 안내 |

2026-12-03 정리 때 `always-core.mdc`로 합친 규칙 파일(`dev-localhost-5173`, `korean-honorific`, `korean-proofreading-index`, `mobile-worktree-pointer`, `pc-forbid-mobile`, `pre-commit-sensitive-check`, `product-url-vercel`, `report-mid-failure`, `hangul-orthography-not-sejong`)은 `tmp/_to_delete/cursor-rules-2026-12-03/`에 있다.

모바일 worktree(`pdf-publish-proofread-mobile`)에는 별도 `.cursor/rules/`가 있다.

## User Rules에 추가 권장 (Cursor Settings → Rules)

```
- 답변은 항상 한국어.
- workspace 경로 확인 후 그 폴더만 수정.
- 모바일(welcome-mo)은 모바일 worktree에서만; PC worktree에서는 금지.
```
