/**
 * 시트 싱크 스크립트 맨 앞에서 import 한다. main이 아니면 메시지를 내고 멈춘다.
 * ESM은 import가 먼저 실행되므로, 싱크 스크립트의 첫 import 줄에 둔다.
 */
import { execFileSync } from 'node:child_process';

export const SYNC_BRANCH_MESSAGE = '시트 싱크는 main에서만 돌립니다.';

function currentBranch() {
  try {
    return execFileSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return '';
  }
}

export function assertMainBranch(scriptName) {
  const branch = currentBranch();
  if (branch === 'main') return;
  console.error(
    `[${scriptName}] ${SYNC_BRANCH_MESSAGE} 현재 브랜치: ${branch || '(확인 불가)'}.\n` +
      '다른 브랜치는 main을 받아(merge/rebase) 데이터를 맞추십시오.',
  );
  process.exit(1);
}

assertMainBranch(process.argv[1]?.split(/[\\/]/).pop() ?? 'sync');
