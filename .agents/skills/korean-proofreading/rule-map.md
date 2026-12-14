# rule-map (초안)

맞춤법·띄어쓰기 규칙을 고치기 전에 이 표를 본다. 조항 전문은 `src/lib/hangulOrthographyArticles.js`, 묶음 목록은 `src/lib/spacingFolderBundles.js`.

**범위:** 띄어쓰기 폴더 + 시트 + 표기 통일(검수 모듈) + 형태소 진입(Kiwi·바른) + 본조(검수 모듈) + 사전 색인(`stdictPosIndex`).

**칸:** 모듈마다 한 행. 묶음 id는 칸 하나(`spacingFolderBundles.js`를 베끼지 않고 가리키기만 함). 기능 = 화면 탭·폴더. 조항 = 파일에 적힌 것만(없으면 미확인). 표기 통일은 해당 없음. 상태 = 검수에 쓰임 / 안 쓰임. 띄어쓰기 표는 기능 칸 대신 머리 줄로 적음.

코드와 화면 라벨이 어긋난 곳은 **고치지 않고 비고에 기록**한다.

형태소(kiwiMorph, bareunMorph)는 판정 규칙이 아니라 도구다. 파일마다 행을 두지 않고 진입점 두 행만 둔다. 형태소를 쓰는 판정 모듈은 연관 칸에서 그 두 행을 가리킨다.

---

## 띄어쓰기 묶음 모듈

화면은 모두 **맞춤법 탭 · 맞춤법 규칙 · 띄어쓰기**. 체크박스는 묶음 단위다.

| 모듈 | 경로 | 묶음 | 조항 | 상태 | 연관 | 비고 |
|------|------|------|------|------|------|------|
| numeral | `src/lib/numeralSpacing.js` | numberUnit | 44 | 쓰임 | | 묶음 라벨 「수·단위 [43항]」에 44항이 없음. 기록만. |
| man-eok-jo | `src/lib/manEokJoSpacing.js` | numberUnit | 44 | 쓰임 | | 위와 같음. |
| digit-unit | `src/lib/digitUnitSpacing.js` | numberUnit | 43 | 쓰임 | | 아라비아↔단위 + 관형사(첫 등)+숫자 붙여 씀(「첫6주」→「첫 6주」). 깨진 참조: 파일 `@see docs/superpowers/specs/2026-11-19-digit-unit-hangul-guard-design.md`. |
| adnominal-dep | `src/lib/adnominalDependentNoun.js` | dependentRieulKka | 42 | 쓰임 | kiwi, 바른, stdictPosIndex | |
| n-ji | `src/lib/nJiDurationSpacing.js` | dependentRieulKka | 미확인 | 쓰임 | | 파일에 항 번호 없음. |
| n-ba | `src/lib/nBaDependentNoun.js` | dependentRieulKka | 미확인 | 쓰임 | | 파일에 항 번호 없음. |
| rieul-kka | `src/lib/rieulKkaBodaSpacing.js` | dependentRieulKka | 47(파일) / 42(묶음 라벨) 불일치 | 쓰임 | | 어느 쪽이 맞는지는 `hangulOrthographyArticles.js` 원문으로 확인하기 전. 고치지 않음. |
| punct | `src/lib/punctSpacing.js` | punct | 부록 | 쓰임 | kiwi, 바른 | 「한글 맞춤법」 부록(문장 부호). |
| punct-pair | `src/lib/punctuationPairSpacing.js` | punct | 미확인 | 쓰임 | | 같은 파일. 짝 맞춤. |
| punct-shape | `src/lib/punctuationPairSpacing.js` | punct | 미확인 | 쓰임 | | 같은 파일. 기호 모양. |
| non-aeo-aux | `src/lib/nonAeoAuxSpacing.js` | nonAeoAux | 47 | 쓰임 | kiwi, 바른, auxiliaryNonAeoSpace | |
| unlisted-noun-noun | `src/lib/unlistedPosNounSpacing.js` | unlistedNounNoun | 2 | 쓰임 | stdictPosIndex | 제2항 세 모듈 중 하나. 아래 dictAutoSearch·determinerNounSpacing과 조항이 같음. |
| josa-attach | `src/lib/josaAttachSpacing.js` | josaAttach | 41 | 쓰임 | stdictPosIndex | ③ 「붙여 쓰는 경우」에서 올림. 띄어 쓴 투성이·커녕·가량·쯤·처럼·에서부터. 앞말 명사(가량·쯤은 수사·숫자). 「밖에」는 보조사/명사 밖+에 갈림이라 안 올림. |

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
| dictAutoSearch | `src/lib/dictAutoSearch.js` | (없음) | 2 | 맞춤법 탭 · 맞춤법 규칙 · 표준국어대사전 등재(명사) | 쓰임 | 시트 「표준국어대사전 등재(명사)」, kiwi, 바른, stdictPosIndex | 화면이 세 곳이라 자세한 위치는 이 칸. (1) 맞춤법 규칙 · 표준국어대사전 등재(명사) 「사전 자동 검색(명사)」 (2) 같은 탭 · 표준국어대사전 등재(대명사) 「사전 자동 검색(대명사)」 (3) 편집자 검토 필요 · 띄어쓰기로 뜻이 달라지는 경우(명사) 「사전 자동 검색(뜻 갈림)」. 마지막 조각 형태소는 `dictAutoSearchMorph.js`(이 표에 행 없음, dictAutoSearch가 씀). 붙여 쓰기(명사·대명사)는 조각·붙인 꼴이 조사·수사 동음이면 내지 않음(이 네). 뜻 갈림은 그대로. 뒤 조각 「자」+자다 활용(자지·자고·자는·자도·자기)은 제외. |
| unlisted-compound-noun-caution | `src/lib/unlistedCompoundNounCaution.js` | (없음 · 편집자 검토 토글) | 2 | 쓰임 | stdictPosIndex | 편집자 검토 · 「띄어 쓰는 경우」 「사전에 없는 복합명사 붙임(검토)」 기본 끔. 이분·검토만(제50항·붙여 써도 됨). 카드 라벨 「띄움, 붙임」. 문서 내 줄기 최소 4회(그 미만은 설계상 범위 밖). ⑤와 한글만 같은 편집자 검토는 ③에서 빼고 ⑤에만 둠. |
| determinerNounSpacing | `src/lib/determinerNounSpacing.js` | (없음) | 2 | 화면 없음 | 안 쓰임 | | 레지스트리·묶음·체크리스트에 없음. 테스트만. |

---

## 형태소 도구

판정 규칙이 아니다. kiwiMorph·bareunMorph **파일마다 행을 두지 않는다.** 진입점 두 행만 둔다. 테스트·러너(`loadNode.js`, `serverRunner.js` 등)는 행 없음.

캐시 채우기 코드(`kiwiMorph/fillRemoteCache.js`)는 로컬 Kiwi → Kiwi 서버 → 바른 순이다. 11월 30일 결정은 「브라우저 Kiwi, 안 되면 바른」이다. Kiwi 서버 단계가 개발용인지는 확인 전. 차이는 비고에만 적는다.

| 모듈 | 경로 | 묶음 | 조항 | 상태 | 연관 | 비고 |
|------|------|------|------|------|------|------|
| kiwi | `src/lib/kiwiMorph/analyze.js` | (없음) | (도구) | 쓰임 | 바른 | Kiwi 실패 시 바른. 판정 규칙 아님. 11월 30일 결정 「브라우저 Kiwi, 안 되면 바른」. 코드 캐시는 로컬 Kiwi → Kiwi 서버 → 바른. |
| 바른 | `src/lib/bareunMorph/prefetch.js` | (없음) | (도구) | 쓰임 | kiwi | Kiwi 실패 시 바른. 판정 규칙 아님. 11월 30일 결정 「브라우저 Kiwi, 안 되면 바른」. 코드 캐시는 로컬 Kiwi → Kiwi 서버 → 바른. |

---

## 표기 통일

화면은 **표기 통일 탭 · 표기 통일 추천**이다. 검수 종류 탭 글자는 「표기 통일」(`workTab === 'consistency'`). 테스트·SLM 러너·벤치·코퍼스는 행 없음.

| 모듈 | 경로 | 묶음 | 조항 | 기능 | 상태 | 연관 | 비고 |
|------|------|------|------|------|------|------|------|
| unifyCandidateDiscover | `src/lib/unifyCandidateDiscover.js` | (없음) | 해당 없음 | 표기 통일 탭 · 표기 통일 추천 | 쓰임 | kiwi, 바른, stdictPosIndex, unifyCandidateNormalize | 1차 찾기. |
| unifyCandidateNormalize | `src/lib/unifyCandidateNormalize.js` | (없음) | 해당 없음 | 표기 통일 탭 · 표기 통일 추천 | 쓰임 | unifyArt46MonoAllow, unifyDigitCountUnit | 띄움/붙임 정규화·유효. 띄움 어절 ≥2음절 가드. |
| unifyArt46MonoAllow | `src/lib/unifyArt46MonoAllow.js` | 제46항 | 해당 없음 | 표기 통일 탭 · 표기 통일 추천 | 쓰임 | | 단음절 연이음 허용 쌍만 ≥2음절 가드 우회. 뜻 갈림(한번·잘못·또한) 제외. 「잘 할」은 조항 예시가 아니라 사용자 지정 1차(같은 꼴). 더할·못할 등은 미포함. |
| unifyCandidateGrouping | `src/lib/unifyCandidateGrouping.js` | (없음) | 해당 없음 | 표기 통일 탭 · 표기 통일 추천 | 쓰임 | | 계열 묶음. |
| unifyCandidateCollapse | `src/lib/unifyCandidateCollapse.js` | (없음) | 해당 없음 | 표기 통일 탭 · 표기 통일 추천 | 쓰임 | | 이형태 클러스터 합침. |
| unifyCandidateSatellites | `src/lib/unifyCandidateSatellites.js` | (없음) | 해당 없음 | 표기 통일 탭 · 표기 통일 추천 | 쓰임 | unifyNoiseList | 위성. |
| unifyCandidateSeriesTrend | `src/lib/unifyCandidateSeriesTrend.js` | (없음) | 해당 없음 | 표기 통일 탭 · 표기 통일 추천 | 쓰임 | | 계열 경향. |
| unifyDependentNounGenitive | `src/lib/unifyDependentNounGenitive.js` | (없음) | 해당 없음 | 표기 통일 탭 · 표기 통일 추천 | 쓰임 | | 의존명사 속격 strip. |
| unifyFindListPipeline | `src/lib/unifyFindListPipeline.js` | (없음) | 해당 없음 | 표기 통일 탭 · 표기 통일 추천 | 쓰임 | | 목록 조립. 찾기 완료 후. |
| unifyPatternRule | `src/lib/unifyPatternRule.js` | (없음) | 해당 없음 | 표기 통일 탭 · 표기 통일 추천 | 쓰임 | | 2차 접두·접미 패턴. |
| unifyNoiseList | `src/lib/unifyNoiseList.js` | (없음) | 해당 없음 | 표기 통일 탭 · 표기 통일 추천 | 쓰임 | kiwi, bonBojoMorphPatterns | 1차 잡음. |
| unifyPredicateBucket | `src/lib/unifyPredicateBucket.js` | (없음) | 해당 없음 | 표기 통일 탭 · 표기 통일 추천 | 쓰임 | | @+조사+용언 묶음에서 뺌. |
| unifyJosaReviewSlm | `src/lib/unifyJosaReviewSlm/index.js` | (없음) | 해당 없음 | 표기 통일 탭 · 표기 통일 추천 | 쓰임 | kiwi | 조사 SLM. 러너 파일은 행 없음. |
| unifyPredicateReviewSlm | `src/lib/unifyPredicateReviewSlm/index.js` | (없음) | 해당 없음 | 표기 통일 탭 · 표기 통일 추천 | 쓰임 | | 용언 SLM. 러너 파일은 행 없음. |
| unifyStdictPos | `src/lib/unifyStdictPos.js` | (없음) | 해당 없음 | 표기 통일 탭 · 표기 통일 추천 | 쓰임 | stdictPosIndex | 사전 품사 마크. |
| unifyDictHeadword | `src/lib/unifyDictHeadword.js` | (없음) | 해당 없음 | 표기 통일 탭 · 표기 통일 추천 | 쓰임 | stdictPosIndex | 표제어 붙임·띄움. |
| unifyListStemTriage | `src/lib/unifyListStemTriage.js` | (없음) | 해당 없음 | 표기 통일 탭 · 표기 통일 추천 | 쓰임 | unifyDigitCountUnit | |
| unifySeriesMajorityPreselect | `src/lib/unifySeriesMajorityPreselect.js` | (없음) | 해당 없음 | 표기 통일 탭 · 표기 통일 추천 | 쓰임 | | 계열 다수 미리 선택. |
| unifySeriesSpacingUi | `src/lib/unifySeriesSpacingUi.js` | (없음) | 해당 없음 | 표기 통일 탭 · 표기 통일 추천 | 쓰임 | | 띄움·붙임 선택. |
| unifyNoiseDocSuffixOrphan | `src/lib/unifyNoiseDocSuffixOrphan.js` | (없음) | 해당 없음 | 표기 통일 탭 · 표기 통일 추천 | 쓰임 | | 문서 접미 고아. |
| unifyChosenToManualFindings | `src/lib/unifyChosenToManualFindings.js` | (없음) | 해당 없음 | 표기 통일 탭 · 수정 리스트 | 쓰임 | | 선택한 통일을 수정 리스트로. |
| unifyDigitCountUnit | `src/lib/unifyDigitCountUnit.js` | (없음) | 해당 없음 | 표기 통일 탭 · 표기 통일 추천 | 쓰임 | | 숫자+셈 단위. 맞춤법 오류가 아니라 통일 후보. |

안 쓰임:

| 모듈 | 경로 | 묶음 | 조항 | 기능 | 상태 | 연관 | 비고 |
|------|------|------|------|------|------|------|------|
| unifyNoisePhase2 | `src/lib/unifyNoisePhase2.js` | (없음) | 해당 없음 | 화면 없음 | 안 쓰임 | kiwi | 주석은 패널 진입인데 지금 검수 호출 없음. 테스트만. |

---

## 본조

화면은 **표기 통일 탭 · 본용언(-아/어) + 보조용언**이다. 시트 JSON은 `src/data/bon-bojo-rules.json`. 테스트는 행 없음.

| 모듈 | 경로 | 묶음 | 조항 | 기능 | 상태 | 연관 | 비고 |
|------|------|------|------|------|------|------|------|
| bonBojoRules | `src/lib/bonBojoRules.js` | (없음) | 미확인 | 표기 통일 탭 · 본용언(-아/어)+보조용언 | 쓰임 | | JSON 로더. 조항 URL만 있고 항 번호 없음. |
| defaultAuxiliaryVerbs | `src/lib/defaultAuxiliaryVerbs.js` | (없음) | 미확인 | 표기 통일 탭 · 본용언(-아/어)+보조용언 | 쓰임 | bonBojoRules, auxiliaryVerbPattern | 기본 본조 규칙. |
| auxiliaryVerbPattern | `src/lib/auxiliaryVerbPattern.js` | (없음) | 미확인 | 표기 통일 탭 · 본용언(-아/어)+보조용언 | 쓰임 | bonBojoRules | 1차 찾기 규칙. |
| auxiliaryVerbRegister | `src/lib/auxiliaryVerbRegister.js` | (없음) | 미확인 | 표기 통일 탭 · 본용언(-아/어)+보조용언 | 쓰임 | auxiliaryVerbPattern, bonBojoRules | 등록. |
| auxiliaryDictSolid | `src/lib/auxiliaryDictSolid.js` | (없음) | 미확인 | 표기 통일 탭 · 본용언(-아/어)+보조용언 | 쓰임 | kiwi, 바른, bonBojoRules | 사전 굳힘. |
| auxiliaryMorphFilter | `src/lib/auxiliaryMorphFilter.js` | (없음) | 미확인 | 표기 통일 탭 · 본용언(-아/어)+보조용언 | 쓰임 | kiwi, 바른 | 본조 형태소 오탐 걸러냄. |
| auxiliaryNonAeoSpace | `src/lib/auxiliaryNonAeoSpace.js` | (없음) | 미확인 | 표기 통일 탭 · 본용언(-아/어)+보조용언 | 쓰임 | kiwi, 바른, bonBojoRules, non-aeo-aux | 비아어 2차. |
| auxiliaryGluedFromSpaced | `src/lib/auxiliaryGluedFromSpaced.js` | (없음) | 미확인 | 표기 통일 탭 · 본용언(-아/어)+보조용언 | 쓰임 | auxiliaryMorphFilter | 1차와 같은 stem에서 붙임 표면. |
| bonBojoMorphPatterns | `src/lib/bonBojoMorphPatterns.js` | (없음) | 미확인 | 표기 통일 탭 · 본용언(-아/어)+보조용언 | 쓰임 | bonBojoRules, unifyNoiseList | 본보조 형태소 패턴 입구. |

안 쓰임:

| 모듈 | 경로 | 묶음 | 조항 | 기능 | 상태 | 연관 | 비고 |
|------|------|------|------|------|------|------|------|
| auxiliaryVerbDocStemScan | `src/lib/auxiliaryVerbDocStemScan.js` | (없음) | 미확인 | 화면 없음 | 안 쓰임 | | 테스트만. |

---

## 시트 폴더

조항이 전부 미확인이라 JSON·패널 단위로 세 행만 둔다. 조항이 확인된 폴더가 생기면 그 폴더만 행으로 뺀다.

| 원본 | 화면 패널 | 폴더 | 조항 | 상태 | 연관 |
|------|-----------|------|------|------|------|
| `src/data/spelling-rules.json` | 맞춤법 탭 · 맞춤법 규칙 | 표준국어대사전 등재(명사) · 표준국어대사전 등재(대명사) · 표준국어대사전 등재(동사 · 형용사) · 잘못된 표현(명사) · 잘못된 표현(동사 · 형용사) · 잘못된 표현(그 외) · 교육부 개정 용어 | 미확인 | 쓰임 | dictAutoSearch.js — 「표준국어대사전 등재(명사)」 폴더에 같이 표시 |
| `src/data/spelling-rules.json` | 맞춤법 탭 · 외래어 표기법 | 외래어 표기법(영어) · 외래어 표기법(프랑스어 · 독일어) · 외래어 표기법(그 외) | 미확인 | 쓰임 | |
| `src/data/caution-rules.json` | 맞춤법 탭 · 편집자 검토 필요 | 붙여 쓰는 경우 · 띄어 쓰는 경우 · 앞말에 따라 띄어쓰기가 달라지는 경우 · 띄어쓰기로 뜻이 달라지는 경우(용언 등) · 띄어쓰기로 뜻이 달라지는 경우(명사) · 헷갈리기 쉬운 경우 | 미확인 | 쓰임 | dictAutoSearch.js 뜻 갈림 토글이 「띄어쓰기로 뜻이 달라지는 경우(명사)」에 있음 |
| `src/data/bon-bojo-rules.json` | 표기 통일 탭 · 본용언(-아/어)+보조용언 | 시트 본조 항목 | 미확인 | 쓰임 | bonBojoRules.js |

### 시트에 행을 넣기 전에

2026-12-04 부산대 검사기 대조에서 확인한 것. 행을 넣기 전에 이미 잡히는지 먼저 본다.

- 지시 관형사 + 명사(그 다음 → 그다음, 그 전, 그 사이)는 dictAutoSearch 「사전 자동 검색(뜻 갈림)」이 검토 카드로 낸다. A1 행을 넣으면 카드가 겹친다. 수 관형사 앞 조각(한 몫)은 뜻 갈림에서 빠지므로 행이 필요하다.
- caution 「띄어 쓰는 경우」 묶음은 붙여 쓴 것만 잡아야 하므로 `ap-attach`를 쓴다. 「같은(형용사)」은 `ap-attach` + stems `같은, 같은데, 같은지, 같은가`.
- 외래어 오표기는 spelling_rules C 행에 넣는다. `loanword-typos.json` 스캐너는 검수에 연결되어 있지 않다.
- 율·률은 B0 「율·률」 행에 시드만 두고, sync 뒤 `npm run expand-yul-ryul-finds`가 finds를 채운다(아래 데이터 표).
- `이예요`는 글자 그대로 찾으면 「차이예요」「아이예요」「고양이예요」처럼 모음으로 끝나는 체언 뒤 `-예요`가 걸린다. 그 표기는 맞다. 틀린 경우는 받침 있는 말 뒤(「것이예요」)뿐이다. 2026-12-04 싱크 뒤 이 행은 `enabled: false`.
- `하게끔 → 하도록`은 2026-12-04 싱크에서 시트 행이 빠졌다. 로컬 색인에 어미 `-게끔`이 있다. 다시 넣을 때는 그 색인과 tip을 맞춘다.

---

## 데이터

| 모듈 | 경로 | 상태 | 연관 | 비고 |
|------|------|------|------|------|
| listedNounJoinExcept | `src/lib/listedNounJoinExcept.js` | 쓰임 (목록) | dictAutoSearch.js | 데이터. 코드 안 닫힌 목록. 사전 자동 검색(명사·대명사)이 같이 봄. |
| stdictPosIndex | `src/lib/stdictPosIndex.js` | 쓰임 (색인) | dictAutoSearch, unifyCandidateDiscover, unifyStdictPos, unifyDictHeadword, unlisted-noun-noun, adnominal-dep | `public/data/stdict-pos-index.json`. 번들 아님. API 폴백 없음. |
| yulRyulFindsExpand | `src/lib/yulRyulFindsExpand.js`, `scripts/expand-yul-ryul-finds.mjs` | 쓰임 (sync 뒤 실행) | stdictPosIndex, spelling_rules B0 「율·률」 | 제11항(모음·ㄴ 뒤 율, 그 밖 률). 2음절 이상 율·률 표제어에서 틀린 꼴 finds를 만든다. 뜻풀이 「→」 오기는 원본에서 빼고, 붓율·오직율은 손대지 않는다. sync 뒤 `npm run expand-yul-ryul-finds`. |

---

## 배포용 교정 skill

`scripts/build-proofreading-skill.mjs`가 아래 원본으로 배포용 교정 skill(korean-proofreading)을 만든다. 결과물은 저장소 밖(바탕화면 등)에 두고 커밋하지 않는다. **아래 원본을 고치면 배포용을 다시 빌드한다.** 시트 싱크 뒤에도 같다.

| 원본 | 배포용 파일 | 만드는 방식 |
|------|-------------|-------------|
| `src/data/spelling-rules.json` B0·B1·B2(잘못된 표현, 켜진 행만) | `references/spelling.md` | 스크립트 추출 |
| `src/data/spelling-rules.json` A·A1·A2(표준국어대사전 등재, 켜진 행만) | `references/spacing.md` 제4절 | 스크립트 추출 |
| `src/data/caution-rules.json` 붙여·띄어·앞말에 따라 | `references/spacing.md` 제2절 | 스크립트 추출 |
| `src/data/caution-rules.json` 뜻 갈림·헷갈리기 쉬운 | `references/review.md` | 스크립트 추출 |
| `src/data/bon-bojo-rules.json` | `references/spacing.md` 제3절 | 스크립트 추출 |
| `src/lib/hangulOrthographyArticles.js` (조문·용례만, 해설 제외) | `references/articles.md`, `references/spacing.md` 제1절 | 스크립트 추출 |
| `src/lib/loanword/*` + `yongryeEnglish.json` + `cmu-pronouncing-dictionary` | `scripts/loanword.mjs` | esbuild로 묶음 (진입점 `scripts/proofreading-skill/loanword-entry.mjs`) |
| `scripts/proofreading-skill/SKILL.md`, `consistency.md`, `scripts/*.py` | 같은 이름 | 손으로 쓴 원본을 복사 |
| (번들 안 함) PDF 검수전·최종 CLI | — | SKILL.md 안내만. `npm run txt:export`, `scripts/_join_txt_linebreak_morph.mjs`. Kiwi 모델·unify 엔진 미동봉 |

외래어 표기법(C·C1·C2)과 교육부 개정 용어(F) 행은 배포용에 넣지 않는다.

## 깨진 참조 (표 항목 아님 · 기록만)

`docs/`는 배포 산출물이다. 배포 커밋 `0852a021`이 그 폴더를 비우면서 설계 문서가 지워졌다. 작업 폴더·예전 클론에도 파일로 남아 있지 않다. 코드 주석은 지금 고치지 않는다.

| 코드 | 가리키는 경로 |
|------|----------------|
| `src/lib/spacingFolderBundles.js` | `docs/superpowers/specs/2026-11-19-spacing-folder-in-spelling-tab-design.md` |
| `src/lib/spacingFolderCheck.js` | 위와 같음 |
| `src/lib/digitUnitSpacing.js` | `docs/superpowers/specs/2026-11-19-digit-unit-hangul-guard-design.md` |

이후 설계 문서는 `project-docs/`에 둔다.
