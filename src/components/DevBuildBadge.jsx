/* global __INDIYA_GIT_BRANCH__, __INDIYA_GIT_COMMIT__ */

const STYLE = {
  position: 'fixed',
  left: 6,
  bottom: 4,
  zIndex: 2147483000,
  padding: '1px 6px',
  font: '10px/1.4 ui-monospace, Consolas, monospace',
  color: '#fff',
  background: 'rgba(30, 30, 30, 0.55)',
  borderRadius: 3,
  pointerEvents: 'none',
  userSelect: 'none',
};

export default function DevBuildBadge() {
  const branch = __INDIYA_GIT_BRANCH__;
  const commit = __INDIYA_GIT_COMMIT__;
  if (!branch && !commit) return null;
  return (
    <div style={STYLE} data-dev-build-badge>
      {branch} @ {commit}
    </div>
  );
}
