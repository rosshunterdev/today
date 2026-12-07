// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { GhostLine } from './GhostLine';

function renderGhost(onCommit = vi.fn()) {
  const noop = () => {};
  render(
    <ol>
      <GhostLine placeholder="write a task" focusRequested={false} onFocusHandled={noop} onFocusChange={noop} onCommit={onCommit} onBackspaceEmpty={noop} />
    </ol>,
  );
  return screen.getByRole('textbox', { name: 'New task' });
}

describe('the writing line', () => {
  it('wraps a long line onto more rows while it is being typed', () => {
    expect(renderGhost().tagName).toBe('TEXTAREA');
  });

  it('turns a pasted line break into a space', () => {
    const box = renderGhost();
    fireEvent.change(box, { target: { value: 'reply to Sam\nabout the trip' } });
    expect(box).toHaveValue('reply to Sam about the trip');
  });

  it('still writes the line on Return instead of breaking it', async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();
    const box = renderGhost(onCommit);
    await user.click(box);
    await user.keyboard('groceries{Enter}');
    expect(onCommit).toHaveBeenCalledWith('groceries');
    expect(box).toHaveValue('');
  });
});
