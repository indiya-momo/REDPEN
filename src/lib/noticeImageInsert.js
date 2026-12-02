/**
 * 공지 본문에 그림 문법을 커서 위치에 넣는다.
 * 표시는 notices.parseNoticeBodyLinks 가 ![대체](주소) 를 그림으로 바꾼다.
 */

/**
 * @param {unknown} alt
 * @param {unknown} src
 * @returns {string}
 */
export function buildNoticeImageMarkdown(alt, src) {
  const safeAlt =
    String(alt ?? '')
      .replace(/[\[\]]/g, '')
      .trim() || '이미지';
  return `![${safeAlt}](${String(src ?? '').trim()})`;
}

/**
 * @param {unknown} body
 * @param {unknown} snippet
 * @param {number} start
 * @param {number} end
 * @param {number} maxLen
 * @returns {{ ok: true, text: string, selectionStart: number, selectionEnd: number } | { ok: false, message: string }}
 */
export function insertNoticeSnippet(body, snippet, start, end, maxLen) {
  const text = typeof body === 'string' ? body : '';
  const insertRaw = typeof snippet === 'string' ? snippet : '';
  if (!insertRaw) {
    return { ok: false, message: '넣을 내용이 없습니다.' };
  }
  const from = Math.max(0, Math.min(Number(start) || 0, text.length));
  const to = Math.max(from, Math.min(Number(end) || from, text.length));
  let insert = insertRaw;
  if (from > 0 && text[from - 1] !== '\n') insert = `\n${insert}`;
  if (to < text.length && text[to] !== '\n') insert = `${insert}\n`;
  else if (to === text.length && !insert.endsWith('\n')) insert = `${insert}\n`;
  const next = `${text.slice(0, from)}${insert}${text.slice(to)}`;
  if (next.length > maxLen) {
    return {
      ok: false,
      message: `본문은 ${maxLen}자까지 입력할 수 있어요.`,
    };
  }
  const caret = from + insert.length;
  return { ok: true, text: next, selectionStart: caret, selectionEnd: caret };
}
