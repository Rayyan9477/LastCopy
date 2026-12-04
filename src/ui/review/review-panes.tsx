import { useEffect, useId, useState } from 'react';
import type { ReactNode } from 'react';

export const paneNames = { issues: 'Issues', record: 'Record', source: 'Source' } as const;
export type Pane = keyof typeof paneNames;
const order = Object.keys(paneNames) as Pane[];
const narrow = () => window.matchMedia('(max-width: 760px)');

export function useReviewPanes() {
  const [mobile, setMobile] = useState(() => narrow().matches);
  const [pane, setPane] = useState<Pane>('issues');
  useEffect(() => {
    const media = narrow();
    const resize = (event: MediaQueryListEvent) => setMobile(event.matches);
    media.addEventListener('change', resize);
    return () => media.removeEventListener('change', resize);
  }, []);
  return { mobile, pane, setPane };
}

export function ReviewPanes({ mobile, pane, setPane, issues, record, source }: {
  mobile: boolean; pane: Pane; setPane: (pane: Pane) => void; issues: ReactNode; record: ReactNode; source: ReactNode;
}) {
  const id = useId();
  const content = { issues, record, source };
  return <>
    {mobile && <div role="tablist" aria-label="Review panes" className="review-tabs">
      {order.map((value, index) => <button key={value} type="button" role="tab" id={id + '-tab-' + value}
        aria-controls={id + '-' + value} aria-selected={pane === value} tabIndex={pane === value ? 0 : -1}
        onClick={() => setPane(value)} onKeyDown={(event) => {
          const next = event.key === 'ArrowRight' ? order[(index + 1) % order.length]
            : event.key === 'ArrowLeft' ? order[(index + order.length - 1) % order.length]
              : event.key === 'Home' ? order[0] : event.key === 'End' ? order.at(-1) : undefined;
          if (!next) return;
          event.preventDefault();
          setPane(next);
          document.getElementById(id + '-tab-' + next)?.focus();
        }}>{paneNames[value]}</button>)}
    </div>}
    <div className="review-grid">
      {order.map((value) => <div key={value} className="review-pane" id={id + '-' + value}
        role={mobile ? 'tabpanel' : undefined} aria-labelledby={mobile ? id + '-tab-' + value : undefined}
        hidden={mobile && pane !== value}>{content[value]}</div>)}
    </div>
  </>;
}
