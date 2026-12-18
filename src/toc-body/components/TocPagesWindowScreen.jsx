import { useEffect, useState } from 'react';
import {
  TOC_PAGES_MESSAGE,
  takeTocPagesPayloadFromOpener,
} from '../lib/openTocPagesWindow.js';
import './toc-pages-window.css';

/**
 * ?window=toc-pages 보조 창 — 지정한 목차 장만 본다.
 */
export default function TocPagesWindowScreen() {
  const [src, setSrc] = useState(/** @type {string | null} */ (null));

  useEffect(() => {
    document.title = '목차 페이지';
    /** @type {string[]} */
    const urls = [];
    const applyBytes = (raw) => {
      if (!raw) return;
      const bytes =
        raw instanceof Uint8Array ? raw : new Uint8Array(raw);
      const url = URL.createObjectURL(
        new Blob([bytes], { type: 'application/pdf' }),
      );
      urls.push(url);
      setSrc(url);
    };

    applyBytes(takeTocPagesPayloadFromOpener());
    const poll = window.setInterval(() => {
      const pending = takeTocPagesPayloadFromOpener();
      if (!pending) return;
      applyBytes(pending);
      window.clearInterval(poll);
    }, 50);

    const onMessage = (event) => {
      if (event.origin !== window.location.origin) return;
      if (event.data?.type !== TOC_PAGES_MESSAGE) return;
      applyBytes(event.data.bytes);
      window.clearInterval(poll);
    };
    window.addEventListener('message', onMessage);
    try {
      window.opener?.postMessage(
        { type: 'indiya-toc-pages-ready' },
        window.location.origin,
      );
    } catch {
      /* ignore */
    }
    return () => {
      window.clearInterval(poll);
      window.removeEventListener('message', onMessage);
      for (const url of urls) URL.revokeObjectURL(url);
    };
  }, []);

  return (
    <div className="toc-pages-window">
      {src ? (
        <iframe
          className="toc-pages-window__frame"
          src={src}
          title="목차 페이지"
        />
      ) : null}
    </div>
  );
}
