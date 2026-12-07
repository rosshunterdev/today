import { useRef, type KeyboardEvent, type PointerEvent } from 'react';
import { DEFAULT_SPLIT, type Split } from '../store/layout';
import { nudge, resize, STEP } from './split';

function remPx(): number {
  return parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
}

// The divider between Today and the week on wide screens: drag it, or use the arrow keys, to share the width.
// Pulled far enough right the week folds to a strip; Enter folds and opens it; a double-click goes back to the default.
export function SplitHandle({ split, onChange, controls }: { split: Split; onChange: (split: Split) => void; controls: string }) {
  const ref = useRef<HTMLDivElement>(null);
  // While dragged: the split at the start, so a fold keeps the width the week had before the drag.
  const start = useRef<Split | null>(null);

  // The book's right edge and the width the two pages share (the divider not counted).
  function measure() {
    const handle = ref.current!;
    const book = handle.parentElement!.getBoundingClientRect();
    const own = handle.getBoundingClientRect().width;
    return { right: book.right, width: book.width - own, half: own / 2 };
  }

  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    if (e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    start.current = split;
  }

  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    if (!start.current) return;
    const { right, width, half } = measure();
    onChange(resize(start.current, right - e.clientX - half, width, remPx()));
  }

  function onPointerEnd() {
    start.current = null;
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      onChange(nudge(split, e.key === 'ArrowLeft' ? STEP : -STEP, measure().width, remPx()));
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onChange({ ...split, folded: !split.folded });
    }
  }

  const today = split.folded ? 100 : Math.round((1 - split.share) * 100);
  return (
    <div
      ref={ref}
      className="split-handle"
      role="separator"
      tabIndex={0}
      aria-label="Resize this week"
      aria-orientation="vertical"
      aria-controls={controls}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={today}
      aria-valuetext={split.folded ? 'This week folded' : `Today ${today}%, this week ${100 - today}%`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
      onDoubleClick={() => onChange(DEFAULT_SPLIT)}
      onKeyDown={onKeyDown}
    />
  );
}
