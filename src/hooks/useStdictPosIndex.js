import { useEffect, useState } from 'react';
import {
  ensureStdictPosIndexLoaded,
  stdictPosIndexBareKeyCount,
} from '../lib/stdictPosIndex.js';

/**
 * 표준국어대사전 품사 색인이 준비됐는지.
 * 목록이 생긴 뒤에만 읽고, 찾기 1차에는 붙이지 않는다.
 * @returns {boolean}
 */
export function useStdictPosIndexReady() {
  const [ready, setReady] = useState(() => stdictPosIndexBareKeyCount() > 0);

  useEffect(() => {
    if (ready) return undefined;
    let alive = true;
    ensureStdictPosIndexLoaded().then(() => {
      if (alive) setReady(stdictPosIndexBareKeyCount() > 0);
    });
    return () => {
      alive = false;
    };
  }, [ready]);

  return ready;
}
