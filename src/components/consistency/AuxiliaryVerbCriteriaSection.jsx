import { useEffect, useRef } from 'react';
import {
  countAuxiliaryVerbBundlesActive,
  listAuxiliaryVerbBundles,
  setAllAuxiliaryVerbBundles,
  toggleAuxiliaryVerbBundle,
} from '../../lib/auxiliaryVerbRegister.js';
import { openHangulOrthographyWindow } from '../../lib/openHangulOrthographyWindow.js';
import { HANGUL_ORTHOGRAPHY_TIP } from '../../lib/koreanNormsLinks.js';
import CriteriaHoverTip from '../CriteriaHoverTip.jsx';
import ResultsCategoryFolder, {
  ResultsCategoryWaitingMeta,
} from '../ResultsCategoryFolder.jsx';
import TooltipGuide from '../TooltipGuide.jsx';
import AuxiliaryVerbBundleChecklist from './AuxiliaryVerbBundleChecklist.jsx';

const AUXILIARY_CRITERIA_TITLE = '본용언 + 보조용언 표기 통일';

/**
 * 자동 검수 ④ — 본용언·보조용언 기준 칸 (검수 전 대기).
 *
 * @param {{
 *   customRules: import('../../lib/ruleTypes.js').Rule[],
 *   onApplyRules: (
 *     rules: import('../../lib/ruleTypes.js').Rule[],
 *     extra?: { consistencyDecisions?: import('../../lib/consistencyDecisions.js').ConsistencyDecision[] },
 *   ) => boolean | void,
 *   headingNumber?: number,
 *   defaultOpen?: boolean,
 *   auxiliaryVerbGuide?: {
 *     storageKey: string,
 *     alignToBubbleChain: readonly object[],
 *     pinned: boolean,
 *     message: import('react').ReactNode,
 *     showConfirm?: boolean,
 *     onDismiss: () => void,
 *   } | null,
 * }} props
 */
export default function AuxiliaryVerbCriteriaSection({
  customRules,
  onApplyRules,
  headingNumber = 4,
  defaultOpen = false,
  auxiliaryVerbGuide = null,
}) {
  const auxiliarySelectAllRef = useRef(
    /** @type {HTMLInputElement | null} */ (null),
  );
  const auxiliaryBundles = listAuxiliaryVerbBundles();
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

  return (
    <section
      className="consistency-section-box"
      data-work-guide-step="auxiliary-box"
    >
      <ResultsCategoryFolder
        id="auxiliary"
        number={headingNumber}
        label={AUXILIARY_CRITERIA_TITLE}
        defaultOpen={defaultOpen}
        summaryProps={{ id: 'consistency-aux-heading' }}
        selectAll={
          <label
            className="results-category__select-all"
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.stopPropagation()}
          >
            <input
              ref={auxiliarySelectAllRef}
              type="checkbox"
              checked={auxiliaryAllChecked}
              disabled={auxiliaryTotal === 0}
              onChange={() => {
                // 켤 수 없는 묶음이 있어 「모두 켬」이 안 되는 경우가 있다. 켜도 늘지 않으면 모두 끈다(전체 취소).
                const enabledAll = setAllAuxiliaryVerbBundles(customRules, true);
                const canEnableMore =
                  !auxiliaryAllChecked &&
                  countAuxiliaryVerbBundlesActive(enabledAll) >
                    auxiliaryActiveCount;
                onApplyRules(
                  canEnableMore
                    ? enabledAll
                    : setAllAuxiliaryVerbBundles(customRules, false),
                );
              }}
              aria-label={`${AUXILIARY_CRITERIA_TITLE} 전체 선택`}
            />
          </label>
        }
        meta={
          <ResultsCategoryWaitingMeta>
            붙여쓰기 · 띄어쓰기
          </ResultsCategoryWaitingMeta>
        }
      >
        <p className="auxiliary-checklist-intro hint">
          <CriteriaHoverTip tip={HANGUL_ORTHOGRAPHY_TIP} variant="wrap">
            <a
              className="panel-criteria-source-link"
              href="#art-47"
              onClick={(e) => {
                e.stopPropagation();
                e.preventDefault();
                openHangulOrthographyWindow('art-47');
              }}
            >
              「한글 맞춤법」
            </a>
          </CriteriaHoverTip>
          {'을 기준으로 검수, 사전 등재는 밑줄로 표시합니다(보조용언이 맞는지 문맥 확인 필요)'}
        </p>
        <AuxiliaryVerbBundleChecklist
          customRules={customRules}
          onToggle={(bundleId, on) =>
            onApplyRules(
              toggleAuxiliaryVerbBundle(customRules, bundleId, on),
            )
          }
        />
      </ResultsCategoryFolder>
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
  );
}
