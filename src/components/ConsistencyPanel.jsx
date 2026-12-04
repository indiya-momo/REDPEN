import { useEffect, useRef, useState } from 'react';
import {
  countActiveRules,
  isOverMaxRules,
  maxRulesExceededMessage,
} from '../lib/activeRuleCount.js';
import {
  buildRulesForEntry,
  isConsistencyEntryEnabled,
  listConsistencyLiteralEntries,
  planConsistencyEntries,
  removeConsistencyEntry,
  toggleConsistencyEntry,
} from '../lib/compoundPairRegister.js';
import { registerConsistencyLiteralBatch } from '../lib/consistencyLiteralRegister.js';
import {
  appendCommonStringDecision,
  appendFindDecisions,
} from '../lib/consistencyDecisions.js';
import {
  countAuxiliaryVerbBundlesActive,
  listAuxiliaryVerbBundles,
  setAllAuxiliaryVerbBundles,
  toggleAuxiliaryVerbBundle,
} from '../lib/auxiliaryVerbRegister.js';
import {
  buildRulesForPhraseSlot,
  isPhraseSlotEntryEnabled,
  isPhraseSlotPattern,
  listPhraseSlotEntries,
  parsePhraseSlotInput,
  removePhraseSlotEntry,
  togglePhraseSlotEntry,
} from '../lib/phraseSlotRegister.js';
import { parseCommaList } from '../lib/matchFilters.js';
import { openHangulOrthographyWindow } from '../lib/openHangulOrthographyWindow.js';
import {
  countPhraseSlotRegisteredEntries,
  MAX_PHRASE_SLOT_REGISTERED_ENTRIES,
  MAX_GLOBAL_EXCLUDE_REGISTERED_ENTRIES,
  MAX_CONSISTENCY_CRITERIA_SLOTS,
  canAddGlobalExcludeRegisteredEntries,
  globalExcludeRegistrationBlockedMessage,
  phraseSlotRegistrationBlockedMessage,
  LITERAL_FIND_FEATURE_LABEL,
  listConsistencyUnifyEntries,
} from '../lib/consistencyRuleLimit.js';
import ConsistencyRegisterField from './consistency/ConsistencyRegisterField.jsx';
import ConsistencyHintExample from './consistency/ConsistencyHintExample.jsx';
import ConsistencyUnifySection from './consistency/ConsistencyUnifySection.jsx';
import UnifyCandidateFindPanel from './consistency/UnifyCandidateFindPanel.jsx';
import ExcludePhraseList from './consistency/ExcludePhraseList.jsx';
import AuxiliaryVerbBundleChecklist from './consistency/AuxiliaryVerbBundleChecklist.jsx';
import RegisteredList from './consistency/RegisteredList.jsx';
import {
  CONSISTENCY_EXCLUDE_INPUT_PLACEHOLDER,
  CONSISTENCY_LITERAL_INPUT_PLACEHOLDER,
  CONSISTENCY_PHRASE_SLOT_INPUT_PLACEHOLDER,
  GUEST_BROWSE_LITERAL_INPUT_PLACEHOLDER,
} from './consistency/constants.js';
import TocBodySetupPanel from '../toc-body/components/TocBodySetupPanel.jsx';
import { isTocBodyCheckEnabled, isUnifyCandidateFindEnabled } from '../lib/featureFlags.js';
import { isGuestBrowseActive } from '../lib/guestBrowsePolicy.js';
import DetailsChevron, { detailsOpenOnceRef } from './DetailsChevron.jsx';
import TooltipGuide from './TooltipGuide.jsx';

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
 * }} props
 */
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
}) {
  const [literalInput, setLiteralInput] = useState('');
  const [slotInput, setSlotInput] = useState('');
  const [globalExcludeInput, setGlobalExcludeInput] = useState('');
  const literalPlaceholder = isGuestBrowseActive()
    ? GUEST_BROWSE_LITERAL_INPUT_PLACEHOLDER
    : CONSISTENCY_LITERAL_INPUT_PLACEHOLDER;

  useEffect(() => {
    setGlobalExcludeInput('');
  }, [globalExcludePhrases]);

  const literalEntries = listConsistencyLiteralEntries(customRules);
  const slotEntries = listPhraseSlotEntries(customRules);
  const phraseSlotRegisteredCount = countPhraseSlotRegisteredEntries(customRules);
  const phraseSlotRegisterFull =
    phraseSlotRegisteredCount >= MAX_PHRASE_SLOT_REGISTERED_ENTRIES;
  const excludeRegisterFull =
    globalExcludePhrases.length >= MAX_GLOBAL_EXCLUDE_REGISTERED_ENTRIES;
  const auxiliaryBundles = listAuxiliaryVerbBundles();
  const auxiliarySelectAllRef = useRef(
    /** @type {HTMLInputElement | null} */ (null),
  );
  const auxiliaryTotal = auxiliaryBundles.length;
  const auxiliaryActiveCount = countAuxiliaryVerbBundlesActive(customRules);
  const auxiliaryAllChecked =
    auxiliaryTotal > 0 && auxiliaryActiveCount === auxiliaryTotal;
  const auxiliarySomeChecked =
    auxiliaryActiveCount > 0 && auxiliaryActiveCount < auxiliaryTotal;

  useEffect(() => {
    if (auxiliarySelectAllRef.current) {
      auxiliarySelectAllRef.current.indeterminate = auxiliarySomeChecked;
    }
  }, [auxiliarySomeChecked]);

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

  function assertSlots(toAdd, extra) {
    return applyCustomRules([...customRules, ...toAdd], extra);
  }

  function registerLiteral() {
    const input = literalInput.trim() || literalPlaceholder;
    const before = new Set(
      listConsistencyLiteralEntries(customRules).map((entry) => entry.tailWord),
    );
    if (
      registerConsistencyLiteralBatch(input, customRules, (nextRules) => {
        const added = listConsistencyLiteralEntries(nextRules)
          .map((entry) => entry.tailWord)
          .filter((tail) => !before.has(tail));
        return applyCustomRules(nextRules, {
          consistencyDecisions: appendFindDecisions(
            consistencyDecisions,
            added,
            { byUid: decisionByUid },
          ),
        });
      })
    ) {
      setLiteralInput('');
    }
  }

  function registerSlot() {
    const input = slotInput.trim() || CONSISTENCY_PHRASE_SLOT_INPUT_PLACEHOLDER;
    const variants = parsePhraseSlotInput(input);
    if (!variants.length) {
      alert('패턴을 입력하세요. (예: @시대)');
      return;
    }
    if (variants.length > 1) {
      alert('공통 항목 찾기는 1단어만 등록할 수 있습니다.');
      return;
    }
    if (phraseSlotRegisterFull) {
      alert(
        phraseSlotRegistrationBlockedMessage(phraseSlotRegisteredCount, 1),
      );
      return;
    }
    const raw = planConsistencyEntries(variants)[0];
    if (!raw || !isPhraseSlotPattern(raw)) {
      alert(`「${variants[0]}」에는 @가 필요합니다. (예: @시대)`);
      return;
    }
    const batch = buildRulesForPhraseSlot(customRules, raw);
    if (!batch.length) {
      alert('입력한 패턴은 이미 등록되어 있습니다.');
      return;
    }
    if (
      !assertSlots(batch, {
        consistencyDecisions: appendCommonStringDecision(
          consistencyDecisions,
          raw,
          { byUid: decisionByUid },
        ),
      })
    ) {
      return;
    }
    setSlotInput('');
  }

  function addGlobalExcludePhrases() {
    const input =
      globalExcludeInput.trim() || CONSISTENCY_EXCLUDE_INPUT_PLACEHOLDER;
    const parsed = parseCommaList(input);
    if (!parsed.length) {
      alert('제외할 단어를 입력하세요.');
      return;
    }
    if (parsed.length > 1) {
      alert('찾기 제외 항목은 1단어만 등록할 수 있습니다.');
      return;
    }
    if (excludeRegisterFull) {
      alert(
        globalExcludeRegistrationBlockedMessage(globalExcludePhrases.length, 1),
      );
      return;
    }
    const phrase = parsed[0];
    if (globalExcludePhrases.some((p) => p === phrase)) {
      alert('입력한 단어는 이미 등록되어 있습니다.');
      return;
    }
    onGlobalExcludePhrasesChange([...globalExcludePhrases, phrase]);
    setGlobalExcludeInput('');
  }

  function removeGlobalExclude(phrase) {
    onGlobalExcludePhrasesChange(
      globalExcludePhrases.filter((p) => p !== phrase),
    );
  }

  /** 표기 통일하기 — 설명·입력·등록 목록 (추천 카드 「표기 통일 직접 지정하기」 또는 기존 자리) */
  const unifyBlockBody = (
    <div className="consistency-subsection consistency-subsection--first">
      <p className="hint consistency-hint-block">
        여러 단어를 입력하고 하나를 📌통일형으로 지정하세요(명사 외 가능)
        <br />
        <ConsistencyHintExample>
          <span className="consistency-hint-batang">
            조선시대, 조선˅시대
          </span>{' '}
          등록 후{' '}
          <span className="consistency-hint-batang">조선시대</span>{' '}
          📌사용자 지정 →{' '}
          <span className="consistency-hint-batang">조선˅시대</span> 찾아
          변경 표시
        </ConsistencyHintExample>
      </p>
      <ConsistencyUnifySection
        customRules={customRules}
        onApplyRules={applyCustomRules}
        consistencyDecisions={consistencyDecisions}
        decisionByUid={decisionByUid}
        guidePinTailWord={guidePinTailWord}
        onGuidePinClick={onGuidePinClick}
        hideHeading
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
      <section
        className="consistency-unified-box"
        aria-label="표기 통일 검수 기준"
      >
        {hostFindPanel ? null : (
          <div
            className="consistency-unify-block"
            data-work-guide="consistency-unify-hero"
          >
            <p className="printed-page-setup__title consistency-panel-section-title panel-criteria-heading">
              표기 통일하기
            </p>
            {unifyBlockBody}
          </div>
        )}

        <p className="printed-page-setup__title consistency-panel-section-title panel-criteria-heading">
          {LITERAL_FIND_FEATURE_LABEL}
        </p>
        <div className="consistency-subsection consistency-subsection--first">
          <p className="hint consistency-hint-block">
            최대 {MAX_CONSISTENCY_CRITERIA_SLOTS}단어까지 ,(쉼표)를 넣고 입력하면
            한 번에 찾습니다(영문 대소문자 가능)
            <br />
            <ConsistencyHintExample>
              <span className="consistency-hint-batang">
                고구려,백제,신라,Silla
              </span>{' '}
              → 4단어 한 번에 찾기
            </ConsistencyHintExample>
          </p>
          <ConsistencyRegisterField
            value={literalInput}
            onChange={setLiteralInput}
            onRegister={registerLiteral}
            placeholder={literalPlaceholder}
            ariaLabel={LITERAL_FIND_FEATURE_LABEL}
            addButtonGuideAttr="literal-add"
            onAddButtonClick={onLiteralAddButtonClick}
          />
          <RegisteredList
            entries={literalEntries}
            customRules={customRules}
            isEnabled={(rules, row) =>
              isConsistencyEntryEnabled(rules, row.tailWord)
            }
            onToggle={(row, on) =>
              applyCustomRules(
                toggleConsistencyEntry(customRules, row.tailWord, on),
              )
            }
            onRemove={(tw) =>
              onCustomRulesChange(removeConsistencyEntry(customRules, tw))
            }
          />
        </div>

        <div className="consistency-subsection-row">
          <div className="consistency-subsection consistency-subsection--half">
            <p className="printed-page-setup__title consistency-subsection-title panel-criteria-heading">
              공통 항목 찾기
            </p>
            <p className="hint consistency-hint-block">
              @(아무 글자)를 포함한 단어를 찾아 표시합니다
              <br />
              <ConsistencyHintExample>
                <span className="consistency-hint-batang">@시대</span>
                {' → '}
                <span className="consistency-hint-batang">조선시대</span> 4건,{' '}
                <span className="consistency-hint-batang">고려시대</span> 3건,{' '}
                <span className="consistency-hint-batang">신라시대</span> 2건⋯
              </ConsistencyHintExample>
            </p>
            <ConsistencyRegisterField
              value={slotInput}
              onChange={setSlotInput}
              onRegister={registerSlot}
              placeholder={CONSISTENCY_PHRASE_SLOT_INPUT_PLACEHOLDER}
              ariaLabel="공통 항목 찾기(1단어)"
              registerDisabled={phraseSlotRegisterFull}
            />
            <RegisteredList
              entries={slotEntries}
              customRules={customRules}
              isEnabled={(rules, row) =>
                isPhraseSlotEntryEnabled(rules, row.tailWord)
              }
              onToggle={(row, on) =>
                applyCustomRules(
                  togglePhraseSlotEntry(customRules, row.tailWord, on),
                )
              }
              onRemove={(tw) =>
                onCustomRulesChange(removePhraseSlotEntry(customRules, tw))
              }
            />
          </div>

          <div className="consistency-subsection consistency-subsection--half consistency-subsection--exclude">
            <p className="printed-page-setup__title consistency-subsection-title panel-criteria-heading">
              찾기 제외 항목
            </p>
            <p className="hint consistency-hint-block">
              입력한 단어는 찾지 않습니다
              <br />
              <ConsistencyHintExample>
                <span className="consistency-hint-batang">소녀시대</span>
              </ConsistencyHintExample>
            </p>
            <ConsistencyRegisterField
              value={globalExcludeInput}
              onChange={setGlobalExcludeInput}
              onRegister={addGlobalExcludePhrases}
              placeholder={CONSISTENCY_EXCLUDE_INPUT_PLACEHOLDER}
              ariaLabel="찾기 제외 항목(1단어)"
              registerDisabled={excludeRegisterFull}
            />
            <ExcludePhraseList
              phrases={globalExcludePhrases}
              onRemove={removeGlobalExclude}
            />
          </div>
        </div>
      </section>

      <section
        className="consistency-section-box"
        data-work-guide-step="auxiliary-box"
      >
        <details className="caution-checklist-details consistency-auxiliary-details" open>
          <summary
            id="consistency-aux-heading"
            className="caution-checklist-summary panel-criteria-heading"
          >
            <DetailsChevron />
            <label
              className="caution-checklist-select-all"
              onClick={(e) => e.stopPropagation()}
              onKeyDown={(e) => e.stopPropagation()}
            >
              <input
                ref={auxiliarySelectAllRef}
                type="checkbox"
                checked={auxiliaryAllChecked}
                disabled={auxiliaryTotal === 0}
                onChange={() =>
                  applyCustomRules(
                    setAllAuxiliaryVerbBundles(
                      customRules,
                      !auxiliaryAllChecked,
                    ),
                  )
                }
                aria-label="본용언(-아/어) + 보조용언 전체 선택"
              />
            </label>
            <span className="caution-checklist-summary-title">
              본용언(-아/어) + 보조용언
              {auxiliaryTotal > 0 ? (
                <span className="panel-criteria-heading-meta">
                  {`(${auxiliaryActiveCount}/${auxiliaryTotal})`}
                </span>
              ) : null}
            </span>
          </summary>
          <p className="auxiliary-checklist-intro hint">
            <a
              className="panel-criteria-source-link"
              href="#art-47"
              onClick={(e) => {
                e.preventDefault();
                openHangulOrthographyWindow('art-47');
              }}
            >
              「한글 맞춤법」
            </a>
            {'기준 붙여쓰기 · 띄어쓰기 · 표기 통일을 검수하며 사전 등재는 구분해 표기합니다(보조용언의 쓰임이 맞는지 확인 필요)'}
          </p>
          <AuxiliaryVerbBundleChecklist
            customRules={customRules}
            onToggle={(bundleId, on) =>
              applyCustomRules(
                toggleAuxiliaryVerbBundle(customRules, bundleId, on),
              )
            }
          />
        </details>
        {auxiliaryVerbGuide ? (
          <TooltipGuide
            storageKey={auxiliaryVerbGuide.storageKey}
            placement="right"
            bubbleType="left"
            useFixedLayer
            alignToBubbleChain={auxiliaryVerbGuide.alignToBubbleChain}
            bubbleGuideStep="5"
            offsetX={0}
            offsetY={0}
            pinned={auxiliaryVerbGuide.pinned}
            showConfirm={Boolean(auxiliaryVerbGuide.showConfirm)}
            message={auxiliaryVerbGuide.message}
            onDismiss={auxiliaryVerbGuide.onDismiss}
          >
            <span
              className="work-guide-anchor work-guide-anchor--auxiliary"
              aria-hidden
            />
          </TooltipGuide>
        ) : null}
      </section>

      {isTocBodyCheckEnabled() ? (
        <TocBodySetupPanel
          textareaRows={7}
          tocBodyText={tocBodyText}
          onTocBodyTextChange={onTocBodyTextChange}
          tocBodyExcludePages={tocBodyExcludePages}
          onTocBodyExcludePagesChange={onTocBodyExcludePagesChange}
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
        />
      ) : (
        <section
          className="consistency-section-box consistency-toc-section consistency-toc-section--disabled"
          aria-labelledby="consistency-toc-heading"
        >
          <p
            id="consistency-toc-heading"
            className="printed-page-setup__title consistency-panel-section-title panel-criteria-heading"
          >
            목차 · 본문 일치 확인 🚧
          </p>
          <p className="hint consistency-toc-section__hint">
            열심히 준비하고 있어요 · ฅ•ω•ฅ
          </p>
        </section>
      )}
    </div>
  );
}
