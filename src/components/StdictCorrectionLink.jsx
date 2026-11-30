import { stdictLinkFor, stdictSearchUrl, stdictViewUrl } from '../lib/stdictLinks.js';
import { getStdictSearchWords } from '../lib/stdictLinkIndex.js';
import { stdictNumberedLinksFor, stdictNumberLabel } from '../lib/stdictNumberedLinks.js';
import { STANDARD_KOREAN_DICT_TIP } from '../lib/koreanNormsLinks.js';

/**
 * 카드(role=button)·상자 안에서 <a> 기본 이동이 삼켜지지 않게 직접 연다.
 * @param {MouseEvent | KeyboardEvent} event
 * @param {string} url
 */
function openDict(event, url) {
  event.preventDefault();
  event.stopPropagation();
  if (!url) return;
  window.open(url, '_blank', 'noopener,noreferrer');
}

function onDictKey(event, url) {
  event.stopPropagation();
  if (event.key === 'Enter' || event.key === ' ') {
    openDict(event, url);
  }
}

/** 번호별 직결: 말을 번호마다 한 번씩 쓰고 어깨번호를 붙인다(§12-10-1, §14-2). */
function NumberedLinks({ word, list, stop }) {
  return (
    <span className="spelling-dict-numbered">
      {list.map((e) => {
        const label = stdictNumberLabel(e.no);
        const href = stdictViewUrl(e.wordNo);
        return (
          <a
            key={e.wordNo}
            className="spelling-dict-link spelling-dict-numbered__item"
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            title={e.gloss}
            aria-label={`${word}${label}: ${e.gloss}`}
            onClick={(event) => openDict(event, href)}
            onDoubleClick={stop}
            onKeyDown={(event) => onDictKey(event, href)}
          >
            {`「${word}`}
            <sup className="spelling-dict-no-group">{label}</sup>
            {'」'}
          </a>
        );
      })}
    </span>
  );
}

/**
 * 결과 카드의 말 한 칸.
 * 색인에 있으면 직결·검색, fallback="search"이면 색인에 없어도 검색 화면.
 * 동음이의를 번호별로 직결하는 말(§12-10-1)은 글자에 링크하지 않고 뒤에 어깨번호를 붙인다.
 * 링크 클릭·Enter가 카드 선택·상자 고치기로 번지지 않도록 막습니다.
 * children이 있으면 「」 대신 그 내용을 보여 줍니다(원고 위 상자).
 */
export default function StdictCorrectionLink({
  word,
  index,
  fallback,
  wordNo,
  search,
  numbered: numberedProp,
  children,
}) {
  const stop = (e) => e.stopPropagation();
  const label = children ?? `「${word}」`;

  if (numberedProp) {
    return <NumberedLinks word={word} list={numberedProp} stop={stop} />;
  }

  if (search) {
    const href = stdictSearchUrl(word);
    return (
      <a
        className="spelling-dict-link"
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        title={STANDARD_KOREAN_DICT_TIP}
        onClick={(event) => openDict(event, href)}
        onDoubleClick={stop}
        onKeyDown={(event) => onDictKey(event, href)}
      >
        {label}
      </a>
    );
  }

  const hasWordNo = wordNo != null && wordNo !== '';
  const numbered =
    hasWordNo || children != null ? null : stdictNumberedLinksFor(word, index);
  if (numbered) {
    return <NumberedLinks word={word} list={numbered} stop={stop} />;
  }

  const searchWord = getStdictSearchWords()[String(word ?? '').trim()];
  const link = stdictLinkFor(word, index ?? null, {
    ...(fallback === 'search' ? { fallback: 'search' } : {}),
    ...(hasWordNo ? { wordNo } : {}),
    ...(searchWord ? { searchWord } : {}),
  });
  if (link.kind === 'none') {
    return children != null ? children : <span>{word}</span>;
  }
  return (
    <a
      className="spelling-dict-link"
      href={link.url}
      target="_blank"
      rel="noopener noreferrer"
      title={STANDARD_KOREAN_DICT_TIP}
      onClick={(event) => openDict(event, link.url)}
      onDoubleClick={stop}
      onKeyDown={(event) => onDictKey(event, link.url)}
    >
      {label}
    </a>
  );
}
