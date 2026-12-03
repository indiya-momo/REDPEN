/**
 * 마이페이지 「나의 프로젝트」 그리드 — 개요·편집 화면 공통 단일 UI.
 * 편집 패널은 ProjectHubEditorPage에서 이 컴포넌트 아래에만 붙인다.
 */
import { useEffect, useMemo, useState } from 'react';
import {
  buildMockLibrarySlots,
  formatLibrarySlotGauge,
  planLibraryShelfCards,
} from '../../lib/mypageProjectDisplay.js';
import { assertPaidShareOrAlert, isPaidUser } from '../../lib/paidPlanGate.js';
import { issueSharePackageLink } from '../../lib/issueSharePackageLink.js';
import { showAppAlert } from '../../lib/appDialog.js';
import { formatCriteriaPresetLimitMessage } from '../../lib/criteriaPresetLimit.js';
import { useProjectHubActions } from '../../hooks/useProjectHubActions.js';
import { useProjectHubLibrary } from '../../hooks/useProjectHubLibrary.js';
import { useProjectTagFilter } from '../../hooks/useProjectTagFilter.js';
import ProjectLibraryCard from './ProjectLibraryCard.jsx';
import ProjectLibraryEmptySlot from './ProjectLibraryEmptySlot.jsx';
import SharePreviewModal from './SharePreviewModal.jsx';
import './project-library.css';
import ProjectHubTagFilters from './ProjectHubTagFilters.jsx';

/**
 * @param {{
 *   uid: string,
 *   email: string,
 *   selectedCardId?: string | null,
 *   onSelectCard?: (cardId: string) => void,
 *   library?: ReturnType<typeof useProjectHubLibrary>,
 *   tagFilter?: ReturnType<typeof useProjectTagFilter>,
 *   actions?: ReturnType<typeof useProjectHubActions>,
 *   onOpenSection?: () => void,
 *   sharePreviewCardId?: string | null,
 *   onSharePreviewCardIdChange?: (cardId: string | null) => void,
 *   profileSyncDone?: boolean,
 * }} props
 */
export default function ProjectHubLibraryPanel({
  uid,
  email,
  selectedCardId = null,
  onSelectCard,
  library: libraryProp,
  tagFilter: tagFilterProp,
  actions: actionsProp,
  onOpenSection,
  sharePreviewCardId: sharePreviewCardIdProp,
  onSharePreviewCardIdChange,
  profileSyncDone = true,
}) {
  const libraryInternal = useProjectHubLibrary(uid, email, {
    profileSyncDone,
  });
  const library = libraryProp ?? libraryInternal;
  const { previewCards, loading, slotLabel, slotPlan, projects, maxSlots } =
    library;
  const slotLimitMessage = formatCriteriaPresetLimitMessage(
    maxSlots ?? undefined,
  );

  const tagFilterInternal = useProjectTagFilter(previewCards);
  const tagFilter = tagFilterProp ?? tagFilterInternal;
  const { tagFilter: activeTag, setTagFilter, tagFilterOptions, filteredCards } =
    tagFilter;

  const actionsInternal = useProjectHubActions(library);
  const actions = actionsProp ?? actionsInternal;

  const [internalSharePreviewCardId, setInternalSharePreviewCardId] = useState(
    /** @type {string | null} */ (null),
  );
  const [shelfExpanded, setShelfExpanded] = useState(false);
  const [shareAvailable, setShareAvailable] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const id = String(uid ?? '').trim();
    if (!id) {
      setShareAvailable(false);
      return undefined;
    }
    void isPaidUser(id).then((paid) => {
      if (!cancelled) setShareAvailable(paid);
    });
    return () => {
      cancelled = true;
    };
  }, [uid, profileSyncDone]);

  const isSharePreviewControlled = onSharePreviewCardIdChange !== undefined;
  const sharePreviewCardId = isSharePreviewControlled
    ? (sharePreviewCardIdProp ?? null)
    : internalSharePreviewCardId;
  const openSharePreview = (cardId) => {
    void (async () => {
      if (!(await assertPaidShareOrAlert(uid))) return;
      if (isSharePreviewControlled) {
        onSharePreviewCardIdChange(cardId);
        return;
      }
      setInternalSharePreviewCardId(cardId);
    })();
  };
  const closeSharePreview = () => {
    if (isSharePreviewControlled) {
      onSharePreviewCardIdChange(null);
      return;
    }
    setInternalSharePreviewCardId(null);
  };

  const shelf = useMemo(
    () => planLibraryShelfCards(previewCards, { expanded: shelfExpanded }),
    [previewCards, shelfExpanded],
  );

  const librarySlots = useMemo(
    () => buildMockLibrarySlots(shelf.visibleCards),
    [shelf.visibleCards],
  );

  const sharePreviewCard = useMemo(
    () => previewCards.find((card) => card.id === sharePreviewCardId) ?? null,
    [previewCards, sharePreviewCardId],
  );

  const openShareLink = async (cardId) => {
    const ruleSet = (projects ?? []).find((p) => p.id === cardId);
    if (!ruleSet) {
      await showAppAlert('프로젝트를 찾을 수 없습니다.');
      return;
    }
    await issueSharePackageLink({ uid, ruleSet });
  };

  /**
   * @param {import('../../presentation/projectCardViewModel.js').ProjectCardViewModel} card
   */
  function renderLibraryCard(card) {
    return (
      <ProjectLibraryCard
        key={card.id}
        card={card}
        nameEditable={false}
        selected={card.id === selectedCardId}
        onSelect={onSelectCard ? () => onSelectCard(card.id) : undefined}
        onStartWork={() => void actions.handleStartWork(card.id)}
        onDuplicate={() => void actions.handleDuplicate(card.id)}
        onDelete={() => void actions.handleDelete(card.id, card.title)}
        onSharePreview={() => openSharePreview(card.id)}
        shareAvailable={shareAvailable}
      />
    );
  }

  const gaugeLabel =
    typeof slotLabel === 'string' && slotLabel
      ? slotLabel
      : formatLibrarySlotGauge(previewCards.length);

  return (
    <>
      <section
        className={`mypage__card mypage__project-hub${onOpenSection ? ' mypage__card--nav-link' : ''}`}
        aria-labelledby="mypage-project-hub-title"
        role={onOpenSection ? 'button' : undefined}
        tabIndex={onOpenSection ? 0 : undefined}
        onClick={onOpenSection}
        onKeyDown={
          onOpenSection
            ? (event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  onOpenSection();
                }
              }
            : undefined
        }
      >
        <div className="mypage__project-hub-head">
          <div>
            <div className="mypage__project-hub-title-row">
              <h1 id="mypage-project-hub-title" className="mypage__page-title">
                나의 프로젝트
              </h1>
            </div>
          </div>
          <p className="mypage__project-slot-gauge" aria-live="polite">
            저장 <strong>{gaugeLabel}</strong>
          </p>
        </div>

        {loading ? (
          <p className="mypage__project-loading" role="status">
            프로젝트를 불러오는 중…
          </p>
        ) : (
          <div
            className="mypage__project-hub-body"
            inert={onOpenSection ? true : undefined}
          >
            <ProjectHubTagFilters
              options={tagFilterOptions}
              value={activeTag}
              onChange={setTagFilter}
            />

            <div className="mypage-proto__grid mypage-proto__grid--triple">
              {activeTag ? (
                <>
                  {filteredCards.map((card) => renderLibraryCard(card))}
                  {filteredCards.length === 0 ? (
                    <p className="mypage__project-filter-empty" role="status">
                      선택한 태그에 해당하는 프로젝트가 없습니다.
                    </p>
                  ) : null}
                </>
              ) : shelf.expanded ? (
                shelf.visibleCards.map((card) => renderLibraryCard(card))
              ) : (
                (() => {
                  let emptyOrdinal = 0;
                  return librarySlots.map((card, index) => {
                    if (card) return renderLibraryCard(card);
                    emptyOrdinal += 1;
                    const locked =
                      emptyOrdinal > (slotPlan?.actionableEmptySlotCount ?? 0);
                    return (
                      <ProjectLibraryEmptySlot
                        key={`library-empty-slot-${index}`}
                        locked={locked}
                        limitMessage={locked ? slotLimitMessage : undefined}
                        onLockedClick={
                          locked
                            ? () => {
                                void showAppAlert({
                                  title: '저장 한도',
                                  message: slotLimitMessage,
                                });
                              }
                            : undefined
                        }
                      />
                    );
                  });
                })()
              )}
            </div>

            {!activeTag && shelf.canExpand ? (
              <div className="mypage__project-shelf-more">
                <button
                  type="button"
                  className="mypage__project-shelf-more-btn"
                  onClick={(event) => {
                    event.stopPropagation();
                    setShelfExpanded((prev) => !prev);
                  }}
                >
                  {shelf.expanded
                    ? '접기'
                    : `더 보기 (${shelf.hiddenCount})`}
                </button>
              </div>
            ) : null}
          </div>
        )}
      </section>

      {!isSharePreviewControlled && sharePreviewCard ? (
        <SharePreviewModal
          card={sharePreviewCard}
          ruleSet={
            (projects ?? []).find((p) => p.id === sharePreviewCard.id) ?? null
          }
          uid={uid}
          onClose={closeSharePreview}
          onCreateShareLink={() => openShareLink(sharePreviewCard.id)}
        />
      ) : null}
    </>
  );
}
