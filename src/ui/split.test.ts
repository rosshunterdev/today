import { describe, it, expect } from 'vitest';
import { nudge, resize } from './split';

const REM = 16;
// A book 56rem wide: the week can be 16rem to 32rem (Today keeps 24rem).
const WIDTH = 56 * REM;

describe('resize', () => {
  it('gives the week the width the pointer asks for', () => {
    expect(resize({ share: 0.4, folded: false }, 20 * REM, WIDTH, REM)).toEqual({ share: 20 / 56, folded: false });
  });

  it('keeps Today at least 24rem wide', () => {
    expect(resize({ share: 0.4, folded: false }, 50 * REM, WIDTH, REM)).toEqual({ share: 32 / 56, folded: false });
  });

  it('keeps the week at least 16rem wide until it is pulled under 12rem', () => {
    expect(resize({ share: 0.4, folded: false }, 13 * REM, WIDTH, REM)).toEqual({ share: 16 / 56, folded: false });
  });

  it('folds the week when it is pulled under 12rem, keeping the width to open back to', () => {
    expect(resize({ share: 0.4, folded: false }, 11 * REM, WIDTH, REM)).toEqual({ share: 0.4, folded: true });
  });

  it('opens a folded week when it is pulled wide again', () => {
    expect(resize({ share: 0.4, folded: true }, 20 * REM, WIDTH, REM)).toEqual({ share: 20 / 56, folded: false });
  });
});

describe('nudge', () => {
  it('moves the divider a step either way', () => {
    expect(nudge({ share: 0.4, folded: false }, 0.05, WIDTH, REM).share).toBeCloseTo(0.45);
    expect(nudge({ share: 0.4, folded: false }, -0.05, WIDTH, REM).share).toBeCloseTo(0.35);
  });

  it('stops at the narrowest week, then folds it on the next step', () => {
    const narrowest = nudge({ share: 0.3, folded: false }, -0.05, WIDTH, REM);
    expect(narrowest).toEqual({ share: 16 / 56, folded: false });
    expect(nudge(narrowest, -0.05, WIDTH, REM)).toEqual({ share: 16 / 56, folded: true });
  });

  it('stops at the widest week', () => {
    expect(nudge({ share: 0.56, folded: false }, 0.05, WIDTH, REM)).toEqual({ share: 32 / 56, folded: false });
  });

  it('opens a folded week to its last width on a step wider, and leaves it folded on a step narrower', () => {
    expect(nudge({ share: 0.4, folded: true }, 0.05, WIDTH, REM)).toEqual({ share: 0.4, folded: false });
    expect(nudge({ share: 0.4, folded: true }, -0.05, WIDTH, REM)).toEqual({ share: 0.4, folded: true });
  });
});
