import { useCallback, useMemo, useState } from 'react';
import { registerConsistencyUnifyBatch } from '../../lib/consistencyLiteralRegister.js';
import { applyUnifyPinWithLedger } from '../../lib/consistencyDecisions.js';
import {
  getConsistencyUnifyPinnedTailWord,
  removeConsistencyUnifyEntry,
} from '../../lib/consistencyUnifyRegister.js';
import {
  listConsistencyUnifyEntries,
  MAX_CONSISTENCY_UNIFY_SLOTS,
} from '../../lib/consistencyRuleLimit.js';
import { isGuestBrowseActive } from '../../lib/guestBrowsePolicy.js';
import ConsistencyRegisterField from './ConsistencyRegisterField.jsx';
import UnifyRegisteredList from './UnifyRegisteredList.jsx';
import {
  CONSISTENCY_UNIFY_INPUT_PLACEHOLDER,
  DIRECT_WORK_UNIFY_EXAMPLE_ENTRIES,
  DIRECT_WORK_UNIFY_EXAMPLE_PINNED,
  DIRECT_WORK_UNIFY_HINT,
  GUEST_BROWSE_UNIFY_INPUT_PLACEHOLDER,
} from './constants.js';

/**
 * @param {{
 *   customRules: import('../../lib/ruleTypes.js').Rule[],
 *   onApplyRules: (
 *     next: import('../../lib/ruleTypes.js').Rule[],
 *     extra?: { consistencyDecisions?: import('../../lib/consistencyDecisions.js').ConsistencyDecision[] },
 *   ) => boolean,
 *   consistencyDecisions?: import('../../lib/consistencyDecisions.js').ConsistencyDecision[],
 *   decisionByUid?: string,
 *   inlineRegisterRow?: boolean,
 *   addButtonGuideAttr?: string,
 *   onAddButtonClick?: () => void,
 *   guidePinTailWord?: string | null,
 *   onGuidePinClick?: (tailWord: string) => void,
 *   hideHeading?: boolean,
 *   onFindRun?: () => void,
 *   findRunDisabled?: boolean,
 * }} props
 */
export default function ConsistencyUnifySection({
  customRules,
  onApplyRules,
  consistencyDecisions = [],
  decisionByUid = '',
  inlineRegisterRow = false,
  addButtonGuideAttr,
  onAddButtonClick,
  guidePinTailWord = null,
  onGuidePinClick,
  hideHeading = false,
  onFindRun,
  findRunDisabled = false,
}) {
  const [unifiedDraft, setUnifiedDraft] = useState('');
  const [dismissedUnifyExamples, setDismissedUnifyExamples] = useState(
    () => /** @type {Set<string>} */ (new Set()),
  );
  const unifyEntries = useMemo(
    () => listConsistencyUnifyEntries(customRules),
    [customRules],
  );
  const pinnedTailWord = useMemo(
    () => getConsistencyUnifyPinnedTailWord(customRules),
    [customRules],
  );
  const unifyRegisterFull = unifyEntries.length >= MAX_CONSISTENCY_UNIFY_SLOTS;
  const guestBrowse = isGuestBrowseActive();
  const unifyPlaceholder = guestBrowse
    ? GUEST_BROWSE_UNIFY_INPUT_PLACEHOLDER
    : CONSISTENCY_UNIFY_INPUT_PLACEHOLDER;
  /** 둘러보기 — 한도 안내 숨김·가이드 + 클릭 유지 (한도 자체는 유지) */
  const suppressLimitMessage = guestBrowse;
  const registerBlocked = unifyRegisterFull && !guestBrowse;

  const registerUnified = useCallback(() => {
    const input = unifiedDraft.trim() || unifyPlaceholder;
    if (
      registerConsistencyUnifyBatch(input, customRules, onApplyRules, {
        silentLimit: suppressLimitMessage,
      })
    ) {
      setUnifiedDraft('');
    }
  }, [
    customRules,
    onApplyRules,
    suppressLimitMessage,
    unifiedDraft,
    unifyPlaceholder,
  ]);

  const pinEntry = useCallback(
    (tailWord) => {
      const result = applyUnifyPinWithLedger(
        customRules,
        consistencyDecisions,
        tailWord,
        { byUid: decisionByUid },
      );
      onApplyRules(result.nextRules, {
        consistencyDecisions: result.nextDecisions,
      });
      onGuidePinClick?.(tailWord);
    },
    [
      consistencyDecisions,
      customRules,
      decisionByUid,
      onApplyRules,
      onGuidePinClick,
    ],
  );

  const removeEntry = useCallback(
    (tailWord) => {
      if (unifyEntries.length === 0) {
        setDismissedUnifyExamples((prev) => {
          const next = new Set(prev);
          next.add(tailWord);
          return next;
        });
        return;
      }
      onApplyRules(removeConsistencyUnifyEntry(customRules, tailWord));
    },
    [customRules, onApplyRules, unifyEntries.length],
  );

  const showUnifyExample = unifyEntries.length === 0;
  const unifyFindMode =
    Boolean(onFindRun) && unifyEntries.length > 0 && !unifiedDraft.trim();
  const actionLabel = unifyFindMode ? '찾기' : '등록';
  const runAction = unifyFindMode ? onFindRun : registerUnified;
  const actionDisabled = unifyFindMode ? findRunDisabled : registerBlocked;
  const unifyListEntries = showUnifyExample
    ? DIRECT_WORK_UNIFY_EXAMPLE_ENTRIES.filter(
        (row) => !dismissedUnifyExamples.has(row.tailWord),
      )
    : unifyEntries;
  const unifyListPinned = showUnifyExample
    ? DIRECT_WORK_UNIFY_EXAMPLE_PINNED
    : pinnedTailWord;

  return (
    <div className="consistency-subsection consistency-unify-section">
      {hideHeading ? null : (
        <p className="printed-page-setup__title consistency-subsection-title panel-criteria-heading">
          표기 통일하기
        </p>
      )}
      <p className="hint consistency-hint-block">
        {DIRECT_WORK_UNIFY_HINT}
      </p>
      {inlineRegisterRow ? (
        <div className="project-hub-consistency-register-row">
          <ConsistencyRegisterField
            value={unifiedDraft}
            onChange={setUnifiedDraft}
            onRegister={runAction}
            placeholder={unifyPlaceholder}
            ariaLabel="표기 통일하기"
            registerDisabled={actionDisabled}
            hideLimitTitle={suppressLimitMessage}
            addButtonGuideAttr={addButtonGuideAttr}
            onAddButtonClick={onAddButtonClick}
            addLabel={actionLabel}
            addAriaLabel={actionLabel}
          />
          <UnifyRegisteredList
            entries={unifyListEntries}
            pinnedTailWord={unifyListPinned}
            onPin={pinEntry}
            onRemove={removeEntry}
            guidePinTailWord={guidePinTailWord}
            readOnly={showUnifyExample}
          />
        </div>
      ) : (
        <>
          <ConsistencyRegisterField
            value={unifiedDraft}
            onChange={setUnifiedDraft}
            onRegister={runAction}
            placeholder={unifyPlaceholder}
            ariaLabel="표기 통일하기"
            registerDisabled={actionDisabled}
            hideLimitTitle={suppressLimitMessage}
            addButtonGuideAttr={addButtonGuideAttr}
            onAddButtonClick={onAddButtonClick}
            addLabel={actionLabel}
            addAriaLabel={actionLabel}
          />
          <UnifyRegisteredList
            entries={unifyListEntries}
            pinnedTailWord={unifyListPinned}
            onPin={pinEntry}
            onRemove={removeEntry}
            guidePinTailWord={guidePinTailWord}
            readOnly={showUnifyExample}
          />
        </>
      )}
    </div>
  );
}
