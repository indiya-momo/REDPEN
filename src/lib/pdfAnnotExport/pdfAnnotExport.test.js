import { describe, expect, it } from 'vitest';
import { PDFDocument, PDFName, PDFArray, PDFHexString } from 'pdf-lib';
import {
  charOffsetsInItem,
  fallbackCharEm,
  proofMarkGeometry,
  quadPointsAcrobatOrder,
  segmentForItemSpan,
  segmentsForTextRange,
  placeLabelRect,
} from './annotGeometry.js';
import {
  classifyAnnotStyle,
  isEditorReviewFinding,
  isSpacingOnlyChange,
  spacingEditOps,
} from './annotClassify.js';
import { collectAnnotFindings } from './collectAnnotFindings.js';
import {
  PdfAnnotExportError,
  pdfTextString,
  writeAnnotatedPdf,
} from './writeAnnotatedPdf.js';
import {
  buildIndesignReplacePdfFilename,
  buildProofreadPdfFilename,
} from './exportProofreadPdf.js';
import {
  applyUnifyGroupAnnotPolicy,
  formatIndesignReplaceNotice,
  planIndesignReplaceExport,
  prepareIndesignReplaceFindings,
  resolveOverlappingFindings,
  selectManualAnnotFindings,
} from './indesignReplaceFindings.js';
import { buildProofreadExportConfirmMessage } from '../betaDailyQuota.js';

/** 10pt 가로 글자, 한글은 1em 폭 */
const item = (str, x, y, size = 10) => ({
  str,
  transform: [size, 0, 0, size, x, y],
  width: Array.from(str).reduce((s, c) => s + fallbackCharEm(c), 0) * size,
});

describe('annotClassify', () => {
  it('띄어쓰기만 다른지', () => {
    expect(isSpacingOnlyChange('할때', '할 때')).toBe(true);
    expect(isSpacingOnlyChange('마음 속', '마음속')).toBe(true);
    expect(isSpacingOnlyChange('손\n끝', '손끝')).toBe(true);
    expect(isSpacingOnlyChange('나레이션', '내레이션')).toBe(false);
    expect(isSpacingOnlyChange('할때', '')).toBe(false);
    expect(isSpacingOnlyChange('할 때', '할  때')).toBe(false);
  });

  it('띄움·붙임 위치', () => {
    expect(spacingEditOps('할때', '할 때')).toEqual([{ type: 'insert', before: 0, after: 1 }]);
    expect(spacingEditOps('마음 속', '마음속')).toEqual([{ type: 'join', before: 1, after: 3 }]);
    expect(spacingEditOps('긴 긴 밤', '긴긴밤')).toEqual([
      { type: 'join', before: 0, after: 2 },
      { type: 'join', before: 2, after: 4 },
    ]);
    expect(spacingEditOps('교정표시', '교정 표시')).toEqual([{ type: 'insert', before: 1, after: 2 }]);
  });

  it('편집자 검토 항목', () => {
    expect(isEditorReviewFinding({ category: 'caution' }, { matchedText: '데요', suggestedText: '데요' })).toBe(true);
    expect(isEditorReviewFinding({ category: 'spelling' }, { matchedText: '할때', suggestedText: '할 때' })).toBe(false);
    expect(isEditorReviewFinding({ category: 'spelling' }, { matchedText: '바래', suggestedText: '' })).toBe(true);
    expect(isEditorReviewFinding({ category: 'spelling' }, { matchedText: '바래', suggestedText: '바라/바래' })).toBe(true);
    expect(isEditorReviewFinding({ category: 'spelling' }, { matchedText: '같은', suggestedText: '같은' })).toBe(true);
    expect(
      isEditorReviewFinding(
        { category: 'manual' },
        { matchedText: '머지않', suggestedText: '머지않' },
      ),
    ).toBe(false);
  });

  it('주석 모양 분류', () => {
    const g = { category: 'spelling' };
    expect(classifyAnnotStyle({ source: 'spelling', group: g, inst: { matchedText: '할때', suggestedText: '할 때' }, found: '할때', replacement: '할 때' })).toBe('spacing-mark');
    expect(classifyAnnotStyle({ source: 'spelling', group: g, inst: { matchedText: '빼곡이', suggestedText: '빼곡히' }, found: '빼곡이', replacement: '빼곡히' })).toBe('strike');
    expect(classifyAnnotStyle({ source: 'unify', group: {}, inst: {}, found: '교정 표시', replacement: '교정표시' })).toBe('spacing-mark');
    expect(classifyAnnotStyle({ source: 'unify', group: {}, inst: {}, found: '갯수', replacement: '개수' })).toBe('unify-box');
    expect(classifyAnnotStyle({ source: 'spelling', group: { category: 'caution' }, inst: { matchedText: '데요', suggestedText: '데요' }, found: '데요', replacement: '데요' })).toBe('review');
    expect(
      classifyAnnotStyle({
        source: 'spelling',
        group: { category: 'manual' },
        inst: { matchedText: '머지않', suggestedText: '머지않' },
        found: '머지않',
        replacement: '머지않',
      }),
    ).toBe('strike');
  });
});

describe('annotGeometry', () => {
  it('글자 폭 비율을 item.width에 맞춘다', () => {
    const off = charOffsetsInItem('가 a', 20, 10, fallbackCharEm);
    expect(off).toHaveLength(4);
    expect(off[3]).toBeCloseTo(20, 6);
    // 한글(1) : 공백(0.25) : a(0.52)
    expect(off[1] / off[3]).toBeCloseTo(1 / 1.77, 4);
  });

  it('가로 글자 사각형과 QuadPoints 순서(위-왼, 위-오, 아래-왼, 아래-오)', () => {
    const seg = segmentForItemSpan(item('할때면', 100, 500), 0, 2, fallbackCharEm);
    expect(seg.ll[0]).toBeCloseTo(100);
    expect(seg.lr[0]).toBeCloseTo(120);
    expect(seg.ll[1]).toBeCloseTo(500 - 1.4);
    expect(seg.ul[1]).toBeCloseTo(500 + 9.1);
    expect(quadPointsAcrobatOrder([seg])).toEqual([100, 509.1, 120, 509.1, 100, 498.6, 120, 498.6]);
  });

  it('90° 돌아간 글자는 텍스트 방향(u)을 따라간다', () => {
    const rotated = { str: '가나', transform: [0, 10, -10, 0, 300, 100], width: 20 };
    const seg = segmentForItemSpan(rotated, 1, 2, fallbackCharEm);
    // 진행 방향 +y, 높이 방향 −x
    expect(seg.ll[1]).toBeCloseTo(110);
    expect(seg.lr[1]).toBeCloseTo(120);
    expect(seg.ul[0]).toBeLessThan(seg.ll[0]);
  });

  it('줄이 나뉜 범위는 사각형 2개', () => {
    const page = {
      items: [item('그는 가녀린 손', 50, 700), item('끝에 고개를', 50, 680)],
      itemRefs: [
        { start: 0, end: 8, itemIndex: 0 },
        { start: 9, end: 15, itemIndex: 1 },
      ],
    };
    const segs = segmentsForTextRange(page, 7, 10, fallbackCharEm);
    expect(segs).toHaveLength(2);
    expect(segs[0].ll[1]).toBeGreaterThan(segs[1].ll[1]);
  });

  it('띄움표 꼭짓점은 두 글자 사이, 붙임표는 위 호 하나', () => {
    const A = segmentForItemSpan(item('할때', 100, 500), 0, 1, fallbackCharEm);
    const B = segmentForItemSpan(item('할때', 100, 500), 1, 2, fallbackCharEm);
    const ins = proofMarkGeometry('insert', A, B);
    expect(ins.sameLine).toBe(true);
    expect(ins.strokes).toHaveLength(1);
    expect(ins.strokes[0][1][0]).toBeCloseTo(110, 1);
    const join = proofMarkGeometry('join', A, B);
    expect(join.strokes).toHaveLength(1);
    expect((join.path.match(/ c S/g) ?? []).length).toBe(1);
    const minY = Math.min(...join.strokes[0].map((p) => p[1]));
    expect(minY).toBeGreaterThanOrEqual(A.ul[1] - 0.01);
  });

  it('라벨이 겹치면 위로 민다', () => {
    const seg = segmentForItemSpan(item('가나다', 100, 500), 0, 3, fallbackCharEm);
    const placed = [];
    const r1 = placeLabelRect(seg, 20, 7, 'left', placed);
    const r2 = placeLabelRect(seg, 20, 7, 'left', placed);
    expect(r2[1]).toBeGreaterThanOrEqual(r1[3]);
  });
});

describe('pdf 문자열·파일 쓰기', () => {
  it('한글 /T·/Contents는 UTF-16BE BOM', () => {
    const s = pdfTextString('인디야').toString();
    expect(s.startsWith('<FEFF')).toBe(true);
    expect(PDFHexString.of(s.slice(1, -1)).decodeText()).toBe('인디야');
  });

  it('하루 다운로드 확인 문구 — 횟수 없이 형식만', () => {
    const msg = buildProofreadExportConfirmMessage(
      Date.parse('2026-06-15T03:00:00.000Z'),
    );
    expect(msg.startsWith('[검수 결과 다운로드]')).toBe(true);
    expect(msg).not.toContain('회 가능합니다');
    expect(msg).toContain('어떤 형식으로 다운로드할까요?');
    expect(msg).not.toContain('준비중');
  });

  it('파일 이름', () => {
    expect(buildProofreadPdfFilename('원고 3교.pdf')).toBe('원고 3교_교정본.pdf');
    expect(buildIndesignReplacePdfFilename('원고 3교.pdf')).toBe('원고 3교_인디자인용.pdf');
  });

  async function samplePdf() {
    const doc = await PDFDocument.create();
    const page = doc.addPage([400, 600]);
    // 기존 주석 1개
    const old = doc.context.register(doc.context.obj({ Type: 'Annot', Subtype: 'Text', Rect: [10, 10, 30, 30], Contents: pdfTextString('기존') }));
    page.node.addAnnot(old);
    return doc.save();
  }

  const pageTexts = [{
    pageNum: 1,
    text: '방문할때면 마음 속',
    items: [item('방문할때면 마음 속', 50, 500)],
    itemRefs: [{ start: 0, end: 10, itemIndex: 0 }],
  }];

  it('기존 주석을 두고 교정 기호(Ink)를 덧붙인다', async () => {
    const findings = collectAnnotFindings({
      spellingEntries: [{
        source: 'spelling',
        group: {
          category: 'spelling',
          label: '할때 → 할 때',
          instances: [
            { pageNum: 1, index: 2, matchedText: '할때', suggestedText: '할 때', itemIndexes: [0] },
            { pageNum: 1, index: 6, matchedText: '마음 속', suggestedText: '마음속', itemIndexes: [0] },
          ],
        },
      }],
      pageTexts,
    });
    expect(findings.map((f) => f.style)).toEqual(['spacing-mark', 'spacing-mark']);
    expect(findings[0].subject).toBe('① 맞춤법 규칙');
    const { bytes, counts } = await writeAnnotatedPdf({
      pdfBytes: await samplePdf(),
      findings,
      pageTexts,
      charEm: fallbackCharEm,
    });
    expect(counts['spacing-mark']).toBe(2);
    const out = await PDFDocument.load(bytes);
    const annots = out.getPages()[0].node.lookup(PDFName.of('Annots'), PDFArray);
    expect(annots.size()).toBe(3);
    const ink = out.context.lookup(annots.get(1));
    expect(ink.get(PDFName.of('Subtype')).toString()).toBe('/Ink');
    expect(ink.lookup(PDFName.of('T')).decodeText()).toBe('인디야');
    expect(ink.lookup(PDFName.of('Contents')).decodeText()).toContain('할때 → 할 때');
    expect(ink.get(PDFName.of('AP'))).toBeTruthy();
  });

  it('쪽 넘김 이음은 쪽마다 조각 구간을 잡는다', () => {
    const pages = [
      {
        pageNum: 1,
        text: '그래서 내자\n',
        items: [item('그래서 내자', 50, 500)],
        itemRefs: [{ start: 0, end: 6, itemIndex: 0 }],
      },
      {
        pageNum: 2,
        text: '리는 것이\n',
        items: [item('리는 것이', 50, 500)],
        itemRefs: [{ start: 0, end: 5, itemIndex: 0 }],
      },
    ];
    const pairId = 'pbj:1:2:4:0';
    const findings = collectAnnotFindings({
      spellingEntries: [{
        source: 'spelling',
        group: {
          category: 'spelling',
          label: '내자리는 → 내 자리는',
          instances: [
            {
              pageNum: 1,
              index: 4,
              matchedText: '내자리는',
              suggestedText: '내 자리는',
              highlightText: '내자',
              highlightIndex: 4,
              pageBoundaryJoin: { pairId, role: 'head' },
            },
            {
              pageNum: 2,
              index: 0,
              matchedText: '내자리는',
              suggestedText: '내 자리는',
              highlightText: '리는',
              highlightIndex: 0,
              pageBoundaryJoin: { pairId, role: 'tail' },
            },
          ],
        },
      }],
      pageTexts: pages,
    });
    expect(findings).toHaveLength(2);
    expect(findings[0]).toMatchObject({
      pageNum: 1,
      found: '내자',
      replacement: '내 자리는',
      start: 4,
      end: 6,
    });
    expect(findings[1]).toMatchObject({
      pageNum: 2,
      found: '리는',
      replacement: '',
      deleteOnly: true,
      start: 0,
      end: 2,
    });
  });

  it('숨긴 항목은 빠진다', () => {
    const group = { category: 'spelling', instances: [{ pageNum: 1, index: 2, matchedText: '할때', suggestedText: '할 때', itemIndexes: [0] }] };
    const findings = collectAnnotFindings({
      spellingEntries: [{ source: 'spelling', group }],
      pageTexts,
      isInstanceVisible: () => false,
    });
    expect(findings).toHaveLength(0);
  });

  it('표기통일 기준 검수(본+보)도 교정본에 넣는다', () => {
    const findings = collectAnnotFindings({
      consistencyEntries: [{
        source: 'consistency',
        group: {
          patternKind: 'auxiliary-verb',
          bonBojoItemId: 'verb-malda',
          auxNonAeoSpace: true,
          label: '말다',
          instances: [
            {
              pageNum: 1,
              index: 2,
              matchedText: '할때',
              suggestedText: '할 때',
              itemIndexes: [0],
            },
          ],
        },
      }],
      pageTexts,
    });
    expect(findings).toHaveLength(1);
    expect(findings[0].style).toBe('spacing-mark');
    expect(findings[0].subject).toBe('④ 본용언·보조용언');
    expect(findings[0].contents).toContain('④ 본용언·보조용언');
  });

  it('주석 제한 PDF는 풀지 않고 멈춘다', async () => {
    await expect(writeAnnotatedPdf({
      pdfBytes: await samplePdf(),
      findings: [],
      pageTexts,
      charEm: fallbackCharEm,
      pdfjsPermissions: [4, 16],
    })).rejects.toBeInstanceOf(PdfAnnotExportError);
  });
});

describe('indesignReplace', () => {
  const pageTexts = [{
    pageNum: 1,
    text: '방문할때면 마음 속',
    items: [item('방문할때면 마음 속', 50, 500)],
    itemRefs: [{ start: 0, end: 10, itemIndex: 0 }],
  }];

  async function samplePdf() {
    const doc = await PDFDocument.create();
    doc.addPage([400, 600]);
    return doc.save();
  }

  it('안내창은 리스트 3건 · 제외(검토) 6건이다', () => {
    const text = '뱃속으로 한번도 머지않아 윗층';
    const at = (word) => {
      const start = text.indexOf(word);
      return { pageNum: 1, start, end: start + word.length, found: word };
    };
    const pages = [
      {
        pageNum: 1,
        text,
        items: [item(text, 50, 500)],
        itemRefs: [{ start: 0, end: text.length, itemIndex: 0 }],
      },
    ];
    const manuals = [
      { ...at('뱃속'), replacement: '배 속', style: 'spacing-mark', fromManual: true },
      { ...at('한번'), replacement: '한 번', style: 'spacing-mark', fromManual: true },
      { ...at('머지않'), replacement: '머지않', style: 'strike', fromManual: true },
    ];
    const engine = {
      ...at('윗'),
      replacement: '위',
      style: 'strike',
    };
    const reviews = Array.from({ length: 6 }, (_, i) => ({
      pageNum: 1,
      start: i,
      end: i + 1,
      found: text[i],
      replacement: '',
      style: 'review',
    }));
    const raw = [...manuals, engine, ...reviews];
    const old = prepareIndesignReplaceFindings(raw, pages);
    expect(old.included).toHaveLength(4);
    expect(old.includedManual).toBe(3);
    expect(old.excluded.reviewOnly).toBe(6);

    const planned = planIndesignReplaceExport(raw, pages, []);
    expect(planned.findings).toHaveLength(3);
    expect(planned.findings.every((f) => f.fromManual)).toBe(true);
    expect(planned.notice).toContain('리스트 3건 · 제외(검토) 6건');
    expect(planned.notice).not.toContain('포함 4건');
    expect(planned.notice).not.toContain('수동 3');
  });

  it('디자인용은 수정 리스트만 고른다', () => {
    const selected = selectManualAnnotFindings([
      {
        pageNum: 1,
        start: 2,
        end: 4,
        found: '할때',
        replacement: '할 때',
        style: 'spacing-mark',
        fromManual: true,
      },
      {
        pageNum: 1,
        start: 0,
        end: 1,
        found: '방',
        replacement: '위',
        style: 'strike',
      },
      {
        pageNum: 1,
        start: 6,
        end: 10,
        found: '마음 속',
        replacement: '마음속',
        style: 'review',
      },
    ]);
    expect(selected).toHaveLength(1);
    expect(selected[0].fromManual).toBe(true);
    const { included, excluded, includedManual } =
      prepareIndesignReplaceFindings(selected, pageTexts);
    expect(included).toHaveLength(1);
    expect(includedManual).toBe(1);
    expect(excluded.reviewOnly).toBe(0);
  });

  it('같은 말 묶음은 첫 등장만 주석 메모, 나머지는 표기만', async () => {
    const text = '퇴근 시간aa퇴근 시간bb퇴근 시간';
    const pages = [
      {
        pageNum: 1,
        text,
        items: [item(text, 50, 500)],
        itemRefs: [{ start: 0, end: text.length, itemIndex: 0 }],
      },
    ];
    const starts = [];
    let from = 0;
    while (from < text.length) {
      const i = text.indexOf('퇴근 시간', from);
      if (i < 0) break;
      starts.push(i);
      from = i + 1;
    }
    expect(starts).toHaveLength(3);
    const raw = starts.map((start) => ({
      pageNum: 1,
      start,
      end: start + 5,
      found: '퇴근 시간',
      replacement: '퇴근시간',
      style: 'spacing-mark',
      fromManual: true,
    }));
    const planned = planIndesignReplaceExport(raw, pages, []);
    expect(planned.findings).toHaveLength(3);
    expect(planned.findings[0].unifyGroupMemo).toBe('표기 통일 3개');
    expect(planned.findings[0].markOnly).toBeUndefined();
    expect(planned.findings[1].markOnly).toBe(true);
    expect(planned.findings[2].markOnly).toBe(true);
    expect(planned.findings[1].unifyGroupMemo).toBeUndefined();

    const tagged = applyUnifyGroupAnnotPolicy([
      { found: '퇴근\n시간', replacement: '퇴근시간', pageNum: 1, start: 0 },
      { found: '퇴근 시간', replacement: '퇴근시간', pageNum: 1, start: 10 },
      { found: '할때', replacement: '할 때', pageNum: 1, start: 20 },
    ]);
    expect(tagged[0].unifyGroupMemo).toBe('표기 통일 2개');
    expect(tagged[1].markOnly).toBe(true);
    expect(tagged[2].unifyGroupMemo).toBe('표기 통일 1개');

    const { bytes, counts } = await writeAnnotatedPdf({
      pdfBytes: await samplePdf(),
      findings: planned.findings,
      pageTexts: pages,
      charEm: fallbackCharEm,
      mode: 'indesignReplace',
    });
    expect(counts.replace).toBe(3);
    const out = await PDFDocument.load(bytes);
    const annots = out.getPages()[0].node.lookup(PDFName.of('Annots'), PDFArray);
    expect(annots.size()).toBe(4);
    const caret = out.context.lookup(annots.get(0));
    const firstStrike = out.context.lookup(annots.get(1));
    const restStrikeA = out.context.lookup(annots.get(2));
    const restStrikeB = out.context.lookup(annots.get(3));
    expect(caret.get(PDFName.of('Subtype')).toString()).toBe('/Caret');
    expect(caret.get(PDFName.of('IT')).toString()).toBe('/Replace');
    expect(caret.lookup(PDFName.of('Contents')).decodeText()).toBe('퇴근시간');
    expect(firstStrike.get(PDFName.of('Subtype')).toString()).toBe('/StrikeOut');
    expect(firstStrike.lookup(PDFName.of('Contents')).decodeText()).toBe(
      '표기 통일 3개',
    );
    expect(restStrikeA.get(PDFName.of('Subtype')).toString()).toBe('/StrikeOut');
    expect(restStrikeA.get(PDFName.of('IT'))).toBeUndefined();
    expect(restStrikeA.lookup(PDFName.of('Contents')).decodeText()).toBe('');
    expect(restStrikeB.get(PDFName.of('IT'))).toBeUndefined();
    expect(restStrikeB.lookup(PDFName.of('Contents')).decodeText()).toBe('');
  });

  it('이미 같은 표기는 표기만, 바꿀 첫 등장에 메모', () => {
    const tagged = applyUnifyGroupAnnotPolicy([
      { found: '조선시대', replacement: '조선시대', pageNum: 1, start: 0 },
      { found: '조선 시대', replacement: '조선시대', pageNum: 2, start: 0 },
    ]);
    expect(tagged[0].markOnly).toBe(true);
    expect(tagged[0].unifyGroupMemo).toBeUndefined();
    expect(tagged[1].unifyGroupMemo).toBe('표기 통일 2개');
    expect(tagged[1].markOnly).toBeUndefined();
  });

  it('자체 점검·고침없음·검토만 제외', () => {
    const findings = [
      { pageNum: 1, start: 2, end: 4, found: '할때', replacement: '할 때', style: 'spacing-mark' },
      { pageNum: 1, start: 0, end: 2, found: '방문', replacement: '', style: 'strike' },
      { pageNum: 1, start: 6, end: 10, found: '마음 속', replacement: '마음 속', style: 'review' },
      { pageNum: 1, start: 2, end: 4, found: '다른', replacement: '할 때', style: 'strike' },
    ];
    const { included, excluded } = prepareIndesignReplaceFindings(findings, pageTexts);
    expect(included).toHaveLength(1);
    expect(included[0].found).toBe('할때');
    expect(excluded.noReplacement).toBe(1);
    expect(excluded.reviewOnly).toBe(1);
    expect(excluded.textMismatch).toBe(1);
  });

  it('겹침은 더 긴 구간 우선', () => {
    const { kept, dropped } = resolveOverlappingFindings([
      { pageNum: 1, start: 0, end: 2, found: 'ab', replacement: 'x' },
      { pageNum: 1, start: 0, end: 4, found: 'abcd', replacement: 'y' },
      { pageNum: 1, start: 1, end: 3, found: 'bc', replacement: 'z' },
    ]);
    expect(kept).toHaveLength(1);
    expect(kept[0].found).toBe('abcd');
    expect(dropped).toBe(2);
  });

  it('Caret+StrikeOut 쌍 · Contents=고침만', async () => {
    const findings = [{
      pageNum: 1,
      start: 2,
      end: 4,
      found: '할때',
      replacement: '할 때',
      style: 'spacing-mark',
      label: '',
      contents: '할때 → 할 때',
      subject: '맞춤법',
    }];
    const { bytes, counts } = await writeAnnotatedPdf({
      pdfBytes: await samplePdf(),
      findings,
      pageTexts,
      charEm: fallbackCharEm,
      mode: 'indesignReplace',
    });
    expect(counts.replace).toBe(1);
    const out = await PDFDocument.load(bytes);
    const annots = out.getPages()[0].node.lookup(PDFName.of('Annots'), PDFArray);
    expect(annots.size()).toBe(2);
    const caret = out.context.lookup(annots.get(0));
    const strike = out.context.lookup(annots.get(1));
    expect(caret.get(PDFName.of('Subtype')).toString()).toBe('/Caret');
    expect(caret.get(PDFName.of('IT')).toString()).toBe('/Replace');
    expect(caret.lookup(PDFName.of('Contents')).decodeText()).toBe('할 때');
    expect(caret.lookup(PDFName.of('Contents')).decodeText()).not.toContain('→');
    expect(strike.get(PDFName.of('Subtype')).toString()).toBe('/StrikeOut');
    expect(strike.get(PDFName.of('IT')).toString()).toBe('/StrikeOutTextEdit');
    expect(strike.get(PDFName.of('RT')).toString()).toBe('/Group');
    expect(strike.get(PDFName.of('IRT'))).toEqual(annots.get(0));
    expect(strike.get(PDFName.of('QuadPoints'))).toBeTruthy();
    expect(strike.lookup(PDFName.of('Contents')).decodeText()).toBe('');
  });

  it('줄바꿈 구간은 QuadPoints 복수', async () => {
    const pageTexts = [{
      pageNum: 1,
      text: '그는 가녀린 손\n끝에',
      items: [item('그는 가녀린 손', 50, 700), item('끝에', 50, 680)],
      itemRefs: [
        { start: 0, end: 8, itemIndex: 0 },
        { start: 9, end: 11, itemIndex: 1 },
      ],
    }];
    const findings = [{
      pageNum: 1,
      start: 7,
      end: 11,
      found: '손\n끝에',
      replacement: '손끝에',
      style: 'spacing-mark',
      label: '',
      contents: '',
      subject: '맞춤법',
    }];
    const { included } = prepareIndesignReplaceFindings(findings, pageTexts);
    expect(included).toHaveLength(1);
    const { bytes, counts } = await writeAnnotatedPdf({
      pdfBytes: await samplePdf(),
      findings: included,
      pageTexts,
      charEm: fallbackCharEm,
      mode: 'indesignReplace',
    });
    expect(counts.replace).toBe(1);
    const out = await PDFDocument.load(bytes);
    const annots = out.getPages()[0].node.lookup(PDFName.of('Annots'), PDFArray);
    const strike = out.context.lookup(annots.get(1));
    const qp = strike.lookup(PDFName.of('QuadPoints'), PDFArray);
    // 세그먼트 2개 × 8 숫자
    expect(qp.size()).toBe(16);
  });

  it('안내 문구는 짧게 · 실제 건수 · Accept 약속 없음', () => {
    const notice = formatIndesignReplaceNotice({
      listCount: 3,
      reviewExcluded: 6,
    });
    expect(notice).toContain('리스트 3건 · 제외(검토) 6건');
    expect(notice).toContain('가급적 주석을 수정하지 마세요');
    expect(notice).toContain('인디자인 적용 시 어긋날 수 있습니다');
    expect(notice).toContain('인디자인·원본 PDF에 따라 정확도가 달라질 수 있습니다');
    expect(notice).not.toContain('page.text');
    expect(notice).not.toContain('QuadPoints');
    expect(notice).not.toContain('Accept');
  });

  it('겹침 안내에 수동·엔진을 나눈다', () => {
    const prepared = prepareIndesignReplaceFindings(
      [
        {
          pageNum: 1,
          start: 0,
          end: 5,
          found: '방문할때면',
          replacement: '방문할 때면',
          style: 'strike',
          fromManual: true,
        },
        {
          pageNum: 1,
          start: 2,
          end: 4,
          found: '할때',
          replacement: '할 때',
          style: 'spacing-mark',
        },
      ],
      pageTexts,
    );
    expect(prepared.included).toHaveLength(1);
    expect(prepared.included[0].fromManual).toBe(true);
    expect(prepared.includedManual).toBe(1);
    expect(prepared.excluded.overlap).toBe(1);
    expect(prepared.overlapManual).toBe(0);
    expect(prepared.overlapEngine).toBe(1);
    const notice = formatIndesignReplaceNotice({
      listCount: prepared.includedManual,
      reviewExcluded: prepared.excluded.reviewOnly,
    });
    expect(notice).toContain('리스트 1건 · 제외(검토) 0건');
  });

  it('쪽 넘김 이음은 앞 교체+뒤 삭제가 둘 다 맞을 때만', () => {
    const pages = [
      {
        pageNum: 1,
        text: '그래서 내자\n',
        items: [item('그래서 내자', 50, 500)],
        itemRefs: [{ start: 0, end: 6, itemIndex: 0 }],
      },
      {
        pageNum: 2,
        text: '리는 것이\n',
        items: [item('리는 것이', 50, 500)],
        itemRefs: [{ start: 0, end: 5, itemIndex: 0 }],
      },
    ];
    const pairId = 'pbj:1:2:4:0';
    const findings = [
      {
        pageNum: 1,
        start: 4,
        end: 6,
        found: '내자',
        replacement: '내 자리는',
        style: 'strike',
        pageBoundaryJoin: { pairId, role: 'head' },
      },
      {
        pageNum: 2,
        start: 0,
        end: 2,
        found: '리는',
        replacement: '',
        style: 'strike',
        deleteOnly: true,
        pageBoundaryJoin: { pairId, role: 'tail' },
      },
    ];
    const both = prepareIndesignReplaceFindings(findings, pages);
    expect(both.included).toHaveLength(2);
    const headOnly = prepareIndesignReplaceFindings([findings[0]], pages);
    expect(headOnly.included).toHaveLength(0);
    expect(headOnly.excluded.incompleteJoin).toBe(1);
  });

  it('쪽 넘김 뒤쪽은 Replace 모드에서 Caret 없이 StrikeOut만', async () => {
    const pages = [
      {
        pageNum: 1,
        text: '그래서 내자',
        items: [item('그래서 내자', 50, 500)],
        itemRefs: [{ start: 0, end: 6, itemIndex: 0 }],
      },
      {
        pageNum: 2,
        text: '리는 것이',
        items: [item('리는 것이', 50, 500)],
        itemRefs: [{ start: 0, end: 5, itemIndex: 0 }],
      },
    ];
    const pairId = 'pbj:1:2:4:0';
    const findings = [
      {
        pageNum: 1,
        start: 4,
        end: 6,
        found: '내자',
        replacement: '내 자리는',
        style: 'strike',
        contents: '내자리는 → 내 자리는',
        subject: '맞춤법',
        pageBoundaryJoin: { pairId, role: 'head' },
      },
      {
        pageNum: 2,
        start: 0,
        end: 2,
        found: '리는',
        replacement: '',
        style: 'strike',
        contents: '',
        subject: '맞춤법',
        deleteOnly: true,
        pageBoundaryJoin: { pairId, role: 'tail' },
      },
    ];
    const doc = await PDFDocument.create();
    doc.addPage([400, 600]);
    doc.addPage([400, 600]);
    const { bytes, counts } = await writeAnnotatedPdf({
      pdfBytes: await doc.save(),
      findings,
      pageTexts: pages,
      charEm: fallbackCharEm,
      mode: 'indesignReplace',
    });
    expect(counts.replace).toBe(2);
    const out = await PDFDocument.load(bytes);
    const p1 = out.getPages()[0].node.lookup(PDFName.of('Annots'), PDFArray);
    const p2 = out.getPages()[1].node.lookup(PDFName.of('Annots'), PDFArray);
    expect(p1.size()).toBe(2);
    expect(out.context.lookup(p1.get(0)).get(PDFName.of('Subtype')).toString()).toBe(
      '/Caret',
    );
    expect(p2.size()).toBe(1);
    expect(out.context.lookup(p2.get(0)).get(PDFName.of('Subtype')).toString()).toBe(
      '/StrikeOut',
    );
    expect(out.context.lookup(p2.get(0)).get(PDFName.of('IRT'))).toBeUndefined();
  });
});

