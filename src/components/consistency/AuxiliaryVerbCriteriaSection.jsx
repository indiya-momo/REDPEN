import { useEffect, useRef } from 'react';
import {
  countAuxiliaryVerbBundlesActive,
  listAuxiliaryVerbBundles,
  setAllAuxiliaryVerbBundles,
  toggleAuxiliaryVerbBundle,
} from '../../lib/auxiliaryVerbRegister.js';
import { openHangulOrthographyWindow } from '../../lib/openHangulOrthographyWindow.js';
import { HANGUL_ORTHOGRAPHY_TIP } from '../../lib/koreanNormsLinks.js';
import DetailsChevron from '../DetailsChevron.jsx';
import CriteriaHoverTip from '../CriteriaHoverTip.jsx';
import TooltipGuide from '../TooltipGuide.jsx';
import AuxiliaryVerbBundleChecklist from './AuxiliaryVerbBundleChecklist.jsx';
import { AUXILIARY_VERB_FEATURE_LABEL } from '../../lib/bonBojoRules.js';

const AUXILIARY_CRITERIA_TITLE = AUXILIARY_VERB_FEATURE_LABEL;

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
      <details
        className="caution-checklist-details consistency-auxiliary-details"
        open={defaultOpen || undefined}
      >
        <summary
          id="consistency-aux-heading"
          className="caution-checklist-summary panel-criteria-heading"
        >
          <DetailsChevron />
          {headingNumber ? (
            <span className="results-category__num" aria-hidden="true">
              {headingNumber}
            </span>
          ) : null}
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
                onApplyRules(
                  setAllAuxiliaryVerbBundles(customRules, !auxiliaryAllChecked),
                )
              }
              aria-label={`${AUXILIARY_CRITERIA_TITLE} 전체 선택`}
            />
          </label>
          <span className="caution-checklist-summary-title">
            <span className="caution-checklist-summary-label">
              {AUXILIARY_CRITERIA_TITLE}
            </span>
            {auxiliaryTotal > 0 ? (
              <span className="panel-criteria-heading-meta">
                {`(${auxiliaryActiveCount}/${auxiliaryTotal})`}
              </span>
            ) : null}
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
          </span>
        </summary>
        <p className="auxiliary-checklist-intro hint">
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
          기준 붙여쓰기 · 띄어쓰기 · 표기 통일을 검수하며 사전 등재는 구분해
          표기합니다(보조용언의 쓰임이 맞는지 확인 필요)
        </p>
        <AuxiliaryVerbBundleChecklist
          customRules={customRules}
          onToggle={(bundleId, on) =>
            onApplyRules(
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
  );
}
