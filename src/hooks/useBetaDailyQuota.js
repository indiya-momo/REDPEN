/**
 * MainScreen용 한도 UI 상태: 로딩·소비 여부·탭별 count·보너스 플래그.
 * getBetaDailyQuotaStatus 주기적/수동 refresh (onBetaQuotaConsumed).
 * 검수 버튼 비활성·안내 문구의 데이터 소스.
 */
import { useCallback, useEffect, useState } from 'react';
import {
  BETA_TAB_LIMIT_DEFAULT,
  getBetaDailyQuotaStatus,
  isBetaDailyQuotaEnforcedForUser,
  isLocalDevQuotaRelaxed,
} from '../lib/betaDailyQuota.js';
import { fetchQuotaPolicy } from '../lib/quotaPolicyCloud.js';
import { subscribeTrialStateChange } from '../lib/trialCouponLocal.js';

/** @param {string} uid @param {string} [email] @param {unknown} [plan] */
export function useBetaDailyQuota(uid, email = '', plan) {
  const [loading, setLoading] = useState(true);
  const [spellingConsumed, setSpellingConsumed] = useState(false);
  const [consistencyConsumed, setConsistencyConsumed] = useState(false);
  const [unifyConsumed, setUnifyConsumed] = useState(false);
  const [spellingCount, setSpellingCount] = useState(0);
  const [consistencyCount, setConsistencyCount] = useState(0);
  const [unifyCount, setUnifyCount] = useState(0);
  const [spellingTabLimit, setSpellingTabLimit] = useState(
    BETA_TAB_LIMIT_DEFAULT,
  );
  const [consistencyTabLimit, setConsistencyTabLimit] = useState(
    BETA_TAB_LIMIT_DEFAULT,
  );
  const [unifyTabLimit, setUnifyTabLimit] = useState(BETA_TAB_LIMIT_DEFAULT);
  const [hasFeedbackBonusToday, setHasFeedbackBonusToday] = useState(false);
  const [hasBoostApprovedToday, setHasBoostApprovedToday] = useState(false);
  const [dailyLimit, setDailyLimit] = useState(BETA_TAB_LIMIT_DEFAULT);
  const [signupBonusSpellingRemaining, setSignupBonusSpellingRemaining] =
    useState(0);
  const [signupBonusConsistencyRemaining, setSignupBonusConsistencyRemaining] =
    useState(0);
  const [dayId, setDayId] = useState('');
  const [quotaMode, setQuotaMode] = useState('limited');
  const [enforcedState, setEnforcedState] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const policy = await fetchQuotaPolicy();
      const mode = isLocalDevQuotaRelaxed() ? 'dev' : policy.mode;
      setQuotaMode(mode);
      const enforced = isBetaDailyQuotaEnforcedForUser(
        uid,
        email,
        plan,
        policy.serverNowMs,
      );
      setEnforcedState(enforced);
      if (!enforced && mode !== 'dev') {
        setSpellingConsumed(false);
        setConsistencyConsumed(false);
        setUnifyConsumed(false);
        setSpellingCount(0);
        setConsistencyCount(0);
        setUnifyCount(0);
        setSpellingTabLimit(BETA_TAB_LIMIT_DEFAULT);
        setConsistencyTabLimit(BETA_TAB_LIMIT_DEFAULT);
        setUnifyTabLimit(BETA_TAB_LIMIT_DEFAULT);
        setHasFeedbackBonusToday(false);
        setHasBoostApprovedToday(false);
        setDailyLimit(BETA_TAB_LIMIT_DEFAULT);
        setSignupBonusSpellingRemaining(0);
        setSignupBonusConsistencyRemaining(0);
        setDayId('');
        return;
      }
      setLoading(true);
      const status = await getBetaDailyQuotaStatus(uid, email);
      setSpellingConsumed(status.spellingConsumed);
      setConsistencyConsumed(status.consistencyConsumed);
      setUnifyConsumed(status.unifyConsumed);
      setSpellingCount(status.spellingCount);
      setConsistencyCount(status.consistencyCount);
      setUnifyCount(status.unifyCount);
      setSpellingTabLimit(
        status.spellingTabLimit ?? status.tabLimit ?? BETA_TAB_LIMIT_DEFAULT,
      );
      setConsistencyTabLimit(
        status.consistencyTabLimit ?? BETA_TAB_LIMIT_DEFAULT,
      );
      setUnifyTabLimit(status.unifyTabLimit ?? BETA_TAB_LIMIT_DEFAULT);
      setHasFeedbackBonusToday(status.hasFeedbackBonusToday);
      setHasBoostApprovedToday(false);
      setDailyLimit(status.dailyLimit ?? BETA_TAB_LIMIT_DEFAULT);
      setSignupBonusSpellingRemaining(
        status.signupBonusSpellingRemaining ?? 0,
      );
      setSignupBonusConsistencyRemaining(
        status.signupBonusConsistencyRemaining ?? 0,
      );
      setDayId(status.dayId);
    } finally {
      setLoading(false);
    }
  }, [uid, email, plan]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  // 무료권·쿠폰 상태가 바뀌거나(다른 창 포함) 창으로 돌아오면 한도 상태를 다시 읽는다
  const [, setTrialTick] = useState(0);
  useEffect(() => {
    const onTrialChange = () => {
      setTrialTick((n) => n + 1);
      void refresh();
    };
    let lastMode = quotaMode;
    const onFocus = () => {
      if (document.visibilityState !== 'visible') return;
      void fetchQuotaPolicy().then((policy) => {
        const mode = isLocalDevQuotaRelaxed() ? 'dev' : policy.mode;
        if (mode === lastMode) return;
        lastMode = mode;
        onTrialChange();
      });
    };
    const unsubscribe = subscribeTrialStateChange(onTrialChange);
    window.addEventListener('focus', onFocus);
    return () => {
      unsubscribe();
      window.removeEventListener('focus', onFocus);
    };
  }, [refresh, uid, email, plan]);

  const enforced = enforcedState;
  const canRunSpellingCheck = !enforced || (!loading && !spellingConsumed);
  const canRunConsistencyCheck =
    !enforced || (!loading && !consistencyConsumed);
  const canRunUnifyCheck = !enforced || (!loading && !unifyConsumed);

  const spellingRemaining = Math.max(0, spellingTabLimit - spellingCount);
  const consistencyRemaining = Math.max(
    0,
    consistencyTabLimit - consistencyCount,
  );
  const unifyRemaining = Math.max(0, unifyTabLimit - unifyCount);

  return {
    loading,
    enforced,
    quotaMode,
    canRunSpellingCheck,
    canRunConsistencyCheck,
    canRunUnifyCheck,
    spellingConsumed,
    consistencyConsumed,
    unifyConsumed,
    spellingCount,
    consistencyCount,
    unifyCount,
    spellingRemaining,
    consistencyRemaining,
    unifyRemaining,
    spellingTabLimit,
    consistencyTabLimit,
    unifyTabLimit,
    /** @deprecated 맞춤법 한도와 동일 */
    tabLimit: spellingTabLimit,
    hasFeedbackBonusToday,
    hasBoostApprovedToday,
    dailyLimit,
    signupBonusSpellingRemaining,
    signupBonusConsistencyRemaining,
    dayId,
    refresh,
  };
}
