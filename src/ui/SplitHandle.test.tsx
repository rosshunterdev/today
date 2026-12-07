// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { SplitHandle } from './SplitHandle';
import { DEFAULT_SPLIT, type Split } from '../store/layout';

afterEach(() => vi.restoreAllMocks());

// A book 56rem (896px) wide from x = 100, so its right edge is at 996. jsdom gives the handle no width.
function setup(split: Split) {
  const onChange = vi.fn();
  const { container } = render(
    <div className="book">
      <SplitHandle split={split} onChange={onChange} controls="more" />
    </div>,
  );
  const book = container.querySelector('.book') as HTMLElement;
  vi.spyOn(book, 'getBoundingClientRect').mockReturnValue({ left: 100, right: 996, width: 896, top: 0, bottom: 600, height: 600, x: 100, y: 0, toJSON: () => ({}) });
  return { onChange, handle: screen.getByRole('separator', { name: 'Resize this week' }) };
}

describe('SplitHandle', () => {
  it('is a focusable vertical separator that says how the space is shared', () => {
    const { handle } = setup({ share: 0.4, folded: false });
    expect(handle).toHaveAttribute('tabindex', '0');
    expect(handle).toHaveAttribute('aria-orientation', 'vertical');
    expect(handle).toHaveAttribute('aria-controls', 'more');
    expect(handle).toHaveAttribute('aria-valuenow', '60');
    expect(handle).toHaveAttribute('aria-valuetext', 'Today 60%, this week 40%');
  });

  it('says when the week is folded', () => {
    const { handle } = setup({ share: 0.4, folded: true });
    expect(handle).toHaveAttribute('aria-valuenow', '100');
    expect(handle).toHaveAttribute('aria-valuetext', 'This week folded');
  });

  it('widens the week with the left arrow and narrows it with the right', () => {
    const { handle, onChange } = setup({ share: 0.4, folded: false });
    fireEvent.keyDown(handle, { key: 'ArrowLeft' });
    expect(onChange.mock.calls[0][0].share).toBeCloseTo(0.45);
    fireEvent.keyDown(handle, { key: 'ArrowRight' });
    expect(onChange.mock.calls[1][0].share).toBeCloseTo(0.35);
  });

  it('folds and opens the week with Enter', () => {
    const { handle, onChange } = setup({ share: 0.4, folded: false });
    fireEvent.keyDown(handle, { key: 'Enter' });
    expect(onChange).toHaveBeenLastCalledWith({ share: 0.4, folded: true });
  });

  it('goes back to the default on a double-click', () => {
    const { handle, onChange } = setup({ share: 0.3, folded: true });
    fireEvent.doubleClick(handle);
    expect(onChange).toHaveBeenLastCalledWith(DEFAULT_SPLIT);
  });

  it('follows the pointer while dragged, and stops when let go', () => {
    const { handle, onChange } = setup({ share: 0.4, folded: false });
    handle.setPointerCapture = vi.fn();
    fireEvent.pointerDown(handle, { button: 0, pointerId: 1, clientX: 600 });
    // 20rem (320px) from the right edge.
    fireEvent.pointerMove(handle, { pointerId: 1, clientX: 676 });
    expect(onChange).toHaveBeenLastCalledWith({ share: 20 / 56, folded: false });
    // Under 12rem: folds.
    fireEvent.pointerMove(handle, { pointerId: 1, clientX: 900 });
    expect(onChange).toHaveBeenLastCalledWith({ share: 0.4, folded: true });
    fireEvent.pointerUp(handle, { pointerId: 1 });
    const calls = onChange.mock.calls.length;
    fireEvent.pointerMove(handle, { pointerId: 1, clientX: 676 });
    expect(onChange).toHaveBeenCalledTimes(calls);
  });
});
