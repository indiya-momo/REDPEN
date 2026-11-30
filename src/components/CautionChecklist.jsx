import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { buildCautionChecklistBundles } from '../lib/cautionRuleBundles.js';
import {
  CAUTION_GROUPS,
  CAUTION_SEARCH_RULES,
  MEANING_SPLIT_TOGGLE_ID,
  cautionDisplayLabel,
  cautionItemTip,
  isCautionToggleOn,
} from '../lib/cautionRules.js';
import { STANDARD_KOREAN_DICT_TIP, STANDARD_KOREAN_DICT_URL } from '../lib/koreanNormsLinks.js';
import { useStdictLinkIndex } from '../hooks/useStdictLinkIndex.js';
import CautionDictTip from './CautionDictTip.jsx';
import DetailsChevron from './DetailsChevron.jsx';
import CriteriaHoverTip from './CriteriaHoverTip.jsx';
import { SPELLING_CRITERIA_HEADING_DESCRIPTIONS } from '../lib/spellingCriteriaHeadingTips.js';

/**
 * @param {import('../lib/cautionRules.js').CautionItem} item
 * @param {import('../lib/cautionRules.js').CautionGroup} group
 */
function itemExplanation(item, group) {
  return cautionItemTip(item, group);
}

/**
 * @param {{
 *   cautionEnabled: Record<string, boolean>,
 *   onCautionToggle: (id: string) => void,
 *   onCautionSetAll: (enabled: boolean) => void,
 *   guideSpotlight?: boolean,
 * }} props
 */
export default function CautionChecklist({
  cautionEnabled,
  onCautionToggle,
  onCautionSetAll,
  guideSpotlight = false,
}) {
  const selectAllRef = useRef(/** @type {HTMLInputElement | null} */ (null));
  const stdictLinkIndex = useStdictLinkIndex();
  const cautionEnabledRef = useRef(cautionEnabled);
  cautionEnabledRef.current = cautionEnabled;
  const [activeTipByBundle, setActiveTipByBundle] = useState(
    /** @type {Record<string, string | null>} */ ({}),
  );
  const [openWordGroups, setOpenWordGroups] = useState(
    /** @type {Record<string, boolean>} */ ({}),
  );
  const total = CAUTION_SEARCH_RULES.length + 1;
  const activeCount =
    CAUTION_SEARCH_RULES.filter((r) => cautionEnabled[r.id] === true).length +
    (isCautionToggleOn(cautionEnabled, MEANING_SPLIT_TOGGLE_ID) ? 1 : 0);
  const allChecked = total > 0 && activeCount === total;
  const someChecked = activeCount > 0 && activeCount < total;

  const bundles = useMemo(
    () => buildCautionChecklistBundles(CAUTION_GROUPS),
    [],
  );

  let guideTipMarked = false;
  let guideCheckMarked = false;

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = someChecked;
    }
  }, [someChecked]);

  /**
   * @param {import('../lib/cautionRules.js').CautionItem} item
   * @param {import('../lib/cautionRules.js').CautionGroup} group
   * @param {boolean} tipOpen
   * @param {() => void} onToggleTip
   */
  function renderCautionChipRow(item, group, tipOpen, onToggleTip) {
    const label = cautionDisplayLabel(item);
    const explanation = itemExplanation(item, group);
    const canShowTip = Boolean(explanation);
    const markGuideTip = guideSpotlight && canShowTip && !guideTipMarked;
    if (markGuideTip) guideTipMarked = true;
    const markGuideCheck = guideSpotlight && !guideCheckMarked;
    if (markGuideCheck) guideCheckMarked = true;

    return (
      <div className="caution-chip" key={item.id}>
        <input
          type="checkbox"
          checked={isCautionToggleOn(cautionEnabled, item.id)}
          onChange={() => onCautionToggle(item.id)}
          data-work-guide={markGuideCheck ? 'criteria-checkbox' : undefined}
        />
        {canShowTip ? (
          <span
            className={`caution-chip-label caution-inline-tip-trigger${tipOpen ? ' caution-inline-tip-trigger--open' : ''}`}
            data-work-guide={markGuideTip ? 'criteria-tip' : undefined}
            role="button"
            tabIndex={0}
            onClick={onToggleTip}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onToggleTip();
              }
            }}
            aria-expanded={tipOpen}
          >
            {label}
          </span>
        ) : (
          <span className="caution-chip-label">
            {label}
          </span>
        )}
      </div>
    );
  }

  /**
   * 라벨 체크박스는 소속 항목 전체를 켜고 끈다. 소속 항목이 하나라도 꺼져 있으면 해제로 보인다.
   * 한 항목씩 토글하면 저장소가 직전 상태를 읽으므로, 항목마다 화면 반영을 마치고 다음을 누른다.
   * @param {{ entries: { item: { id: string } }[] }} cell
   * @param {boolean} allOn
   */
  function toggleWordGroup(cell, allOn) {
    const target = !allOn;
    for (const { item } of cell.entries) {
      if (isCautionToggleOn(cautionEnabledRef.current, item.id) === target) continue;
      flushSync(() => onCautionToggle(item.id));
    }
  }

  /**
   * 한 칸(cell)은 단독 항목이거나, 같은 낱말 항목 묶음(label 있음)이다.
   * 묶음 칸도 체크박스 + 라벨 카드이고, 라벨 글자를 누르면 카드 아래 전체 폭 칸에 소속 항목이 펼쳐진다.
   * @param {{ id: string, label: string | null, entries: { item: import('../lib/cautionRules.js').CautionItem, group: import('../lib/cautionRules.js').CautionGroup }[] }[]} cells
   * @param {string} bundleStateKey
   */
  function renderBundleItems(cells, bundleStateKey) {
    const cols = 3;
    const isCellOpen = (cell) =>
      !cell.label || openWordGroups[`${bundleStateKey}:${cell.id}`] === true;
    const visibleEntries = cells.flatMap((cell) =>
      isCellOpen(cell) ? cell.entries : [],
    );
    const activeId = activeTipByBundle[bundleStateKey] ?? null;
    const activeEntry =
      activeId && visibleEntries.some(({ item }) => item.id === activeId)
        ? visibleEntries.find(({ item }) => item.id === activeId) ?? null
        : null;
    const activeTip = activeEntry
      ? itemExplanation(activeEntry.item, activeEntry.group)
      : '';
    const activeCellIndex = activeEntry
      ? cells.findIndex((cell) =>
          cell.entries.some(({ item }) => item.id === activeId),
        )
      : -1;
    const toggleTipFor = (item) => () =>
      setActiveTipByBundle((prev) => ({
        ...prev,
        [bundleStateKey]: prev[bundleStateKey] === item.id ? null : item.id,
      }));

    const rows = [];
    for (let i = 0; i < cells.length; i += cols) rows.push(cells.slice(i, i + cols));

    return (
      <div className={`caution-group-items caution-group-items--cols-${cols}`}>
        {rows.map((row, rowIndex) => {
          const rowStart = rowIndex * cols;
          const tipInThisRow =
            activeTip &&
            activeCellIndex >= rowStart &&
            activeCellIndex < rowStart + cols;
          return (
            <Fragment key={row[0].id}>
              {row.map((cell) => {
                if (!cell.label) {
                  const { item, group } = cell.entries[0];
                  return (
                    <div key={cell.id} className="caution-chip-entry-wrap">
                      <div className="caution-chip-entry">
                        {renderCautionChipRow(
                          item,
                          group,
                          activeId === item.id,
                          toggleTipFor(item),
                        )}
                      </div>
                    </div>
                  );
                }
                const wordGroupKey = `${bundleStateKey}:${cell.id}`;
                const open = isCellOpen(cell);
                const allOn = cell.entries.every(({ item }) =>
                  isCautionToggleOn(cautionEnabled, item.id),
                );
                const toggleOpen = () =>
                  setOpenWordGroups((prev) => ({
                    ...prev,
                    [wordGroupKey]: !prev[wordGroupKey],
                  }));
                return (
                  <div key={cell.id} className="caution-chip-entry-wrap">
                    <div className="caution-chip-entry">
                      <div className="caution-chip">
                        <input
                          type="checkbox"
                          checked={allOn}
                          onChange={() => toggleWordGroup(cell, allOn)}
                          aria-label={`${cell.label} 전체 선택`}
                        />
                        <span
                          className={`caution-chip-label caution-inline-tip-trigger${open ? ' caution-inline-tip-trigger--open' : ''}`}
                          role="button"
                          tabIndex={0}
                          aria-expanded={open}
                          onClick={toggleOpen}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              toggleOpen();
                            }
                          }}
                        >
                          {cell.label}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
              {row
                .filter((cell) => cell.label && isCellOpen(cell))
                .map((cell) => (
                  <div key={`open:${cell.id}`} className="caution-tip-inline">
                    <div
                      className={`caution-group-items caution-group-items--cols-${cols}`}
                    >
                      {cell.entries.map(({ item, group }) => (
                        <div key={item.id} className="caution-chip-entry-wrap">
                          <div className="caution-chip-entry">
                            {renderCautionChipRow(
                              item,
                              group,
                              activeId === item.id,
                              toggleTipFor(item),
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              {tipInThisRow ? (
                <div className="caution-tip-inline">
                  <CautionDictTip
                    text={activeTip}
                    chipLabel={cautionDisplayLabel(activeEntry.item)}
                    itemId={activeEntry.item.id}
                    index={stdictLinkIndex}
                  />
                </div>
              ) : null}
            </Fragment>
          );
        })}
      </div>
    );
  }

  return (
    <details className="caution-checklist-details" open>
      <summary
        className="caution-checklist-summary panel-criteria-heading"
        data-work-guide="criteria-caution-heading"
      >
        <DetailsChevron />
        <label
          className="caution-checklist-select-all"
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
        >
          <input
            ref={selectAllRef}
            type="checkbox"
            checked={allChecked}
            onChange={() => onCautionSetAll(!allChecked)}
            aria-label="편집자 검토 필요 전체 선택"
          />
        </label>
        <span className="caution-checklist-summary-title">
          편집자 검토 필요
          <span className="panel-criteria-heading-meta">
            {`(${activeCount}/${total})`}
          </span>
          <span className="panel-criteria-heading-desc">
            {SPELLING_CRITERIA_HEADING_DESCRIPTIONS.caution}
          </span>
          <CriteriaHoverTip tip={STANDARD_KOREAN_DICT_TIP} variant="wrap">
            <a
              className="panel-criteria-source-link"
              href={STANDARD_KOREAN_DICT_URL}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
            >
              『표준국어대사전』
            </a>
          </CriteriaHoverTip>
        </span>
      </summary>
      <ul className="caution-checklist caution-checklist--bundles">
        {bundles.map((bundle) => {
          const bundleStateKey = `caution:${bundle.id}`;
          const bundleActive = bundle.entries.filter(
            ({ item }) => isCautionToggleOn(cautionEnabled, item.id),
          ).length;

          return (
            <li key={bundle.id} className="caution-rule-bundle-item">
              <details className="caution-rule-bundle">
                <summary className="caution-rule-bundle-summary">
                  <DetailsChevron />
                  <span className="caution-rule-bundle-icon" aria-hidden="true">
                    📁
                  </span>
                  <span className="caution-rule-bundle-title">{bundle.label}</span>
                  <span className="caution-rule-bundle-meta">
                    {`${bundleActive}/${bundle.ruleCount}`}
                  </span>
                </summary>
                <div className="caution-rule-bundle-body">
                  {renderBundleItems(bundle.cells, bundleStateKey)}
                </div>              </details>
            </li>
          );
        })}
      </ul>
    </details>
  );
}
