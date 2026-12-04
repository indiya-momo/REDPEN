/**
 * 표기 통일 찾기 실행 (1차 discover + 조립·리뷰).
 * 화면은 결과를 받기만 한다. 1차 스캔 비용은 늘리지 않는다.
 */

import {
  discoverSpacingUnifyCandidatesAsync,
  enrichClustersWithItemHitsAsync,
} from './unifyCandidateDiscover.js';
import { countUnifyListAccordionItems } from './unifyCandidateGrouping.js';
import { filterSeriesSatellitesByNoiseList } from './unifyCandidateSatellites.js';
import {
  assembleUnifyListBase,
  finalizeUnifyListGroupsAsync,
} from './unifyFindListPipeline.js';
import { dropJosaPlusPredicateFromGroups } from './unifyPredicateBucket.js';
import {
  mergeReviewedClustersIntoGroups,
  runJosaSlmReviewOnClusterGroups,
} from './unifyJosaReviewSlm/index.js';
import { runPredicateSlmReviewOnClusterGroups } from './unifyPredicateReviewSlm/index.js';
import { collectUnifyListTriage } from './unifyListStemTriage.js';
import { createUnifyFindBench, snapshotUnifyFindDiag } from './unifyFindBench.js';
import { runStdictPosReviewOnClusterGroups } from './unifyStdictPos.js';
import { buildSeriesMajoritySoftPreselect } from './unifySeriesMajorityPreselect.js';
import {
  isUnifyJosaSlmReviewEnabled,
  isUnifyPredicateSlmReviewEnabled,
  isUnifyStdictPosReviewEnabled,
} from './featureFlags.js';

/**
 * @param {import('./unifyCandidateGrouping.js').ClusterGroup[]} groups
 */
export function summarizeUnifyListSnapshot(groups) {
  const listClusters = (groups ?? []).flatMap((g) => g.clusters ?? []);
  return {
    listClusters,
    countedClusters: listClusters,
    itemCount: countUnifyListAccordionItems(groups),
    findings: listClusters.reduce((n, c) => n + (c.totalCount ?? 0), 0),
    hiddenPdfKeys: new Set(),
  };
}

/**
 * @param {string[]} pageTexts
 * @param {{ onSlmReviewing?: (v: boolean) => void }} [opts]
 */
export async function runUnifyCandidateFindPipeline(pageTexts, opts = {}) {
  const onSlmReviewing =
    typeof opts.onSlmReviewing === 'function' ? opts.onSlmReviewing : () => {};

  const kiwiDiagBefore = await snapshotUnifyFindDiag();
  const bench = createUnifyFindBench({
    pages: pageTexts.length,
    slmJosa: isUnifyJosaSlmReviewEnabled(),
    slmPred: isUnifyPredicateSlmReviewEnabled(),
    stdict: isUnifyStdictPosReviewEnabled(),
    ...kiwiDiagBefore,
  });

  const result = await discoverSpacingUnifyCandidatesAsync(pageTexts, {
    includeRaw: true,
    maxClusters: Infinity,
  });
  bench.mark('1_discover');
  const kiwiDiagAfterDiscover = await snapshotUnifyFindDiag();

  const next = await enrichClustersWithItemHitsAsync(
    result.clusters ?? [],
    pageTexts,
  );
  bench.mark('2_enrichClusters');
  const kiwiDiagAfterEnrich1 = await snapshotUnifyFindDiag();

  const ruleStrip = assembleUnifyListBase(next, result.rawByKey);
  let workingGroups = ruleStrip.groups;
  const ruleExcluded = ruleStrip.ruleExcluded;
  bench.mark('3_groupStrip');

  /** @type {null | Record<string, unknown>} */
  let stdictSummary = null;
  /** @type {string[]} */
  let stdictSeriesIds = [];
  /** @type {string[]} */
  let stdictClusterKeys = [];
  /** @type {Map<string, import('./unifyCandidateDiscover.js').UnifySpacingCluster>} */
  let slmByKey = new Map();
  let dropped = 0;
  /** @type {null | Record<string, unknown>} */
  let josaSummary = null;
  /** @type {string[]} */
  let dropSeriesIds = [];
  /** @type {string[]} */
  let dropClusterKeys = [];
  /** @type {Map<string, { status: 'needs_review' }>} */
  let needsReviewByKey = new Map();
  /** @type {null | Record<string, unknown>} */
  let predicateSummary = null;

  const needSlm =
    isUnifyJosaSlmReviewEnabled() || isUnifyPredicateSlmReviewEnabled();
  const needStdict = isUnifyStdictPosReviewEnabled();
  if (needSlm || needStdict) onSlmReviewing(true);
  try {
    if (needStdict) {
      try {
        const stdictResult = await runStdictPosReviewOnClusterGroups(
          workingGroups,
        );
        workingGroups = stdictResult.groups;
        stdictSeriesIds = stdictResult.marks.seriesIds;
        stdictClusterKeys = stdictResult.marks.clusterKeys;
        workingGroups = dropJosaPlusPredicateFromGroups(workingGroups, {
          stdictPredicateKeys: stdictClusterKeys,
        });
        workingGroups = filterSeriesSatellitesByNoiseList(workingGroups);
        stdictSummary = {
          ...stdictResult.summary,
          ran: true,
        };
      } catch (err) {
        stdictSummary = {
          ran: true,
          reviewed: 0,
          movedNounToPredicate: [],
          error: err instanceof Error ? err.message : String(err),
        };
      }
    } else {
      workingGroups = dropJosaPlusPredicateFromGroups(workingGroups);
      workingGroups = filterSeriesSatellitesByNoiseList(workingGroups);
    }

    if (isUnifyJosaSlmReviewEnabled()) {
      const { loadJosaSlmRunnerIfEnabled } = await import(
        './unifyJosaReviewSlm/loadRunner.js'
      );
      const runnerOpts = await loadJosaSlmRunnerIfEnabled();
      const slmResult = await runJosaSlmReviewOnClusterGroups(workingGroups, {
        ...(runnerOpts ?? {}),
        pageTexts,
      });
      slmByKey = slmResult.reviewedByKey;
      dropped = slmResult.droppedCount;
      josaSummary = slmResult.summary;
      workingGroups = mergeReviewedClustersIntoGroups(workingGroups, slmByKey);
    }

    if (isUnifyPredicateSlmReviewEnabled()) {
      const { loadPredicateSlmRunnerIfEnabled } = await import(
        './unifyPredicateReviewSlm/loadRunner.js'
      );
      const predRunner = await loadPredicateSlmRunnerIfEnabled();
      const predResult = await runPredicateSlmReviewOnClusterGroups(
        workingGroups,
        { ...(predRunner ?? {}) },
      );
      workingGroups = predResult.groups;
      dropSeriesIds = predResult.drop.seriesIds;
      dropClusterKeys = predResult.drop.clusterKeys;
      needsReviewByKey = predResult.needsReviewByClusterKey;
      predicateSummary = predResult.summary;
    }
  } finally {
    if (needSlm || needStdict) onSlmReviewing(false);
  }
  bench.mark('4_review_slm_stdict');

  const triage = collectUnifyListTriage(workingGroups);

  workingGroups = await finalizeUnifyListGroupsAsync(workingGroups, pageTexts);
  bench.mark('5_enrichGroups_sort');

  const snap = summarizeUnifyListSnapshot(workingGroups);
  const softPre = buildSeriesMajoritySoftPreselect(workingGroups);
  const kiwiDiagDone = await snapshotUnifyFindDiag();
  const morphInactive = Boolean(kiwiDiagDone.noiseFilterEnabled);
  const zeroOccClusters = snap.listClusters.filter(
    (c) => (c.totalCount ?? 0) === 0,
  ).length;
  bench.done({
    clusters: next.length,
    listClusters: snap.listClusters.length,
    countedClusters: snap.countedClusters.length,
    listItemCount: snap.itemCount,
    occTotal: snap.findings,
    zeroOccClusters,
    kiwiBefore: kiwiDiagBefore,
    kiwiAfterDiscover: kiwiDiagAfterDiscover,
    kiwiAfterEnrich1: kiwiDiagAfterEnrich1,
    kiwiDone: kiwiDiagDone,
    morphFilterActive: false,
    morphFilterInactive: morphInactive,
    docSuffixDropped: 0,
    note: '1차 찾기=DocSuffix 없음 · 2차 진입 시 적용 · 완료 팝업 없음',
  });

  return {
    ok: true,
    clusters: next,
    rawByKey: result.rawByKey,
    workingGroups,
    slmByKey,
    dropped,
    dropSeriesIds,
    dropClusterKeys,
    needsReviewByKey,
    stdictSeriesIds,
    stdictClusterKeys,
    ruleExcluded,
    josaSummary,
    predicateSummary,
    stdictSummary,
    triage,
    snap,
    softPre,
    morphInactive,
    bench,
  };
}
