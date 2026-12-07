import type { Split } from '../store/layout';

// Today stays readable; the week stays readable until it is pulled narrow enough to fold.
export const MIN_TODAY_REM = 24;
export const MIN_WEEK_REM = 16;
export const FOLD_BELOW_REM = 12;
// One arrow key press moves the divider by this share of the width.
export const STEP = 0.05;

// The week's share for a wanted width in px, kept between its narrowest and Today's narrowest.
function shareFor(weekPx: number, width: number, rem: number): number {
  const max = Math.max(width - MIN_TODAY_REM * rem, MIN_WEEK_REM * rem);
  return Math.min(Math.max(weekPx, MIN_WEEK_REM * rem), max) / width;
}

// The split for a week `weekPx` wide in a book `width` px wide (the divider not counted).
// Pulled under 12rem the week folds, keeping the share it had, so it opens back to that width.
export function resize(split: Split, weekPx: number, width: number, rem: number): Split {
  if (weekPx < FOLD_BELOW_REM * rem) return { share: split.share, folded: true };
  return { share: shareFor(weekPx, width, rem), folded: false };
}

// An arrow key: `delta` > 0 widens the week. A step narrower from the narrowest week folds it;
// a step wider from folded opens it to its last width.
export function nudge(split: Split, delta: number, width: number, rem: number): Split {
  if (split.folded) return delta > 0 ? { share: shareFor(split.share * width, width, rem), folded: false } : split;
  const current = shareFor(split.share * width, width, rem);
  const next = shareFor((split.share + delta) * width, width, rem);
  if (delta < 0 && next === current) return { share: current, folded: true };
  return { share: next, folded: false };
}
