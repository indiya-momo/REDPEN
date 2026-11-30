/**
 * 마이페이지 「회원 정보」 — 7일 무제한 사용권(쿠폰) 카드.
 * 날짜·문구 계산은 trialCoupon.js, 저장은 trialCouponStore.js.
 */
import { useCallback, useEffect, useState } from 'react';
import { showAppAlert, showAppConfirm } from '../lib/appDialog.js';
import {
  TRIAL_POLICY,
  couponActiveEndDayId,
  describeTrialCoupon,
  formatDayIdMonthDay,
  kstDayIdFromMs,
} from '../lib/trialCoupon.js';
import {
  readLocalTrialState,
  subscribeTrialStateChange,
} from '../lib/trialCouponLocal.js';
import {
  activateTrialCoupon,
  refreshTrialState,
} from '../lib/trialCouponStore.js';
import './trial-coupon-card.css';

/** @param {{ uid: string }} props */
export default function TrialCouponCard({ uid }) {
  const id = String(uid ?? '').trim();
  const [state, setState] = useState(() => readLocalTrialState(id));
  const [busy, setBusy] = useState(false);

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

  const handleActivate = useCallback(async () => {
    if (busy || !id) return;
    const endLabel = formatDayIdMonthDay(
      couponActiveEndDayId(kstDayIdFromMs()),
    );
    const ok = await showAppConfirm({
      title: '사용권 실행',
      message: `오늘부터 ${endLabel}까지 ${TRIAL_POLICY.couponUnlimitedDays}일 동안(오늘 포함) 맞춤법·표기 통일 검수를 횟수 제한 없이 쓸 수 있습니다.\n실행하면 되돌릴 수 없습니다. 실행하시겠어요?`,
      confirmLabel: '실행하기',
    });
    if (!ok) return;
    setBusy(true);
    try {
      const result = await activateTrialCoupon(id);
      setState(result.state);
      if (!result.ok) {
        await showAppAlert({
          title: '안내',
          message:
            result.reason === 'not_claimable'
              ? '지금은 실행할 수 없는 사용권입니다. 기한이 지났거나 이미 실행되었습니다.'
              : '실행하지 못했습니다. 네트워크를 확인한 뒤 다시 시도해 주세요.',
        });
      }
    } finally {
      setBusy(false);
    }
  }, [busy, id]);

  if (card.phase === 'none' && !card.freePassLine) return null;

  return (
    <section
      className="mypage__card trial-coupon"
      aria-labelledby="mypage-trial-coupon-title"
    >
      <div className="mypage__card-head">
        <h2 id="mypage-trial-coupon-title" className="mypage__card-title">
          사용권
        </h2>
      </div>
      {card.freePassLine ? (
        <p className="trial-coupon__free-pass">{card.freePassLine}</p>
      ) : null}
      {card.phase !== 'none' ? (
        <div className={`trial-coupon__row trial-coupon__row--${card.phase}`}>
          <p className="trial-coupon__status">{card.status}</p>
          {card.canActivate ? (
            <button
              type="button"
              className="trial-coupon__btn"
              disabled={busy}
              onClick={() => void handleActivate()}
            >
              실행하기
            </button>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
