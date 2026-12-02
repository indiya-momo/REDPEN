import PdfViewer from './PdfViewer.jsx';

/**
 * 한 쪽씩 온 원고 — 왼쪽·오른쪽 파일 장을 나란히 그린다.
 * 하이라이트는 각 장 좌표 그대로 (그릴 때만 칸이 갈라짐).
 */
export default function PdfSpreadPair({
  shared,
  leftPage,
  rightPage,
  leftData,
  rightData,
  leftHighlights,
  rightHighlights,
}) {
  return (
    <div className="pdf-spread-pair">
      {leftPage != null ? (
        <PdfViewer
          key={`pdf-left-${leftPage}`}
          pageNum={leftPage}
          pageData={leftData}
          highlights={leftHighlights}
          className="pdf-viewer--spread-pane"
          {...shared}
        />
      ) : (
        <div className="pdf-spread-pair__blank" aria-hidden="true" />
      )}
      {rightPage != null ? (
        <PdfViewer
          key={`pdf-right-${rightPage}`}
          pageNum={rightPage}
          pageData={rightData}
          highlights={rightHighlights}
          className="pdf-viewer--spread-pane"
          {...shared}
        />
      ) : (
        <div className="pdf-spread-pair__blank" aria-hidden="true" />
      )}
    </div>
  );
}
