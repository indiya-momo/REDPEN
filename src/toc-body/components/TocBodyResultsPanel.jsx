import ResultPageSummary from '../../components/ResultPageSummary.jsx';
import ResultsCategoryFolder, {
  ResultsCategoryMeta,
} from '../../components/ResultsCategoryFolder.jsx';
import { ResultFindingsCountCircle } from '../../components/CheckResultSummaryContent.jsx';
import {
  countTocBodyTabFindings,
  tocAdviceChipLabel,
} from '../utils/toc-body-result-entries.js';
import { appendPageLabelSuffix } from '../../lib/printedPageDisplay.js';
import {
  hashiraMismatchReason,
  tocBodyMismatchKind,
  tocResultDisplayPage,
  tocResultPageNumber,
} from '../lib/tocBodyCheck.js';

/**
 * @param {{
 *   group: import('../lib/tocBodyCheck.js').TocBodyGroup,
 *   sectionId: string,
 *   currentPage: number,
 *   isGroupVisible: (group: import('../lib/tocBodyCheck.js').TocBodyGroup) => boolean,
 *   isInstanceVisible?: (group: import('../lib/tocBodyCheck.js').TocBodyGroup, inst: import('../lib/ruleEngine.js').MatchInstance) => boolean,
 *   onToggleInstanceVisibility?: (group: import('../lib/tocBodyCheck.js').TocBodyGroup, inst: import('../lib/ruleEngine.js').MatchInstance) => void,
 *   onSelectInstance?: (inst: import('../lib/ruleEngine.js').MatchInstance) => void,
 *   isSameGroupAsSelected: (group: import('../lib/tocBodyCheck.js').TocBodyGroup) => boolean,
 *   onSelectGroup: (group: import('../lib/tocBodyCheck.js').TocBodyGroup) => void,
 *   onSelectPageInGroup: (pageNum: number, instances: import('../lib/ruleEngine.js').MatchInstance[]) => void,
 *   selectedInstance?: import('../lib/ruleEngine.js').MatchInstance | null,
 *   pageLabel: (systemPage: number) => string,
 * }} props
 */
function TocBodyResultCard({
  group,
  sectionId,
  currentPage,
  isGroupVisible,
  isInstanceVisible,
  onToggleInstanceVisibility,
  onSelectInstance,
  isSameGroupAsSelected,
  onSelectGroup,
  onSelectPageInGroup,
  selectedInstance,
  pageLabel,
}) {
  const first = group.instances[0];
  const tocStatus = group.tocStatus;
  const hashiraMismatch =
    tocStatus === 'mismatch' &&
    group.tocHashira &&
    (group.hashiraIssue === 'text' || group.hashiraIssue === 'chapter');
  const mismatchKind =
    tocStatus === 'mismatch' && first && !group.tocHashira
      ? tocBodyMismatchKind(group.label, first.matchedText)
      : hashiraMismatch && group.tocAdviceDetail
        ? tocBodyMismatchKind(group.tocAdviceDetail.toc, group.tocAdviceDetail.body)
        : '';
  const placement =
    group.tocHashira &&
    ['listed', 'position', 'missing-page'].includes(group.hashiraIssue);
  const titlePage = placement ? null : tocResultPageNumber(group);
  const hasOnCurrentPage = group.instances.some(
    (i) => i.pageNum === currentPage,
  );
  const visible = isGroupVisible(group);
  const selected = isSameGroupAsSelected(group);
  const adviceChip = sectionId === 'advice' ? tocAdviceChipLabel(group) : null;
  const hideDateSuffixHint =
    adviceChip === '날짜 형식' && group.tocAdvice === 'suffix';

  return (
    <div
      className={`result-card result-card--toc result-card--toc-${tocStatus ?? 'missing'} ${
        selected ? 'result-card--active' : ''
      } ${hasOnCurrentPage ? 'result-card--on-page' : ''} ${
        !visible ? 'result-card--hidden' : ''
      }`}
      role="button"
      tabIndex={0}
      onClick={() => onSelectGroup(group)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelectGroup(group);
        }
      }}
    >
      <div className="result-card-head">
        <div className="result-card-head-main">
          <span className="result-rule">
            <span className="toc-result-title">
              {tocStatus === 'mismatch' && first && !group.tocHashira ? (
                <span className="toc-result-mismatch-lines">
                  <span className="toc-result-mismatch-line">
                    <span className="toc-result-title__tag">목차</span>
                    {` ${group.label}`}
                  </span>
                  <span className="toc-result-mismatch-line">
                    <span className="toc-result-title__tag">본문</span>
                    {` ${first.matchedText}`}
                    {/* 괄호 안은 띄어쓰기·붙여쓰기·이표기 셋 중 하나 */}
                    <span className="toc-result-mismatch-kind">{` (${mismatchKind || '이표기'})`}</span>
                  </span>
                </span>
              ) : hashiraMismatch ? (
                <span className="toc-result-mismatch-lines">
                  <span className="toc-result-mismatch-line">
                    <span className="toc-result-title__tag">목차</span>
                    {` ${group.tocAdviceDetail?.toc ?? group.label}`}
                  </span>
                  <span className="toc-result-mismatch-line">
                    <span className="toc-result-title__tag">하시라</span>
                    {` ${group.tocAdviceDetail?.body ?? first?.matchedText ?? ''}`}
                    <span className="toc-result-mismatch-kind">{` (${mismatchKind || '이표기'})`}</span>
                  </span>
                </span>
              ) : group.tocHashira && group.hashiraIssue === 'listed' ? (
                `하시라 위치: ${group.hashiraSlot}${
                  group.hashiraSpan
                    ? `, 범위: ${group.hashiraSpan.first}~${group.hashiraSpan.last}P`
                    : ''
                }`
              ) : (
                `${group.label}${titlePage != null ? ` ${titlePage}` : ''}`
              )}
            </span>
            {adviceChip ? (
              <span className="toc-advice-chip">{adviceChip}</span>
            ) : null}
          </span>
        </div>
      </div>
      {tocStatus === 'missing' && !group.tocHashira ? (
        <p className="toc-result-missing-hint">
          본문에서 찾지 못했습니다.
          {group.outlineHint ? (
            <>
              {' '}
              PDF 제목 후보: 「{group.outlineHint.text}」 (
              {pageLabel(group.outlineHint.pageNum)}쪽)
            </>
          ) : null}
        </p>
      ) : tocStatus === 'outline-extra' ? (
        <p className="toc-result-outline-extra-hint">
          목차 TXT에는 없고, PDF 큰 글씨 제목으로만 보입니다.
        </p>
      ) : (
        <>
          {hashiraMismatch && group.tocAdviceDetail ? (
            <p className="toc-result-missing-hint">
              {hashiraMismatchReason(
                group.tocAdviceDetail.toc,
                group.tocAdviceDetail.body,
              )}
            </p>
          ) : null}
          {group.tocHashira && group.hashiraIssue === 'listed' ? (
            <div className="toc-result-missing-hint toc-result-hashira-list">
              {/* 항목마다 한 줄 */}
              {(group.hashiraNames?.length ? group.hashiraNames : [group.label]).map((name) => (
                <p key={name}>{name}</p>
              ))}
            </div>
          ) : null}
          {group.tocHashira && group.hashiraIssue === 'position' ? (
            <p className="toc-result-missing-hint">
              하시라 자리가 다릅니다 (기준: {group.hashiraSlot}) ·{' '}
              {group.instances
                .map((i) => `${i.printPage}쪽 ${i.matchedText}`)
                .join(', ')}
            </p>
          ) : null}
          {group.tocHashira && group.hashiraIssue === 'missing-page' ? (
            <p className="toc-result-missing-hint">
              하시라가 없는 쪽입니다 (기준: {group.hashiraSlot})
            </p>
          ) : null}
          {group.tocMismatchReason === 'body-mention-only' ? (
            <p className="toc-result-missing-hint">
              PDF에 소제목 줄 텍스트가 없거나, 본문·그림 라벨
              인용만 잡혔습니다. 빨간 동그라미 소제목이 벡터·
              이미지면 검수로는 확인할 수 없습니다.
            </p>
          ) : null}
          {group.tocMismatchReason === 'page-differs' ? (
            <p className="toc-result-missing-hint">
              목차 쪽수와 다릅니다. 목차 {group.tocListedPage}쪽 ·
              본문 {group.tocFoundPrintLabel}쪽에서 찾았습니다.
            </p>
          ) : null}
          {group.tocMismatchReason === 'notation-inconsistent' ? (
            <p className="toc-result-missing-hint">
              {group.tocNotationLabel} 표기가 다른 항목과 다릅니다.
            </p>
          ) : null}
          {group.tocAdvice === 'case' && group.tocAdviceDetail ? (
            <p className="toc-result-missing-hint">
              통일 권장 · 대소문자 (목차 {group.tocAdviceDetail.toc} / 본문{' '}
              {group.tocAdviceDetail.body})
            </p>
          ) : null}
          {group.tocAdvice === 'prefix' && group.tocAdviceDetail ? (
            <p className="toc-result-missing-hint">
              수정 권고 · 목차 머리말 「{group.tocAdviceDetail.toc}」이(가) 본문
              제목에는 없습니다.
            </p>
          ) : null}
          {group.tocAdvice === 'suffix' &&
          group.tocAdviceDetail &&
          !hideDateSuffixHint ? (
            <p className="toc-result-missing-hint">
              수정 권고 · 목차 뒷부분 「{group.tocAdviceDetail.toc}」이(가) 본문 해당
              쪽에 없습니다.
            </p>
          ) : null}
          {group.tocAdvice === 'extra' && group.tocAdviceDetail ? (
            <p className="toc-result-missing-hint">
              수정 권고 · 본문 제목에 글자가 더 있습니다 (목차 「
              {group.tocAdviceDetail.toc}」 / 본문 「{group.tocAdviceDetail.body}」)
            </p>
          ) : null}
          {group.instances.length > 0 ? (
            <ResultPageSummary
              instances={group.instances}
              currentPage={currentPage}
              selectedInstance={selectedInstance}
              formatPageLabel={(systemPage, chipInst) => {
                if (group.tocHashira) {
                  const inst =
                    chipInst ?? group.instances.find((i) => i.pageNum === systemPage);
                  const print =
                    inst?.printPage ?? tocResultDisplayPage(group);
                  return print != null
                    ? appendPageLabelSuffix(print)
                    : pageLabel(systemPage);
                }
                const shown = tocResultDisplayPage(group);
                return shown != null
                  ? appendPageLabelSuffix(shown)
                  : pageLabel(systemPage);
              }}
              onSelectPage={(pageNum) =>
                onSelectPageInGroup(pageNum, group.instances)
              }
              onSelectInstance={onSelectInstance}
              isInstanceVisible={
                isInstanceVisible
                  ? (inst) => isInstanceVisible(group, inst)
                  : undefined
              }
              onToggleInstanceVisibility={
                onToggleInstanceVisibility
                  ? (inst) => onToggleInstanceVisibility(group, inst)
                  : undefined
              }
            />
          ) : null}
        </>
      )}
    </div>
  );
}

/**
 * @param {{
 *   sections: import('../utils/toc-body-result-entries.js').TocBodyResultSection[],
 *   currentPage: number,
 *   isGroupVisible: (group: import('../lib/tocBodyCheck.js').TocBodyGroup) => boolean,
 *   groupVisibilityMode?: (group: import('../lib/tocBodyCheck.js').TocBodyGroup) => 'visible' | 'partial' | 'hidden',
 *   visibleInstanceCount?: (group: import('../lib/tocBodyCheck.js').TocBodyGroup) => number,
 *   isInstanceVisible?: (group: import('../lib/tocBodyCheck.js').TocBodyGroup, inst: import('../lib/ruleEngine.js').MatchInstance) => boolean,
 *   onToggleVisibility: (group: import('../lib/tocBodyCheck.js').TocBodyGroup) => void,
 *   onToggleInstanceVisibility?: (group: import('../lib/tocBodyCheck.js').TocBodyGroup, inst: import('../lib/ruleEngine.js').MatchInstance) => void,
 *   onSelectInstance?: (inst: import('../lib/ruleEngine.js').MatchInstance) => void,
 *   isSameGroupAsSelected: (group: import('../lib/tocBodyCheck.js').TocBodyGroup) => boolean,
 *   onSelectGroup: (group: import('../lib/tocBodyCheck.js').TocBodyGroup) => void,
 *   onSelectPageInGroup: (pageNum: number, instances: import('../lib/ruleEngine.js').MatchInstance[]) => void,
 *   selectedInstance?: import('../lib/ruleEngine.js').MatchInstance | null,
 *   onBackToSetup?: () => void,
 *   formatPageLabel?: (systemPage: number) => string,
 *   onOpenTocPagesWindow?: () => void | Promise<void>,
 *   canOpenTocPagesWindow?: boolean,
 * }} props
 */
/**
 * 면주 칸의 해당 분류 수 — 찾은 면주 목록의 이름 가짓수.
 * 불일치 수(sectionFindingCount)는 찾은 면주 목록(listed)을 빼고 문제만 센다.
 * @param {{ id: string, groups: import('../lib/tocBodyCheck.js').TocBodyGroup[] }} section
 */
function hashiraCategoryCount(section) {
  return section.groups
    .filter((g) => g.hashiraIssue === 'listed')
    .reduce((n, g) => n + (g.hashiraItemCount ?? g.hashiraNames?.length ?? 1), 0);
}

/**
 * @param {{ id: string, groups: import('../lib/tocBodyCheck.js').TocBodyGroup[] }} section
 */
function sectionFindingCount(section) {
  if (section.id !== 'hashira') return section.groups.length;
  return section.groups.filter((g) => g.hashiraIssue !== 'listed').length;
}

export default function TocBodyResultsPanel({
  sections,
  currentPage,
  isGroupVisible,
  isInstanceVisible,
  onToggleInstanceVisibility,
  onSelectInstance,
  isSameGroupAsSelected,
  onSelectGroup,
  onSelectPageInGroup,
  selectedInstance = null,
  onBackToSetup,
  formatPageLabel,
  onOpenTocPagesWindow,
  canOpenTocPagesWindow = false,
}) {
  const pageLabel = formatPageLabel ?? ((p) => `${p}`);
  const itemCount = sections.reduce(
    (n, section) =>
      section.id === 'hashira'
        ? n
        : n +
          section.groups.filter(
            (g) => g.tocStatus !== 'outline-extra' && !g.tocHashira,
          ).length,
    0,
  );
  const totalFindings = countTocBodyTabFindings(sections);

  return (
    <section className="results-panel results-panel--toc-body" aria-label="목차 · 본문 일치 확인 결과">
      {sections.length > 0 ? (
        <>
          <div className="results-header">
            <span className="results-header__applied">
              목차 항목 {itemCount}
              {onOpenTocPagesWindow ? (
                <button
                  type="button"
                  className="toc-pages-window-btn"
                  onClick={() => void onOpenTocPagesWindow()}
                  disabled={!canOpenTocPagesWindow}
                >
                  목차 페이지 새 창 보기
                </button>
              ) : null}
            </span>
            <span className="results-header__total-findings results-findings-meta">
              <span className="results-findings-meta__label">전체 발견</span>
              <ResultFindingsCountCircle
                count={totalFindings}
                ariaLabel={`전체 발견 ${totalFindings}`}
                className="results-header__total-count"
              />
            </span>
          </div>
          <div className="results-accordion">
            {sections.map((section) => (
              <ResultsCategoryFolder
                key={section.id}
                id={`toc-${section.id}`}
                label={section.label}
                defaultOpen={section.id !== 'match'}
                meta={
                  <ResultsCategoryMeta
                    // 면주: 「해당 분류 N 불일치 N」 — 불일치 숫자는 다른 칸 숫자 자리에
                    className={section.id === 'hashira' ? 'results-findings-meta--hashira' : ''}
                    label={
                      section.id === 'hashira' ? (
                        <span className="toc-hashira-meta">
                          해당 분류
                          <ResultFindingsCountCircle
                            count={hashiraCategoryCount(section)}
                            ariaLabel={`해당 분류 ${hashiraCategoryCount(section)}`}
                            className="results-category__findings"
                          />
                          불일치
                        </span>
                      ) : null
                    }
                    findings={
                      <ResultFindingsCountCircle
                        count={sectionFindingCount(section)}
                        ariaLabel={`${section.label} ${sectionFindingCount(section)}`}
                        className="results-category__findings"
                      />
                    }
                  />
                }
              >
                <ul className="results-list results-list--nested results-list--toc-body">
                  {section.groups.map((group) => (
                    <li key={`toc-body-${group.find}`}>
                      <TocBodyResultCard
                        group={group}
                        sectionId={section.id}
                        currentPage={currentPage}
                        isGroupVisible={isGroupVisible}
                        isInstanceVisible={isInstanceVisible}
                        onToggleInstanceVisibility={onToggleInstanceVisibility}
                        onSelectInstance={onSelectInstance}
                        isSameGroupAsSelected={isSameGroupAsSelected}
                        onSelectGroup={onSelectGroup}
                        onSelectPageInGroup={onSelectPageInGroup}
                        selectedInstance={selectedInstance}
                        pageLabel={pageLabel}
                      />
                    </li>
                  ))}
                </ul>
              </ResultsCategoryFolder>
            ))}
          </div>
        </>
      ) : (
        <p className="hint results-empty-hint">목차 항목이 없습니다.</p>
      )}
      {onBackToSetup ? (
        <div className="results-panel-footer">
          <button type="button" className="btn-additional-check" onClick={onBackToSetup}>
            목차 다시 입력
          </button>
        </div>
      ) : null}
    </section>
  );
}
