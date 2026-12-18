import { useEffect, useRef, useState } from 'react';
import {
  countActiveRules,
  isOverMaxRules,
  maxRulesExceededMessage,
} from '../lib/activeRuleCount.js';
import {
  listConsistencyLiteralEntries,
  planConsistencyEntries,
  removeConsistencyEntry,
} from '../lib/compoundPairRegister.js';
import { registerConsistencyLiteralBatch } from '../lib/consistencyLiteralRegister.js';
import {
  appendCommonStringDecision,
  appendFindDecisions,
} from '../lib/consistencyDecisions.js';
import AuxiliaryVerbCriteriaSection from './consistency/AuxiliaryVerbCriteriaSection.jsx';
import {
  buildRulesForPhraseSlot,
  isPhraseSlotPattern,
  listPhraseSlotEntries,
  parsePhraseSlotInput,
  removePhraseSlotEntry,
} from '../lib/phraseSlotRegister.js';
import {
  countPhraseSlotRegisteredEntries,
  MAX_PHRASE_SLOT_REGISTERED_ENTRIES,
  MAX_GLOBAL_EXCLUDE_REGISTERED_ENTRIES,
  globalExcludeRegistrationBlockedMessage,
  phraseSlotRegistrationBlockedMessage,
  listConsistencyUnifyEntries,
} from '../lib/consistencyRuleLimit.js';
import { classifyDirectWorkFindTokens } from '../lib/directWorkFindInput.js';
import SpaceVisibleInput from './SpaceVisibleInput.jsx';
import ConsistencyUnifySection from './consistency/ConsistencyUnifySection.jsx';
import UnifyCandidateFindPanel from './consistency/UnifyCandidateFindPanel.jsx';
import RegisteredChip from './consistency/RegisteredChip.jsx';
import {
  consistencyEntryKey,
  consistencyEntryLabel,
} from './consistency/entryLabel.js';
import {
  CONSISTENCY_FIND_INPUT_PLACEHOLDER,
  DIRECT_WORK_FIND_EXAMPLE_CHIPS,
  DIRECT_WORK_FIND_HINT,
  DIRECT_WORK_FIND_HINT_EXAMPLE,
  GUEST_BROWSE_LITERAL_INPUT_PLACEHOLDER,
} from './consistency/constants.js';
import TocBodySetupPanel from '../toc-body/components/TocBodySetupPanel.jsx';
import { isTocBodyCheckEnabled, isUnifyCandidateFindEnabled } from '../lib/featureFlags.js';
import { isGuestBrowseActive } from '../lib/guestBrowsePolicy.js';
import { encodeSpacesVisible } from '../lib/spaceVisibleText.js';
import DetailsChevron, { detailsOpenOnceRef } from './DetailsChevron.jsx';

/**
 * @param {{
 *   customRules: import('../lib/ruleTypes.js').Rule[],
 *   onCustomRulesChange: (
 *     rules: import('../lib/ruleTypes.js').Rule[],
 *     extra?: { consistencyDecisions?: import('../lib/consistencyDecisions.js').ConsistencyDecision[] },
 *   ) => void,
 *   consistencyDecisions?: import('../lib/consistencyDecisions.js').ConsistencyDecision[],
 *   decisionByUid?: string,
 *   globalExcludePhrases: string[],
 *   onGlobalExcludePhrasesChange: (phrases: string[]) => void,
 *   builtInEnabled: Record<string, boolean>,
 *   cautionEnabled: Record<string, boolean>,
 *   tocBodyText?: string,
 *   onTocBodyTextChange?: (text: string) => void,
 *   tocBodyExcludePages?: string,
 *   onTocBodyExcludePagesChange?: (value: string) => void,
 *   tocBodyTotalPages?: string,
 *   onTocBodyTotalPagesChange?: (value: string) => void,
 *   tocBodyStartPage?: string,
 *   onTocBodyStartPageChange?: (value: string) => void,
 *   printedPagesActive?: boolean,
 *   currentSystemPage?: number,
 *   currentPrintedLabel?: string,
 *   previewPrintedLabel?: string,
 *   twoPageLayout?: string,
 *   firstPageSingle?: boolean,
 *   onFirstPageSingleChange?: (v: boolean) => void,
 *   onCalibrateFromInput?: (raw: string, isSpread: boolean) => void,
 *   onRunTocCheck?: () => void | Promise<void>,
 *   hasPdf?: boolean,
 *   pageTexts?: { pageNum?: number, text?: string }[],
 *   isProcessing?: boolean,
 *   checkQuotaBlocked?: boolean,
 *   authUid?: string,
 *   authEmail?: string,
 *   onBetaQuotaConsumed?: () => void,
 *   currentPage?: number,
 *   selectedInstance?: import('../lib/ruleEngine.js').MatchInstance | null,
 *   onSelectUnifyCandidateInstance?: (
 *     inst: import('../lib/ruleEngine.js').MatchInstance,
 *   ) => void,
 *   onUnifyListReady?: (payload: {
 *     clusters: import('../lib/unifyCandidateDiscover.js').UnifySpacingCluster[],
 *     chosenByKey: Map<string, string>,
 *     hiddenKeys: Set<string>,
 *     focusInst?: import('../lib/ruleEngine.js').MatchInstance | null,
 *   }) => void,
 *   onUnifyChosenChange?: (chosenByKey: Map<string, string>) => void,
 *   onApplyUnifyChosenToManualList?: (
 *     manuals: import('../lib/manuscriptWorkbench/types.js').ManualFinding[],
 *   ) => void,
 *   manualListCount?: number,
 *   onUnifyPreviewClear?: () => void,
 *   onUnifyPreviewHiddenChange?: (hiddenKeys: Set<string>) => void,
 *   onUnifyPrimaryCompleteChange?: (complete: boolean) => void,
 *   formatPageLabel?: (systemPage: number) => string,
 *   auxiliaryVerbGuide?: {
 *     storageKey: string,
 *     alignToBubbleChain: readonly object[],
 *     pinned: boolean,
 *     message: import('react').ReactNode,
 *     showConfirm?: boolean,
 *     onDismiss: () => void,
 *   } | null,
 *   onLiteralAddButtonClick?: () => void,
 *   onUnifyAddButtonClick?: () => void,
 *   onSeriesSpacingGuideSelect?: () => void,
 *   seriesSpacingGuideActive?: boolean,
 *   guidePinTailWord?: string | null,
 *   onGuidePinClick?: (tailWord: string) => void,
 *   guideSpotlight?: boolean,
 *   consistencyUnifyPinGuide?: {
 *     storageKey: string,
 *     alignToBubble: object,
 *     pinned: boolean,
 *     message: import('react').ReactNode,
 *     showConfirm?: boolean,
 *     onDismiss: () => void,
 *   } | null,
 *   showFindPanel?: boolean,
 *   showAuxiliaryPanel?: boolean,
 *   onFindRun?: () => void,
 *   onUnifyFindRun?: () => void,
 *   findRunDisabled?: boolean,
 *   unifyResults?: import('react').ReactNode,
 *   findResults?: import('react').ReactNode,
 *   manualList?: import('react').ReactNode,
 *   tocResults?: import('react').ReactNode,
 * }} props
 */

/**
 * @param {{
 *   boxRef: import('react').RefObject<HTMLDivElement | null>,
 *   value: string,
 *   onChange: (value: string) => void,
 *   placeholder: string,
 *   actionLabel: string,
 *   actionDisabled: boolean,
 *   onAction: () => void,
 *   onAddButtonClick?: () => void,
 *   onBackspaceEmpty: () => void,
 *   children: import('react').ReactNode,
 * }} props
 */
function FindTagField({
  boxRef,
  value,
  onChange,
  placeholder,
  actionLabel,
  actionDisabled,
  onAction,
  onAddButtonClick,
  onBackspaceEmpty,
  children,
}) {
  const isFindAction = actionLabel === '찾기';
  const hasChips = Boolean(children);
  return (
    <div className="unify-tag-field">
      <div
        ref={boxRef}
        className="unify-tag-field__box"
        onClick={(e) => {
          if (e.target instanceof Element && e.target.closest('button')) return;
          boxRef.current?.querySelector('input')?.focus();
        }}
      >
        {hasChips ? (
          <ul className="tail-list unify-tag-field__chips">{children}</ul>
        ) : null}
        <SpaceVisibleInput
          className="unify-tag-field__input"
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          aria-label="항목 찾기"
          tip={false}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || (e.key === ',' && value.trim())) {
              e.preventDefault();
              if (!actionDisabled) onAction();
              return;
            }
            if (e.key === 'Backspace' && !value) onBackspaceEmpty();
          }}
        />
      </div>
      <button
        type="button"
        className="btn-add consistency-register-add-btn consistency-register-add-btn--label unify-tag-field__submit"
        data-work-guide="literal-add"
        onClick={() => {
          if (!isFindAction) onAddButtonClick?.();
          if (!actionDisabled) onAction();
        }}
        disabled={actionDisabled}
        aria-label={actionLabel}
      >
        {actionLabel}
      </button>
    </div>
  );
}

export default function ConsistencyPanel({
  customRules,
  onCustomRulesChange,
  consistencyDecisions = [],
  decisionByUid = '',
  globalExcludePhrases,
  onGlobalExcludePhrasesChange,
  builtInEnabled,
  cautionEnabled,
  tocBodyText = '',
  onTocBodyTextChange = () => {},
  tocBodyExcludePages = '',
  onTocBodyExcludePagesChange = () => {},
  tocBodyTotalPages = '',
  onTocBodyTotalPagesChange = () => {},
  tocBodyStartPage = '',
  onTocBodyStartPageChange = () => {},
  printedPagesActive = false,
  currentSystemPage = 1,
  currentPrintedLabel = '',
  previewPrintedLabel = '',
  twoPageLayout,
  firstPageSingle = true,
  onFirstPageSingleChange = () => {},
  onCalibrateFromInput = () => {},
  onRunTocCheck = () => {},
  hasPdf = false,
  pageTexts = [],
  isProcessing = false,
  checkQuotaBlocked = false,
  authUid = '',
  authEmail = '',
  onBetaQuotaConsumed,
  currentPage = 1,
  selectedInstance = null,
  onSelectUnifyCandidateInstance,
  onUnifyListReady,
  onUnifyChosenChange,
  onApplyUnifyChosenToManualList,
  manualListCount = 0,
  onUnifyPreviewClear,
  onUnifyPreviewHiddenChange,
  onUnifyPrimaryCompleteChange,
  formatPageLabel,
  auxiliaryVerbGuide = null,
  onLiteralAddButtonClick,
  onUnifyAddButtonClick,
  onSeriesSpacingGuideSelect,
  seriesSpacingGuideActive = false,
  guidePinTailWord = null,
  onGuidePinClick,
  guideSpotlight = false,
  consistencyUnifyPinGuide = null,
  showFindPanel = true,
  showAuxiliaryPanel = true,
  onFindRun,
  onUnifyFindRun,
  findRunDisabled = false,
  unifyResults = null,
  findResults = null,
  manualList = null,
  tocResults = null,
}) {
  const findBoxRef = useRef(/** @type {HTMLDivElement | null} */ (null));
  const [findInput, setFindInput] = useState('');
  const [dismissedFindExamples, setDismissedFindExamples] = useState(
    () => /** @type {Set<string>} */ (new Set()),
  );
  const findPlaceholder = isGuestBrowseActive()
    ? GUEST_BROWSE_LITERAL_INPUT_PLACEHOLDER
    : CONSISTENCY_FIND_INPUT_PLACEHOLDER;

  const literalEntries = listConsistencyLiteralEntries(customRules);
  const slotEntries = listPhraseSlotEntries(customRules);
  const hasFindChips =
    literalEntries.length > 0 ||
    slotEntries.length > 0 ||
    globalExcludePhrases.length > 0;
  const visibleFindExamples = hasFindChips
    ? []
    : DIRECT_WORK_FIND_EXAMPLE_CHIPS.filter(
        (chip) => !dismissedFindExamples.has(chip.label),
      );

  /** 표기 통일하기 「표기 통일 직접 지정하기」 — 등록 항목이 있거나 📌 가이드 중이면 펼침 */
  const unifyEntryCount = listConsistencyUnifyEntries(customRules).length;
  const directUnifyShouldOpen =
    unifyEntryCount > 0 || guidePinTailWord != null;
  const directUnifyDetailsRef = useRef(
    /** @type {HTMLDetailsElement | null} */ (null),
  );
  const openDirectUnifyOnMount = detailsOpenOnceRef(directUnifyShouldOpen);

  useEffect(() => {
    if (directUnifyShouldOpen && directUnifyDetailsRef.current) {
      directUnifyDetailsRef.current.open = true;
    }
  }, [directUnifyShouldOpen]);

  function applyCustomRules(nextRules, extra) {
    const count = countActiveRules({
      builtInEnabled,
      cautionEnabled,
      customRules: nextRules,
    });
    if (isOverMaxRules(count)) {
      alert(maxRulesExceededMessage(count));
      return false;
    }
    onCustomRulesChange(nextRules, extra);
    return true;
  }

  function registerFindMixed() {
    const input = findInput.trim() || findPlaceholder;
    const { literals, slots, excludes } = classifyDirectWorkFindTokens(input);
    if (!literals.length && !slots.length && !excludes.length) {
      alert('찾을 단어를 입력하세요.');
      return;
    }

    let nextRules = customRules;
    let nextDecisions = consistencyDecisions;
    let nextExcludes = [...globalExcludePhrases];
    let rulesChanged = false;
    let excludesChanged = false;

    if (literals.length) {
      const before = new Set(
        listConsistencyLiteralEntries(nextRules).map((entry) => entry.tailWord),
      );
      registerConsistencyLiteralBatch(
        literals.join(','),
        nextRules,
        (candidate) => {
          const added = listConsistencyLiteralEntries(candidate)
            .map((entry) => entry.tailWord)
            .filter((tail) => !before.has(tail));
          nextRules = candidate;
          nextDecisions = appendFindDecisions(nextDecisions, added, {
            byUid: decisionByUid,
          });
          rulesChanged = true;
          return true;
        },
      );
    }

    for (const slotRaw of slots) {
      const variants = parsePhraseSlotInput(slotRaw);
      if (!variants.length) {
        alert('패턴을 입력하세요. (예: @시대)');
        continue;
      }
      if (variants.length > 1) {
        alert('공통 항목 찾기는 1단어만 등록할 수 있습니다.');
        continue;
      }
      const slotCount = countPhraseSlotRegisteredEntries(nextRules);
      if (slotCount >= MAX_PHRASE_SLOT_REGISTERED_ENTRIES) {
        alert(phraseSlotRegistrationBlockedMessage(slotCount, 1));
        break;
      }
      const raw = planConsistencyEntries(variants)[0];
      if (!raw || !isPhraseSlotPattern(raw)) {
        alert(`「${variants[0]}」에는 @가 필요합니다. (예: @시대)`);
        continue;
      }
      const batch = buildRulesForPhraseSlot(nextRules, raw);
      if (!batch.length) {
        alert('입력한 패턴은 이미 등록되어 있습니다.');
        continue;
      }
      nextRules = [...nextRules, ...batch];
      nextDecisions = appendCommonStringDecision(nextDecisions, raw, {
        byUid: decisionByUid,
      });
      rulesChanged = true;
    }

    for (const phrase of excludes) {
      if (nextExcludes.some((p) => p === phrase)) {
        alert('입력한 단어는 이미 등록되어 있습니다.');
        continue;
      }
      if (nextExcludes.length >= MAX_GLOBAL_EXCLUDE_REGISTERED_ENTRIES) {
        alert(
          globalExcludeRegistrationBlockedMessage(nextExcludes.length, 1),
        );
        break;
      }
      nextExcludes.push(phrase);
      excludesChanged = true;
    }

    if (rulesChanged) {
      applyCustomRules(nextRules, { consistencyDecisions: nextDecisions });
    }
    if (excludesChanged) {
      onGlobalExcludePhrasesChange(nextExcludes);
    }
    if (rulesChanged || excludesChanged) {
      setFindInput('');
    }
  }

  function removeGlobalExclude(phrase) {
    onGlobalExcludePhrasesChange(
      globalExcludePhrases.filter((p) => p !== phrase),
    );
  }

  function removeLastFindChip() {
    if (hasFindChips) {
      if (globalExcludePhrases.length) {
        removeGlobalExclude(globalExcludePhrases[globalExcludePhrases.length - 1]);
        return;
      }
      if (slotEntries.length) {
        const row = slotEntries[slotEntries.length - 1];
        onCustomRulesChange(removePhraseSlotEntry(customRules, row.tailWord));
        return;
      }
      if (literalEntries.length) {
        const row = literalEntries[literalEntries.length - 1];
        onCustomRulesChange(removeConsistencyEntry(customRules, row.tailWord));
      }
      return;
    }
    const lastExample = visibleFindExamples[visibleFindExamples.length - 1];
    if (!lastExample) return;
    setDismissedFindExamples((prev) => {
      const next = new Set(prev);
      next.add(lastExample.label);
      return next;
    });
  }

  /** 표기 통일하기 — 설명·입력·등록 목록 (추천 카드 「표기 통일 직접 지정하기」 또는 기존 자리) */
  const unifyBlockBody = (
    <div className="consistency-subsection consistency-subsection--first">
      <ConsistencyUnifySection
        customRules={customRules}
        onApplyRules={applyCustomRules}
        consistencyDecisions={consistencyDecisions}
        decisionByUid={decisionByUid}
        guidePinTailWord={guidePinTailWord}
        onGuidePinClick={onGuidePinClick}
        hideHeading
        onFindRun={onUnifyFindRun ?? onFindRun}
        findRunDisabled={findRunDisabled}
      />
    </div>
  );
  const unifyCandidateFindOn = isUnifyCandidateFindEnabled();
  const hostFindPanel = unifyCandidateFindOn && showFindPanel;

  return (
    <div className="consistency-embed">
      {hostFindPanel ? (
        <UnifyCandidateFindPanel
          hasPdf={hasPdf}
          pageTexts={pageTexts}
          isProcessing={isProcessing}
          customRules={customRules}
          onApplyRules={applyCustomRules}
          consistencyDecisions={consistencyDecisions}
          decisionByUid={decisionByUid}
          authUid={authUid}
          authEmail={authEmail}
          onBetaQuotaConsumed={onBetaQuotaConsumed}
          checkQuotaBlocked={checkQuotaBlocked}
          currentPage={currentPage}
          selectedInstance={selectedInstance}
          onSelectInstance={onSelectUnifyCandidateInstance}
          onListReady={onUnifyListReady}
          onChosenChange={onUnifyChosenChange}
          onApplyChosenToManualList={onApplyUnifyChosenToManualList}
          manualListCount={manualListCount}
          onPreviewClear={onUnifyPreviewClear}
          onPreviewHiddenChange={onUnifyPreviewHiddenChange}
          onPrimaryCompleteChange={onUnifyPrimaryCompleteChange}
          formatPageLabel={formatPageLabel}
          guideSpotlight={guideSpotlight}
          onFindButtonClick={onUnifyAddButtonClick}
          seriesSpacingGuideAttr={
            seriesSpacingGuideActive ? 'unify-series-spacing' : undefined
          }
          onSeriesSpacingGuideSelect={onSeriesSpacingGuideSelect}
          directUnifySlot={
            <details
              ref={(el) => {
                directUnifyDetailsRef.current = el;
                openDirectUnifyOnMount(el);
              }}
              className="unify-candidate-find__ortho-spike unify-candidate-find__direct-unify consistency-unified-box"
            >
              <summary className="unify-candidate-find__ortho-spike-title">
                <DetailsChevron />
                표기 통일 직접 지정하기
                {unifyEntryCount > 0 ? (
                  <span className="panel-criteria-heading-meta">
                    {`(${unifyEntryCount})`}
                  </span>
                ) : null}
              </summary>
              <div>
                <div
                  className="consistency-unify-block"
                  data-work-guide="consistency-unify-hero"
                >
                  {unifyBlockBody}
                </div>
              </div>
            </details>
          }
        />
      ) : null}
      {hostFindPanel ? null : (
        <section
          className="consistency-unified-box consistency-unified-box--unify"
          aria-label="표기 통일 찾기"
        >
          <div
            className="consistency-unify-block"
            data-work-guide="consistency-unify-hero"
          >
            <p className="printed-page-setup__title consistency-panel-section-title panel-criteria-heading">
              표기 통일 찾기
            </p>
            {unifyBlockBody}
            {unifyResults}
          </div>
        </section>
      )}
      <section
        className="consistency-unified-box"
        aria-label="여러 항목 · 공통 항목 찾기"
      >
        <p className="printed-page-setup__title consistency-panel-section-title panel-criteria-heading">
          여러 항목 · 공통 항목 찾기
        </p>
        <div className="consistency-subsection consistency-subsection--first">
          <p className="hint consistency-hint-block">
            {DIRECT_WORK_FIND_HINT}
            <br />
            {DIRECT_WORK_FIND_HINT_EXAMPLE}
          </p>
          <FindTagField
            boxRef={findBoxRef}
            value={findInput}
            onChange={setFindInput}
            placeholder={
              hasFindChips || visibleFindExamples.length > 0
                ? '추가 입력'
                : findPlaceholder
            }
            actionLabel={
              hasFindChips && !findInput.trim() && onFindRun ? '찾기' : '등록'
            }
            actionDisabled={
              hasFindChips && !findInput.trim() && onFindRun
                ? findRunDisabled
                : false
            }
            onAction={() => {
              if (hasFindChips && !findInput.trim() && onFindRun) {
                if (!findRunDisabled) onFindRun();
                return;
              }
              registerFindMixed();
            }}
            onAddButtonClick={onLiteralAddButtonClick}
            onBackspaceEmpty={removeLastFindChip}
          >
            {hasFindChips ? (
              <>
                {literalEntries.map((row) => {
                  const label = consistencyEntryLabel(row);
                  return (
                    <RegisteredChip
                      key={consistencyEntryKey(row)}
                      label={label}
                      onRemove={() =>
                        onCustomRulesChange(
                          removeConsistencyEntry(customRules, row.tailWord),
                        )
                      }
                    />
                  );
                })}
                {slotEntries.map((row) => {
                  const label = consistencyEntryLabel(row);
                  return (
                    <RegisteredChip
                      key={consistencyEntryKey(row)}
                      label={label}
                      note="포함"
                      onRemove={() =>
                        onCustomRulesChange(
                          removePhraseSlotEntry(customRules, row.tailWord),
                        )
                      }
                    />
                  );
                })}
                {globalExcludePhrases.map((phrase) => {
                  const label = `-${encodeSpacesVisible(phrase)}`;
                  return (
                    <RegisteredChip
                      key={phrase}
                      label={label}
                      note="제외"
                      onRemove={() => removeGlobalExclude(phrase)}
                    />
                  );
                })}
              </>
            ) : (
              visibleFindExamples.map((chip) => (
                <RegisteredChip
                  key={chip.label}
                  label={chip.label}
                  note={chip.note}
                  onRemove={() =>
                    setDismissedFindExamples((prev) => {
                      const next = new Set(prev);
                      next.add(chip.label);
                      return next;
                    })
                  }
                />
              ))
            )}
          </FindTagField>
          {findResults}
        </div>
      </section>

      {isTocBodyCheckEnabled() ? (
        <TocBodySetupPanel
          textareaRows={7}
          tocBodyText={tocBodyText}
          onTocBodyTextChange={onTocBodyTextChange}
          tocBodyExcludePages={tocBodyExcludePages}
          onTocBodyExcludePagesChange={onTocBodyExcludePagesChange}
          tocBodyTotalPages={tocBodyTotalPages}
          onTocBodyTotalPagesChange={onTocBodyTotalPagesChange}
          tocBodyStartPage={tocBodyStartPage}
          onTocBodyStartPageChange={onTocBodyStartPageChange}
          printedPagesActive={printedPagesActive}
          currentSystemPage={currentSystemPage}
          currentPrintedLabel={currentPrintedLabel}
          previewPrintedLabel={previewPrintedLabel}
          twoPageLayout={twoPageLayout}
          firstPageSingle={firstPageSingle}
          onFirstPageSingleChange={onFirstPageSingleChange}
          onCalibrateFromInput={onCalibrateFromInput}
          onRunCheck={onRunTocCheck}
          hasPdf={hasPdf}
          isProcessing={isProcessing}
          checkQuotaBlocked={checkQuotaBlocked}
        >
          {tocResults}
        </TocBodySetupPanel>
      ) : (
        <section
          className="consistency-section-box consistency-toc-section consistency-toc-section--disabled"
          aria-labelledby="consistency-toc-heading"
        >
          <p
            id="consistency-toc-heading"
            className="printed-page-setup__title consistency-panel-section-title panel-criteria-heading"
          >
            편집배열표 & 목차 - 본문 일치 확인
            <span className="consistency-toc-section__dev-badge">개발중</span>
          </p>
          <p className="hint consistency-toc-section__hint">
            열심히 준비하고 있어요 · ฅ•ω•ฅ
          </p>
        </section>
      )}

      {manualList}

      {showAuxiliaryPanel ? (
        <AuxiliaryVerbCriteriaSection
          customRules={customRules}
          onApplyRules={applyCustomRules}
          auxiliaryVerbGuide={auxiliaryVerbGuide}
        />
      ) : null}
    </div>
  );
}
