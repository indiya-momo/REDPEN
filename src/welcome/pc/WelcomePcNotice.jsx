/**
 * PC 대문 히어로 오른쪽 위 공지 알약.
 * Firestore에서 최신 공지를 최대 3개 읽어 모모의 방 게시판으로 보낸다.
 * 공지가 없거나 불러오지 못하면 그리지 않는다.
 */
import { useEffect, useState } from 'react';
import { fetchLatestNotices } from '../../lib/noticesCloud.js';
import { WELCOME_NOTICE_LIMIT } from '../../lib/notices.js';

/**
 * @param {{ onOpen?: () => void }} props
 */
export default function WelcomePcNotice({ onOpen }) {
  const [notices, setNotices] = useState(
    /** @type {{ id: string, title: string }[]} */ ([]),
  );

  useEffect(() => {
    let cancelled = false;
    void fetchLatestNotices(WELCOME_NOTICE_LIMIT)
      .then((list) => {
        if (!cancelled) setNotices(list);
      })
      .catch(() => {
        if (!cancelled) setNotices([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (notices.length === 0) return null;

  return (
    <div className="welcome-pc__notice">
      {notices.map((notice) => (
        <button
          key={notice.id}
          type="button"
          className="welcome-pc__notice-pill"
          onClick={() => onOpen?.()}
          aria-label={`공지. ${notice.title}. 모모의 방에서 자세히 보기`}
        >
          <span className="welcome-pc__notice-badge">공지</span>
          <span className="welcome-pc__notice-label">{notice.title}</span>
          <span className="welcome-pc__notice-more">자세히 ›</span>
        </button>
      ))}
    </div>
  );
}
