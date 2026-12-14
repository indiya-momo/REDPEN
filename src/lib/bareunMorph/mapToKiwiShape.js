import { normalizeBareunTag } from './tags.js';

/**
 * @param {unknown} morph
 * @returns {{ str: string, tag: string, position: number, length: number } | null}
 */
function morphToToken(morph) {
  if (!morph || typeof morph !== 'object') return null;
  const m = /** @type {Record<string, unknown>} */ (morph);
  const text = m.text;
  let str = '';
  let position = 0;
  let length = 0;
  if (text && typeof text === 'object') {
    const span = /** @type {Record<string, unknown>} */ (text);
    str = String(span.content ?? span.text ?? '');
    position = Number(span.begin_offset ?? span.beginOffset ?? 0) || 0;
    length =
      Number(span.length ?? 0) ||
      (str ? [...str].length : 0);
  } else if (typeof m.form === 'string') {
    str = m.form;
    length = [...str].length;
  }
  if (!str) return null;
  return {
    str,
    tag: normalizeBareunTag(m.tag),
    position,
    length,
  };
}

/**
 * @param {unknown} sentence
 * @returns {string}
 */
export function bareunSentenceContent(sentence) {
  if (!sentence || typeof sentence !== 'object') return '';
  const s = /** @type {Record<string, unknown>} */ (sentence);
  const text = s.text;
  if (text && typeof text === 'object') {
    const span = /** @type {Record<string, unknown>} */ (text);
    return String(span.content ?? span.text ?? '');
  }
  if (typeof s.refined === 'string') return s.refined;
  return '';
}

/**
 * 문장 span의 begin_offset. 토큰 오프셋과 같은 기준(원문 또는 문장).
 * @param {unknown} sentence
 */
function sentenceBeginOffset(sentence) {
  if (!sentence || typeof sentence !== 'object') return 0;
  const text = /** @type {Record<string, unknown>} */ (sentence).text;
  if (!text || typeof text !== 'object') return 0;
  const span = /** @type {Record<string, unknown>} */ (text);
  return Number(span.begin_offset ?? span.beginOffset ?? 0) || 0;
}

/** @param {string} s */
function compactSurface(s) {
  return String(s ?? '').replace(/\s+/g, '');
}

/**
 * 바른 문장 응답 → Kiwi analyzeLine과 같은 형태.
 * @param {string} inputText
 * @param {unknown} sentence
 * @param {number} [positionOffset]
 * @returns {{ tokens: { str: string, tag: string, position: number, length: number }[], surface1to1: boolean }}
 */
export function bareunSentenceToKiwiShape(
  inputText,
  sentence,
  positionOffset = 0,
) {
  /** @type {{ str: string, tag: string, position: number, length: number }[]} */
  const tokens = [];
  const base = sentenceBeginOffset(sentence);
  if (sentence && typeof sentence === 'object') {
    const s = /** @type {Record<string, unknown>} */ (sentence);
    const wordTokens = Array.isArray(s.tokens) ? s.tokens : [];
    for (const wt of wordTokens) {
      if (!wt || typeof wt !== 'object') continue;
      const morphemes = /** @type {Record<string, unknown>} */ (wt).morphemes;
      if (!Array.isArray(morphemes)) continue;
      for (const morph of morphemes) {
        const tok = morphToToken(morph);
        if (tok) {
          tokens.push({
            ...tok,
            position: positionOffset + (tok.position - base),
          });
        }
      }
    }
  }
  const joined = tokens.map((t) => t.str).join('');
  const surface = compactSurface(inputText);
  const surface1to1 = Boolean(surface) && joined.replace(/\s+/g, '') === surface;
  return { tokens, surface1to1 };
}

/**
 * @param {string} inputText
 * @param {unknown[]} parts
 */
function bareunSentencesToKiwiShape(inputText, parts) {
  /** @type {{ str: string, tag: string, position: number, length: number }[]} */
  const tokens = [];
  let from = 0;
  for (const part of parts) {
    const piece = bareunSentenceContent(part);
    const at = piece ? inputText.indexOf(piece, from) : -1;
    if (at < 0) {
      return { tokens: [], surface1to1: false };
    }
    const shape = bareunSentenceToKiwiShape(piece || inputText, part, at);
    tokens.push(...shape.tokens);
    from = at + piece.length;
  }
  const joined = tokens.map((t) => t.str).join('');
  const surface = compactSurface(inputText);
  const surface1to1 = Boolean(surface) && joined.replace(/\s+/g, '') === surface;
  return { tokens, surface1to1 };
}

/**
 * AnalyzeSyntaxList 응답 + 입력 문장 배열 → Kiwi 배치 아이템.
 * 응답 문장 수가 입력보다 많으면(한 입력이 쪼개짐) 원문 내용으로 맞춰 붙인다.
 * @param {string[]} inputs
 * @param {unknown} body
 * @returns {{ text: string, tokens: { str: string, tag: string, position: number, length: number }[], surface1to1: boolean }[]}
 */
export function bareunListResponseToKiwiItems(inputs, body) {
  const sentences =
    body && typeof body === 'object' && Array.isArray(
      /** @type {Record<string, unknown>} */ (body).sentences,
    )
      ? /** @type {unknown[]} */ (
          /** @type {Record<string, unknown>} */ (body).sentences
        )
      : [];
  /** @type {{ text: string, tokens: { str: string, tag: string, position: number, length: number }[], surface1to1: boolean }[]} */
  const out = [];
  const nonempty = (inputs ?? [])
    .map((t) => String(t ?? ''))
    .filter((t) => t);
  let cursor = 0;
  for (const text of nonempty) {
    if (cursor >= sentences.length) {
      out.push({ text, tokens: [], surface1to1: false });
      continue;
    }

    const head = bareunSentenceContent(sentences[cursor]);
    if (head === text || compactSurface(head) === compactSurface(text)) {
      const shape = bareunSentenceToKiwiShape(text, sentences[cursor]);
      out.push({ text, ...shape });
      cursor += 1;
      continue;
    }

    const parts = [];
    let acc = '';
    let j = cursor;
    let matched = false;
    while (j < sentences.length) {
      const piece = bareunSentenceContent(sentences[j]);
      parts.push(sentences[j]);
      acc += piece;
      j += 1;
      const accN = compactSurface(acc);
      const textN = compactSurface(text);
      if (accN === textN) {
        matched = true;
        break;
      }
      if (!textN.startsWith(accN)) {
        break;
      }
    }

    if (matched) {
      out.push({ text, ...bareunSentencesToKiwiShape(text, parts) });
      cursor = j;
      continue;
    }

    let found = -1;
    for (let i = cursor; i < sentences.length; i += 1) {
      const content = bareunSentenceContent(sentences[i]);
      if (content === text || compactSurface(content) === compactSurface(text)) {
        found = i;
        break;
      }
    }
    if (found >= 0) {
      const shape = bareunSentenceToKiwiShape(text, sentences[found]);
      out.push({ text, ...shape });
      cursor = found + 1;
      continue;
    }

    out.push({ text, tokens: [], surface1to1: false });
  }
  return out;
}
