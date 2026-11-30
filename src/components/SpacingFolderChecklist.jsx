import { useMemo, useState } from 'react';
import {
  listSpacingFolderBundles,
  normalizeSpacingFolderEnabled,
} from '../lib/spacingFolderBundles.js';
import OrthographyRefText from './OrthographyRefText.jsx';
import DetailsChevron from './DetailsChevron.jsx';

/**
 * 「맞춤법 규칙」 폴더 목록 안의 하위 폴더 「띄어쓰기」 — 묶음 on/off.
 * BuiltinSpellingPanel의 묶음 아코디언(교육부 개정 용어 등) 바로 아래 `<li>`로 들어간다.
 * 행 마크업은 BuiltinSpellingPanel 규칙 행과 같다(체크박스 · 이름 · 찾을 말 → 바꿀 말 · 클릭 팁).
 * @param {{
 *   spacingFolderEnabled?: Record<string, boolean>,
 *   onSpacingFolderToggle: (bundleId: string) => void,
 * }} props
 */
export default function SpacingFolderChecklist({
  spacingFolderEnabled,
  onSpacingFolderToggle,
}) {
  const [openTipId, setOpenTipId] = useState(/** @type {string | null} */ (null));
  const bundles = useMemo(() => listSpacingFolderBundles(), []);
  const enabled = useMemo(
    () => normalizeSpacingFolderEnabled(spacingFolderEnabled),
    [spacingFolderEnabled],
  );
  const total = bundles.length;
  const activeCount = bundles.filter((b) => enabled[b.bundleId] === true).length;

  return (
    <li className="builtin-rule-bundle-item builtin-spelling-spacing-folder-scroll">
      <details className="builtin-rule-bundle spacing-folder-bundle">
        <summary className="builtin-rule-bundle-summary">
          <DetailsChevron />
          <span className="builtin-rule-bundle-icon" aria-hidden="true">
            📁
          </span>
          <span className="builtin-rule-bundle-title-wrap">
            <span className="builtin-rule-bundle-title">띄어쓰기</span>
          </span>
          <span className="builtin-rule-bundle-meta">{`${activeCount}/${total}`}</span>
        </summary>
        <div className="builtin-rule-bundle-body">
          <div className="builtin-rule-group builtin-rule-group--cols-1">
            {bundles.map((bundle) => {
              const tipOpen = openTipId === bundle.bundleId;
              const toggleTip = () =>
                setOpenTipId((prev) => (prev === bundle.bundleId ? null : bundle.bundleId));
              return (
                <div key={bundle.bundleId} className="builtin-rule-entry-wrap">
                  <div className="builtin-rule-entry">
                    <div className="builtin-rule-row-wrap builtin-rule-item">
                      <div className="rule-row builtin-rule-row">
                        <input
                          type="checkbox"
                          checked={enabled[bundle.bundleId] === true}
                          onChange={() => onSpacingFolderToggle(bundle.bundleId)}
                          aria-label={bundle.label}
                        />
                        <div className="rule-text builtin-rule-text">
                          <span
                            className={`builtin-rule-label caution-inline-tip-trigger${tipOpen ? ' caution-inline-tip-trigger--open' : ''}`}
                            role="button"
                            tabIndex={0}
                            onClick={toggleTip}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                toggleTip();
                              }
                            }}
                            aria-expanded={tipOpen}
                          >
                            <span className="spacing-folder-label">
                              <OrthographyRefText text={bundle.label} />
                            </span>
                            {bundle.example ? (
                              <span className="spacing-folder-example">
                                <span className="find">{bundle.example.find}</span>
                                <span className="arrow">→</span>
                                <span className="replace">{bundle.example.replace}</span>
                              </span>
                            ) : null}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                  {tipOpen ? (
                    <div className="builtin-rule-tip-inline">
                      <OrthographyRefText text={bundle.tipLines.join('\n')} />
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
      </details>
    </li>
  );
}
