# rule-map (초안)

맞춤법·띄어쓰기 규칙을 고치기 전에 이 표를 본다. 조항 전문은 `src/lib/hangulOrthographyArticles.js`, 묶음 목록은 `src/lib/spacingFolderBundles.js`.

**범위:** 띄어쓰기 폴더 + 시트 쪽만. 표기 통일·형태소·본조는 아직 없음.

**칸:** 모듈마다 한 행. 묶음 id는 칸 하나(`spacingFolderBundles.js`를 베끼지 않고 가리키기만 함). 기능 = 화면 탭·폴더. 조항 = 파일에 적힌 것만(없으면 미확인). 상태 = 검수에 쓰임 / 안 쓰임. 띄어쓰기 표는 기능 칸 대신 머리 줄로 적음.

코드와 화면 라벨이 어긋난 곳은 **고치지 않고 비고에 기록**한다.

---

## 띄어쓰기 묶음 모듈

화면은 모두 **맞춤법 탭 · 맞춤법 규칙 · 띄어쓰기**. 체크박스는 묶음 단위다.

| 모듈 | 경로 | 묶음 | 조항 | 상태 | 연관 | 비고 |
|------|------|------|------|------|------|------|
| numeral | `src/lib/numeralSpacing.js` | numberUnit | 44 | 쓰임 | | 묶음 라벨 「수·단위 [43항]」에 44항이 없음. 기록만. |
| man-eok-jo | `src/lib/manEokJoSpacing.js` | numberUnit | 44 | 쓰임 | | 위와 같음. |
| digit-unit | `src/lib/digitUnitSpacing.js` | numberUnit | 43 | 쓰임 | | 깨진 참조: 파일 `@see docs/superpowers/specs/2026-11-19-digit-unit-hangul-guard-design.md`. 주석은 지금 고치지 않음. |
| adnominal-dep | `src/lib/adnominalDependentNoun.js` | dependentRieulKka | 42 | 쓰임 | | |
| n-ji | `src/lib/nJiDurationSpacing.js` | dependentRieulKka | 미확인 | 쓰임 | | 파일에 항 번호 없음. |
| n-ba | `src/lib/nBaDependentNoun.js` | dependentRieulKka | 미확인 | 쓰임 | | 파일에 항 번호 없음. |
| rieul-kka | `src/lib/rieulKkaBodaSpacing.js` | dependentRieulKka | 47(파일) / 42(묶음 라벨) 불일치 | 쓰임 | | 어느 쪽이 맞는지는 `hangulOrthographyArticles.js` 원문으로 확인하기 전. 고치지 않음. |
| punct | `src/lib/punctSpacing.js` | punct | 부록 | 쓰임 | | 「한글 맞춤법」 부록(문장 부호). |
| punct-pair | `src/lib/punctuationPairSpacing.js` | punct | 미확인 | 쓰임 | | 같은 파일. 짝 맞춤. |
| punct-shape | `src/lib/punctuationPairSpacing.js` | punct | 미확인 | 쓰임 | | 같은 파일. 기호 모양. |
| non-aeo-aux | `src/lib/nonAeoAuxSpacing.js` | nonAeoAux | 47 | 쓰임 | | |
| unlisted-noun-noun | `src/lib/unlistedPosNounSpacing.js` | unlistedNounNoun | 2 | 쓰임 | | 제2항 세 모듈 중 하나. 아래 dictAutoSearch·determinerNounSpacing과 조항이 같음. |

묶음 밖 레지스트리(`spacingCategoryRegistry.js`)에만 있는 모듈:

| 모듈 | 경로 | 묶음 | 조항 | 상태 | 연관 | 비고 |
|------|------|------|------|------|------|------|
| noun-pred | `src/lib/nounPredicateSpacing.js` | (없음) | 미확인 | 안 쓰임 | | 화면 없음. 검수 경로에 없음. |
| han-beon | `src/lib/hanBeonSpacing.js` | (없음) | 미확인 | 안 쓰임 | | 화면 없음. 검수 경로에 없음. |
| daeum-nal | `src/lib/daeumNalSpacing.js` | (없음) | 미확인 | 안 쓰임 | | 화면 없음. 검수 경로에 없음. |
| official-aux | `src/lib/officialAuxSpacing.js` | (없음) | 47 | 안 쓰임 | | 화면 없음. 검수 경로에 없음. 파일 팁은 47항. |

---

## 제2항 모듈 (세 행)

`unlisted-noun-noun`은 위 묶음 표와 같은 모듈이다. 여기 다시 두지 않는다.

| 모듈 | 경로 | 묶음 | 조항 | 기능 | 상태 | 연관 | 비고 |
|------|------|------|------|------|------|------|------|
| dictAutoSearch | `src/lib/dictAutoSearch.js` | (없음) | 2 | 맞춤법 탭 · 맞춤법 규칙 · 표준국어대사전 등재(명사) | 쓰임 | 시트 「표준국어대사전 등재(명사)」 | 화면이 세 곳이라 자세한 위치는 이 칸. (1) 맞춤법 규칙 · 표준국어대사전 등재(명사) 「사전 자동 검색(명사)」 (2) 같은 탭 · 표준국어대사전 등재(대명사) 「사전 자동 검색(대명사)」 (3) 편집자 검토 필요 · 띄어쓰기로 뜻이 달라지는 경우(명사) 「사전 자동 검색(뜻 갈림)」 |
| determinerNounSpacing | `src/lib/determinerNounSpacing.js` | (없음) | 2 | 화면 없음 | 안 쓰임 | | 레지스트리·묶음·체크리스트에 없음. 테스트만. |

---

## 시트 폴더

조항이 전부 미확인이라 JSON·패널 단위로 세 행만 둔다. 조항이 확인된 폴더가 생기면 그 폴더만 행으로 뺀다.

| 원본 | 화면 패널 | 폴더 | 조항 | 상태 | 연관 |
|------|-----------|------|------|------|------|
| `src/data/spelling-rules.json` | 맞춤법 탭 · 맞춤법 규칙 | 표준국어대사전 등재(명사) · 표준국어대사전 등재(대명사) · 표준국어대사전 등재(동사 · 형용사) · 잘못된 표현(명사) · 잘못된 표현(동사 · 형용사) · 잘못된 표현(그 외) · 교육부 개정 용어 | 미확인 | 쓰임 | dictAutoSearch.js — 「표준국어대사전 등재(명사)」 폴더에 같이 표시 |
| `src/data/spelling-rules.json` | 맞춤법 탭 · 외래어 표기법 | 외래어 표기법(영어) · 외래어 표기법(프랑스어 · 독일어) · 외래어 표기법(그 외) | 미확인 | 쓰임 | |
| `src/data/caution-rules.json` | 맞춤법 탭 · 편집자 검토 필요 | 붙여 쓰는 경우 · 띄어 쓰는 경우 · 앞말에 따라 띄어쓰기가 달라지는 경우 · 띄어쓰기로 뜻이 달라지는 경우(용언 등) · 띄어쓰기로 뜻이 달라지는 경우(명사) · 헷갈리기 쉬운 경우 | 미확인 | 쓰임 | dictAutoSearch.js 뜻 갈림 토글이 「띄어쓰기로 뜻이 달라지는 경우(명사)」에 있음 |

---

## 데이터

| 모듈 | 경로 | 상태 | 연관 | 비고 |
|------|------|------|------|------|
| listedNounJoinExcept | `src/lib/listedNounJoinExcept.js` | 쓰임 (목록) | dictAutoSearch.js | 데이터. 코드 안 닫힌 목록. 사전 자동 검색(명사·대명사)이 같이 봄. |

---

## 깨진 참조 (표 항목 아님 · 기록만)

`docs/`는 배포 산출물이다. 배포 커밋 `0852a021`이 그 폴더를 비우면서 설계 문서가 지워졌다. 작업 폴더·예전 클론에도 파일로 남아 있지 않다. 코드 주석은 지금 고치지 않는다.

| 코드 | 가리키는 경로 |
|------|----------------|
| `src/lib/spacingFolderBundles.js` | `docs/superpowers/specs/2026-11-19-spacing-folder-in-spelling-tab-design.md` |
| `src/lib/spacingFolderCheck.js` | 위와 같음 |
| `src/lib/digitUnitSpacing.js` | `docs/superpowers/specs/2026-11-19-digit-unit-hangul-guard-design.md` |

이후 설계 문서는 `project-docs/`에 둔다.
