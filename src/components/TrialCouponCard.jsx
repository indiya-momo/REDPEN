/**
 * 마이페이지 「회원 정보」 — 사용권 카드.
 * 12월 캠페인은 쿠폰 코드를 입력한 뒤 등록하기. 자동 등록하지 않는다.
 */
import { useCallback, useEffect, useState } from 'react';
import { showAppAlert, showAppConfirm } from '../lib/appDialog.js';
import {
  registerDecemberPromo,
  registerFeedbackUsage,
} from '../lib/feedbackUsageCloud.js';
import { couponInputFromDecemberPromoLink } from '../lib/openMyPageWindow.js';
import {
  isDecemberCampaignOpen,
  isDecemberPromoCode,
} from '../lib/quotaPolicy.js';
import {
  TRIAL_POLICY,
  couponActiveEndDayId,
  describeDecemberPromo,
  describeFeedbackUsage,
  describeTrialCoupon,
  formatDayIdMonthDay,
  kstDayIdFromMs,
} from '../lib/trialCoupon.js';
import {
  readLocalTrialState,
  subscribeTrialStateChange,
  writeLocalTrialState,
} from '../lib/trialCouponLocal.js';
import {
  activateTrialCoupon,
  refreshTrialState,
  registerEventListCoupon,
} from '../lib/trialCouponStore.js';
import { fetchQuotaPolicy } from '../lib/quotaPolicyCloud.js';
import { trackCouponRegistered } from '../lib/analytics.js';
import './trial-coupon-card.css';

const CAMPAIGN_COUPON_SKIP_MESSAGE =
  '12월에는 기존 쿠폰을 실행하지 않습니다. 공지 또는 카카오톡의 쿠폰 코드를 입력해 등록해 주세요. 1월부터는 유료입니다.';

const JANUARY_EXTRA_COUPON_TIP =
  '피드백을 남기면 2027년 1월부터 사용 가능한 7일 무제한 쿠폰을 한 장 더 드립니다!';

const REGISTER_FAIL_MESSAGE = {
  period_before:
    '사용권은 2027년 1월 1일부터 1월 31일까지 등록할 수 있습니다.',
  period_after:
    '사용권 등록 기간(2027년 1월 1일 ~ 1월 31일)이 지났습니다.',
  not_eligible:
    '등록할 사용권이 없습니다. 피드백을 남긴 계정으로 로그인해 주세요.',
  already:
    '이 계정은 이미 사용권을 등록했습니다. 계정당 1회만 등록할 수 있습니다.',
  invalid_code:
    '쿠폰 코드가 올바르지 않습니다. 공지 또는 카카오톡에 있는 코드를 확인해 주세요.',
};

const DECEMBER_REGISTER_FAIL_MESSAGE = {
  period_before: '12월 사용권은 2026년 12월 1일부터 등록할 수 있습니다.',
  period_after: '12월 사용권 등록 기간이 지났습니다.',
  invalid_code:
    '쿠폰 코드가 올바르지 않습니다. 공지 또는 카카오톡에 있는 코드를 확인해 주세요.',
};

function isCallableGap(reason, serverMessage) {
  const blob = `${reason ?? ''} ${serverMessage ?? ''}`.toLowerCase();
  return /internal|not-found|not_found|unavailable/.test(blob);
}

function cleanedServerMessage(serverMessage) {
  if (typeof serverMessage !== 'string' || !serverMessage.trim()) return '';
  const cleaned = serverMessage
    .replace(/^Firebase:\s*/i, '')
    .replace(/\s*\([^)]*\)\s*$/, '')
    .trim();
  if (!cleaned || /^internal$/i.test(cleaned)) return '';
  return cleaned;
}

function registerFailMessage(reason, serverMessage) {
  if (reason && REGISTER_FAIL_MESSAGE[reason]) {
    return REGISTER_FAIL_MESSAGE[reason];
  }
  if (isCallableGap(reason, serverMessage)) {
    return '등록하지 못했습니다. 잠시 후 다시 시도해 주세요.';
  }
  return (
    cleanedServerMessage(serverMessage) ||
    '등록하지 못했습니다. 네트워크를 확인한 뒤 다시 시도해 주세요.'
  );
}

function decemberRegisterFailMessage(reason, serverMessage) {
  if (reason && DECEMBER_REGISTER_FAIL_MESSAGE[reason]) {
    return DECEMBER_REGISTER_FAIL_MESSAGE[reason];
  }
  if (isCallableGap(reason, serverMessage)) {
    return '등록하지 못했습니다. 잠시 후 다시 시도해 주세요.';
  }
  return (
    cleanedServerMessage(serverMessage) ||
    '등록하지 못했습니다. 네트워크를 확인한 뒤 다시 시도해 주세요.'
  );
}

/** @param {{ uid: string }} props */
export default function TrialCouponCard({ uid }) {
  const id = String(uid ?? '').trim();
  const [state, setState] = useState(() => readLocalTrialState(id));
  const [busy, setBusy] = useState(false);
  const [couponInput, setCouponInput] = useState(() =>
    couponInputFromDecemberPromoLink(),
  );

  useEffect(() => {
    const filled = couponInputFromDecemberPromoLink();
    if (filled) setCouponInput(filled);
  }, []);

  useEffect(() => {
    if (!id) return undefined;
    let cancelled = false;
    setState(readLocalTrialState(id));
    void refreshTrialState(id).then((next) => {
      if (!cancelled) setState(next);
    });
    const unsubscribe = subscribeTrialStateChange(() => {
      setState(readLocalTrialState(id));
    });
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [id]);

  const card = describeTrialCoupon(state);
  const december = describeDecemberPromo(state, Date.now());
  const usage = describeFeedbackUsage(state, Date.now());

  const handleActivate = useCallback(async (couponId) => {
    if (busy || !id) return;
    setBusy(true);
    try {
      const policy = await fetchQuotaPolicy();
      if (isDecemberCampaignOpen(policy.serverNowMs || Date.now())) {
        await showAppAlert({
          title: '안내',
          message: CAMPAIGN_COUPON_SKIP_MESSAGE,
        });
        return;
      }
      const endLabel = formatDayIdMonthDay(
        couponActiveEndDayId(kstDayIdFromMs()),
      );
      const ok = await showAppConfirm({
        title: '사용권 실행',
        message: `오늘부터 ${endLabel}까지 ${TRIAL_POLICY.couponUnlimitedDays}일 동안(오늘 포함) 맞춤법·표기 통일 검수를 횟수 제한 없이 쓸 수 있습니다.\n실행하면 되돌릴 수 없습니다. 실행하시겠어요?`,
        confirmLabel: '실행하기',
      });
      if (!ok) return;
      const result = await activateTrialCoupon(id, Date.now(), couponId);
      setState(result.state);
      if (!result.ok) {
        await showAppAlert({
          title: '안내',
          message:
            result.reason === 'promo_unlimited'
              ? CAMPAIGN_COUPON_SKIP_MESSAGE
              : result.reason === 'not_claimable'
                ? '지금은 실행할 수 없는 사용권입니다. 기한이 지났거나 이미 실행되었습니다.'
                : '실행하지 못했습니다. 네트워크를 확인한 뒤 다시 시도해 주세요.',
        });
      }
    } catch {
      await showAppAlert({
        title: '안내',
        message:
          '처리하지 못했습니다. 네트워크를 확인한 뒤 다시 시도해 주세요.',
      });
    } finally {
      setBusy(false);
    }
  }, [busy, id]);

  const handleRegisterDecember = useCallback(async () => {
    if (busy || !id) return;
    const code = couponInput.trim();
    if (!code) {
      await showAppAlert({
        title: '쿠폰 등록',
        message: '코드를 입력해 주세요.',
      });
      return;
    }
    if (!isDecemberPromoCode(code)) {
      setBusy(true);
      try {
        const result = await registerEventListCoupon(id, code);
        if (!result.ok) {
          await showAppAlert({
            title: '쿠폰 등록',
            message: decemberRegisterFailMessage(
              result.reason === 'invalid_code' ? 'invalid_code' : 'error',
            ),
          });
          return;
        }
        setState(result.state);
      } catch {
        await showAppAlert({
          title: '쿠폰 등록',
          message:
            '처리하지 못했습니다. 네트워크를 확인한 뒤 다시 시도해 주세요.',
        });
      } finally {
        setBusy(false);
      }
      return;
    }
    const ok = await showAppConfirm({
      title: '쿠폰 등록',
      message:
        '2026년 12월 31일까지 인디야 전 기능을 제한 없이 사용할 수 있습니다.\n등록할까요?',
      confirmLabel: '등록하기',
    });
    if (!ok) return;
    setBusy(true);
    try {
      const result = await registerDecemberPromo(id, code);
      if (!result.ok) {
        await showAppAlert({
          title: '쿠폰 등록',
          message: decemberRegisterFailMessage(result.reason, result.message),
        });
        return;
      }
      const next = {
        ...readLocalTrialState(id),
        decPromoRegisteredAtMs: result.registeredAtMs,
        decPromoEndDayId: result.endDayId,
      };
      writeLocalTrialState(id, next);
      setState(next);
      trackCouponRegistered({ kind: 'december_promo' });
      const refreshed = await refreshTrialState(id);
      if (refreshed?.decPromoEndDayId) {
        setState(refreshed);
      }
    } catch {
      await showAppAlert({
        title: '쿠폰 등록',
        message:
          '처리하지 못했습니다. 네트워크를 확인한 뒤 다시 시도해 주세요.',
      });
    } finally {
      setBusy(false);
    }
  }, [busy, couponInput, id]);

  const handleRegister = useCallback(async () => {
    if (busy || !id) return;
    setBusy(true);
    try {
      const policy = await fetchQuotaPolicy();
      const endLabel = formatDayIdMonthDay(
        couponActiveEndDayId(kstDayIdFromMs(policy.serverNowMs || Date.now())),
      );
      const ok = await showAppConfirm({
        title: '사용권 등록',
        message: `등록하면 오늘부터 ${endLabel}까지 7일 동안(오늘 포함) 맞춤법·표기 통일 검수를 횟수 제한 없이 쓸 수 있습니다.\n등록하면 되돌릴 수 없습니다. 등록하시겠어요?`,
        confirmLabel: '등록하기',
      });
      if (!ok) return;
      const result = await registerFeedbackUsage(id);
      if (!result.ok) {
        await showAppAlert({
          title: '안내',
          message: registerFailMessage(result.reason, result.message),
        });
        return;
      }
      const next = {
        ...readLocalTrialState(id),
        codeCouponRegisteredAtMs: result.registeredAtMs,
        codeCouponEndDayId: result.endDayId,
      };
      writeLocalTrialState(id, next);
      setState(next);
      const refreshed = await refreshTrialState(id);
      setState(refreshed);
      await showAppAlert({
        title: '안내',
        message: `사용권이 등록되었습니다. ${formatDayIdMonthDay(result.endDayId || refreshed.codeCouponEndDayId)}까지 맞춤법·표기 통일 검수를 횟수 제한 없이 쓸 수 있습니다.`,
      });
    } catch {
      await showAppAlert({
        title: '안내',
        message:
          '처리하지 못했습니다. 네트워크를 확인한 뒤 다시 시도해 주세요.',
      });
    } finally {
      setBusy(false);
    }
  }, [busy, id]);

  if (!id) return null;

  return (
    <section
      className="mypage__card trial-coupon"
      aria-labelledby="mypage-trial-coupon-title"
    >
      <div className="mypage__card-head">
        <h2 id="mypage-trial-coupon-title" className="mypage__card-title">
          쿠폰 등록
        </h2>
      </div>
      {december.status ? (
        <p className="trial-coupon__status">{december.status}</p>
      ) : null}
      {december.reregisterNotice ? (
        <p className="trial-coupon__status">{december.reregisterNotice}</p>
      ) : null}
      <form
        className="trial-coupon__redeem"
        onSubmit={(event) => {
          event.preventDefault();
          void handleRegisterDecember();
        }}
      >
        <label className="sr-only" htmlFor="mypage-coupon-code">
          쿠폰 코드
        </label>
        <input
          id="mypage-coupon-code"
          className="trial-coupon__input"
          type="text"
          value={couponInput}
          onChange={(event) => setCouponInput(event.target.value)}
          placeholder="코드를 입력하세요"
          autoComplete="off"
          spellCheck={false}
          disabled={busy}
        />
        <button
          type="submit"
          className="trial-coupon__btn"
          disabled={busy}
        >
          등록하기
        </button>
      </form>
      <p className="trial-coupon__tip">
        <span className="trial-coupon__tip-label">TIP</span>
        {JANUARY_EXTRA_COUPON_TIP}
      </p>
      {usage.canRegister ? (
        <div className="trial-coupon__row">
          <p className="trial-coupon__status">{usage.status}</p>
          <button
            type="button"
            className="trial-coupon__btn"
            disabled={busy}
            onClick={() => void handleRegister()}
          >
            등록하기
          </button>
        </div>
      ) : null}
      {card.freePassLine ? (
        <p className="trial-coupon__free-pass">{card.freePassLine}</p>
      ) : null}
      {card.items.map((item) => (
        <div
          key={item.id}
          className={`trial-coupon__row trial-coupon__row--${item.phase}`}
        >
          <p className="trial-coupon__status">{item.status}</p>
          {item.phase === 'unclaimed' ? (
            <button
              type="button"
              className="trial-coupon__btn"
              disabled={busy || !item.canActivate}
              onClick={() => void handleActivate(item.id)}
            >
              실행하기
            </button>
          ) : null}
        </div>
      ))}
    </section>
  );
}
