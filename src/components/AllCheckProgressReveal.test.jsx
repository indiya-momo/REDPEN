import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import AllCheckProgressReveal from './AllCheckProgressReveal.jsx';

const STEPS = [
  { id: 'spelling', number: 1, label: '맞춤법 규칙', tone: 'spelling' },
  { id: 'loanword', number: 2, label: '외래어 표기법', tone: 'loanword' },
  { id: 'caution', number: 3, label: '편집자 검토 필요', tone: 'caution' },
];

describe('AllCheckProgressReveal', () => {
  it('처음부터 모든 탭을 두고, 끝난 칸만 건수를 붙인다', () => {
    const html = renderToStaticMarkup(
      <AllCheckProgressReveal
        steps={STEPS}
        statuses={['done', 'running', 'pending']}
        counts={{ spelling: 12, loanword: 0, caution: 0 }}
      />,
    );
    expect(html).toContain('맞춤법 규칙');
    expect(html).toContain('외래어 표기법');
    expect(html).toContain('편집자 검토 필요');
    expect(html).toContain('aria-label="12건"');
    expect(html).not.toContain('aria-label="0건"');
  });

  it('아직 끝난 칸이 없어도 탭은 보인다', () => {
    const html = renderToStaticMarkup(
      <AllCheckProgressReveal
        steps={STEPS}
        statuses={['running', 'pending', 'pending']}
        counts={{}}
      />,
    );
    expect(html).toContain('맞춤법 규칙');
    expect(html).toContain('외래어 표기법');
    expect(html).toContain('편집자 검토 필요');
    expect(html).not.toContain('result-findings-count-circle');
  });
});
