import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import {
  BUILT_IN_GUIDE_RULES_UI,
  SPELLING_QUOTA_RULES_UI,
  builtInEnabledKey,
  countsTowardSpellingQuota,
  isBuiltInRuleEnabled,
} from '../lib/builtInRules.js';
import {
  buildSpellingRuleBundles,
  groupRulesByDivider,
} from '../lib/spellingRuleBundles.js';
import DetailsChevron, { detailsOpenOnceRef } from './DetailsChevron.jsx';
import CriteriaHoverTip from './CriteriaHoverTip.jsx';
import OrthographyRefText from './OrthographyRefText.jsx';
import { spellingRuleChecklistParts } from '../lib/spellingRuleEntry.js';

/**
 * @param {{
 *   builtInEnabled: Record<string, boolean>,
 *   onBuiltInToggle: (find: string) => void,
 *   onBuiltInSetAll: (enabled: boolean, rules?: import('../lib/ruleTypes.js').Rule[]) => void,
 *   guideSpotlight?: boolean,
 *   quotaRules?: import('../lib/ruleTypes.js').Rule[],
 *   guideRules?: import('../lib/ruleTypes.js').Rule[],
 *   title?: string,
 *   description?: string,
 *   sourceHref?: string,
 *   sourceLabel?: string,
 *   sourceTip?: string,
 *   sourceOnClick?: (event: import('react').MouseEvent<HTMLAnchorElement>) => void,
 *   classPrefix?: string,
 *   dataWorkGuide?: string,
 *   selectAllAriaLabel?: string,
 *   extraBundleItems?: import('react').ReactNode,
 *   headingNumber?: number,
 *   defaultOpen?: boolean,
 * }} props
 */
export default function BuiltinSpellingPanel({
  builtInEnabled,
  onBuiltInToggle,
  onBuiltInSetAll,
  guideSpotlight = false,
  quotaRules = SPELLING_QUOTA_RULES_UI,
  guideRules = BUILT_IN_GUIDE_RULES_UI,
  title = '맞춤법 규칙',
  description = '',
  sourceHref = '',
  sourceLabel = '',
  sourceTip = '',
  sourceOnClick,
  classPrefix = 'builtin-spelling',
  dataWorkGuide = 'criteria-spelling-heading',
  selectAllAriaLabel = '맞춤법 확인 규칙 전체 선택',
  extraBundleItems = null,
  headingNumber,
  defaultOpen = false,
}) {
  const selectAllRef = useRef(/** @type {HTMLInputElement | null} */ (null));
  const [activeTipByGroup, setActiveTipByGroup] = useState(
    /** @type {Record<string, string | null>} */ ({}),
  );
  const total = quotaRules.length;
  const enabled = quotaRules.filter((r) =>
    isBuiltInRuleEnabled(builtInEnabled, r),
  ).length;
  const allChecked = total > 0 && enabled === total;
  const someChecked = enabled > 0 && enabled < total;

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = someChecked;
    }
  }, [someChecked]);

  const groupedGuideRules = useMemo(
    () => groupRulesByDivider(guideRules),
    [guideRules],
  );
  const quotaBundles = useMemo(
    () => buildSpellingRuleBundles(quotaRules),
    [quotaRules],
  );

  /**
   * @param {import('../lib/ruleTypes.js').Rule} rule
   * @param {boolean} tipOpen
   * @param {() => void} onToggleTip
   */
  function renderRuleRow(rule, tipOpen, onToggleTip) {
    const tip = (rule.tip || '').trim();
    const noQuota = !countsTowardSpellingQuota(rule);
    const useInlineTipToggle = Boolean(tip);
    const enabledKey = builtInEnabledKey(rule);
    const { find: displayFind, replace: displayReplace } =
      spellingRuleChecklistParts(rule);
    const ruleLine = (
      <>
        <span className="find">{displayFind}</span>
        {displayReplace ? (
          <>
            <span className="arrow">→</span>
            <span className="replace">{displayReplace}</span>
          </>
        ) : null}
      </>
    );
    return (
      <div
        className={`builtin-rule-row-wrap builtin-rule-item${noQuota ? ' builtin-rule-row-wrap--no-quota' : ''}`}
      >
        <div className="rule-row builtin-rule-row">
          <input
            type="checkbox"
            checked={isBuiltInRuleEnabled(builtInEnabled, rule)}
            onChange={() => onBuiltInToggle(enabledKey)}
          />
          <div className="rule-text builtin-rule-text">
            {useInlineTipToggle ? (
              <span
                className={`builtin-rule-label caution-inline-tip-trigger${tipOpen ? ' caution-inline-tip-trigger--open' : ''}`}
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
                {ruleLine}
              </span>
            ) : (
              ruleLine
            )}
          </div>
        </div>
      </div>
    );
  }

  /**
   * @param {import('../lib/ruleTypes.js').Rule[]} rules
   * @param {string} groupStateKey
   */
  function renderRuleGrid(rules, groupStateKey) {
    const cols = 3;
    const activeKey = activeTipByGroup[groupStateKey] ?? null;
    const activeRule =
      activeKey && rules.some((r) => builtInEnabledKey(r) === activeKey)
        ? rules.find((r) => builtInEnabledKey(r) === activeKey) ?? null
        : null;
    const activeTip = String(activeRule?.tip ?? '').trim();
    const activeIndex = activeKey
      ? rules.findIndex((r) => builtInEnabledKey(r) === activeKey)
      : -1;
    const rowEndIndex =
      activeIndex >= 0
        ? Math.min(
            rules.length - 1,
            Math.floor(activeIndex / cols) * cols + (cols - 1),
          )
        : -1;
    const afterKey =
      rowEndIndex >= 0 ? builtInEnabledKey(rules[rowEndIndex]) : null;

    return (
      <div className={`builtin-rule-group builtin-rule-group--cols-${cols}`}>
        {rules.map((rule) => {
          const rowKey = builtInEnabledKey(rule);
          const tipOpen = activeKey === rowKey;
          return (
            <Fragment key={rowKey}>
              <div className="builtin-rule-entry-wrap">
                <div className="builtin-rule-entry">
                  {renderRuleRow(
                    rule,
                    tipOpen,
                    () =>
                      setActiveTipByGroup((prev) => ({
                        ...prev,
                        [groupStateKey]:
                          prev[groupStateKey] === rowKey ? null : rowKey,
                      })),
                  )}
                </div>
              </div>
              {activeTip && afterKey === rowKey ? (
                <div className="builtin-rule-tip-inline">
                  <OrthographyRefText text={activeTip} />
                </div>
              ) : null}
            </Fragment>
          );
        })}
      </div>
    );
  }

  /**
   * guideRules — 예전 flat 3열 그리드
   * @param {{ key: string, rules: import('../lib/ruleTypes.js').Rule[] }[]} groups
   * @param {'guide' | 'quota'} scope
   */
  function renderFlatRuleGroups(groups, scope) {
    return groups.map((group, index) => {
      const groupStateKey = `${scope}:${group.key}`;
      const next = groups[index + 1];
      const currentKey = String(group.rules[0]?.dividerGroup ?? '').trim();
      const nextKey = String(next?.rules?.[0]?.dividerGroup ?? '').trim();
      const showDividerAfter =
        currentKey !== '' && nextKey !== '' && currentKey !== nextKey;
      return (
        <li
          key={group.key}
          className={showDividerAfter ? 'builtin-rule-group--divider-after' : undefined}
        >
          {renderRuleGrid(group.rules, groupStateKey)}
        </li>
      );
    });
  }

  /**
   * quotaRules — 묶음 아코디언 (기본 접힘, 3열)
   */
  function renderQuotaBundles() {
    return quotaBundles.map((bundle) => {
      const groupStateKey = `quota:${bundle.id}`;
      const bundleEnabled = bundle.rules.filter((r) =>
        isBuiltInRuleEnabled(builtInEnabled, r),
      ).length;

      return (
        <li key={bundle.id} className="builtin-rule-bundle-item">
          <details className="builtin-rule-bundle">
            <summary className="builtin-rule-bundle-summary">
              <DetailsChevron />
              <span className="builtin-rule-bundle-icon" aria-hidden="true">
                📁
              </span>
              <span className="builtin-rule-bundle-title-wrap">
                <span className="builtin-rule-bundle-title">{bundle.label}</span>
                {bundle.uiNote ? (
                  <span className="builtin-rule-bundle-note">{bundle.uiNote}</span>
                ) : null}
              </span>
              <span className="builtin-rule-bundle-meta">
                {`${bundleEnabled}/${bundle.ruleCount}`}
              </span>
            </summary>
            <div className="builtin-rule-bundle-body">
              {renderRuleGrid(bundle.rules, groupStateKey)}
            </div>
          </details>
        </li>
      );
    });
  }

  return (
    <details
      className={`${classPrefix}-details`}
      ref={detailsOpenOnceRef(defaultOpen)}
    >
      <summary
        className={`${classPrefix}-summary panel-criteria-heading`}
        data-work-guide={dataWorkGuide}
      >
        <DetailsChevron />
        {headingNumber ? (
          <span className="results-category__num" aria-hidden="true">
            {headingNumber}
          </span>
        ) : null}
        <label
          className={`${classPrefix}-select-all`}
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
        >
          <input
            ref={selectAllRef}
            type="checkbox"
            checked={allChecked}
            onChange={() => onBuiltInSetAll(!allChecked, quotaRules)}
            aria-label={selectAllAriaLabel}
          />
        </label>
        <span className={`${classPrefix}-summary-title`}>
          {title}
          <span className="panel-criteria-heading-meta">
            {`(${enabled}/${total})`}
          </span>
          {description ? (
            <span className="panel-criteria-heading-desc">{description}</span>
          ) : null}
          {sourceHref && sourceLabel ? (
            <CriteriaHoverTip tip={sourceTip || sourceLabel} variant="wrap">
              <a
                className="panel-criteria-source-link"
                href={sourceHref}
                target={sourceOnClick ? undefined : '_blank'}
                rel={sourceOnClick ? undefined : 'noopener noreferrer'}
                onClick={(e) => {
                  e.stopPropagation();
                  if (sourceOnClick) {
                    e.preventDefault();
                    sourceOnClick(e);
                  }
                }}
              >
                {sourceLabel}
              </a>
            </CriteriaHoverTip>
          ) : null}
        </span>
      </summary>
      {guideRules.length > 0 ? (
        <ul className="rule-list builtin-rule-list builtin-rule-list--guide">
          {renderFlatRuleGroups(groupedGuideRules, 'guide')}
        </ul>
      ) : null}
      <ul className="rule-list builtin-rule-list builtin-rule-list--bundles">
        {renderQuotaBundles()}
        {extraBundleItems}
      </ul>
    </details>
  );
}
