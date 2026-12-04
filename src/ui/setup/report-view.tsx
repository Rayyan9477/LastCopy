import { useEffect, useRef, useState } from 'react';
import type { PointerEvent } from 'react';
import type { Region } from '../../evidence/control-lines.ts';
import type { LocalReport } from '../../evidence/report.ts';

export function ReportView({ report, page, region, selectRegion }: {
  report: LocalReport; page: number; region: Region | null; selectRegion?: (region: Region) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ x: number; y: number } | null>(null);
  const [drawing, setDrawing] = useState<Region | null>(null);
  const [failure, setFailure] = useState('');
  const [loading, setLoading] = useState(false);
  const [zoom, setZoom] = useState(100);

  useEffect(() => {
    if (report.kind !== 'pdf') return;
    let active = true;
    let cancel: (() => void) | undefined;
    setFailure('');
    setLoading(true);
    void (async () => {
      const pdfPage = await report.document.getPage(page);
      const target = canvas.current;
      if (!active || !target) return;
      const natural = pdfPage.getViewport({ scale: 1 });
      if (!Number.isFinite(natural.width) || !Number.isFinite(natural.height) || natural.width <= 0 || natural.height <= 0) {
        throw new Error('The report page has invalid dimensions.');
      }
      const viewport = pdfPage.getViewport({ scale: Math.min(1.5, 1300 / natural.width, 1700 / natural.height) });
      target.width = Math.max(1, Math.ceil(viewport.width));
      target.height = Math.max(1, Math.ceil(viewport.height));
      const task = pdfPage.render({ canvas: target, viewport, annotationMode: 0 });
      cancel = () => task.cancel();
      await task.promise;
    })().catch(() => {
      if (active) setFailure('The page could not be drawn. Check the original before confirming evidence.');
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; cancel?.(); };
  }, [report, page]);

  function point(event: PointerEvent<HTMLDivElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    const bound = (value: number) => Math.min(1, Math.max(0, value));
    return { x: bound((event.clientX - rect.left) / rect.width), y: bound((event.clientY - rect.top) / rect.height) };
  }
  function rectangle(from: { x: number; y: number }, to: { x: number; y: number }): Region {
    return { x: Math.min(from.x, to.x), y: Math.min(from.y, to.y),
      width: Math.abs(from.x - to.x), height: Math.abs(from.y - to.y) };
  }
  const marked = drawing || region;
  return <figure className="report-paper">
    {(loading || failure) && <p className={failure ? 'alert' : 'muted'}>{failure || 'Rendering page…'}</p>}
    <label className="page-zoom">Page zoom<select value={zoom} onChange={(event) => setZoom(Number(event.target.value))}>
      <option value={100}>Fit width</option><option value={150}>150%</option><option value={200}>200%</option>
    </select></label>
    <div className="paper-scroll" role="region" aria-label="Scrollable report page" tabIndex={0}><div className="paper-surface" style={{ width: `${zoom}%` }} onPointerDown={(event) => {
      if (!selectRegion || loading || failure || event.button !== 0) return;
      drag.current = point(event);
      event.currentTarget.setPointerCapture(event.pointerId);
    }} onPointerMove={(event) => {
      if (drag.current) setDrawing(rectangle(drag.current, point(event)));
    }} onPointerUp={(event) => {
      if (!drag.current) return;
      const next = rectangle(drag.current, point(event));
      drag.current = null;
      setDrawing(null);
      if (next.width >= 0.003 && next.height >= 0.003) selectRegion?.(next);
    }} onPointerCancel={() => { drag.current = null; setDrawing(null); }}>
      {report.kind === 'pdf' ? <canvas ref={canvas} aria-label={`Printed control report page ${page}`} />
        : <img src={report.imageUrl} alt="Attached scan of the control report" draggable={false} onError={() => setFailure('The scan could not be drawn. Attach a readable copy.')} />}
      {marked && <div className="region-mark" aria-hidden="true" style={{
        left: `${marked.x * 100}%`, top: `${marked.y * 100}%`,
        width: `${marked.width * 100}%`, height: `${marked.height * 100}%`,
      }} />}
    </div></div>
    {selectRegion && <figcaption>Drag to select a region, or enter its position in the keyed line form.</figcaption>}
  </figure>;
}


