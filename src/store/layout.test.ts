// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { DEFAULT_SPLIT, getSplit, setSplit } from './layout';

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

describe('split', () => {
  it('starts at the default and remembers a change', () => {
    expect(getSplit()).toEqual(DEFAULT_SPLIT);
    setSplit({ share: 0.3, folded: true });
    expect(getSplit()).toEqual({ share: 0.3, folded: true });
  });

  it('forgets the setting when it goes back to the default', () => {
    setSplit({ share: 0.3, folded: false });
    setSplit(DEFAULT_SPLIT);
    expect(localStorage.getItem('today.split')).toBeNull();
  });

  it('reads anything unexpected as the default', () => {
    for (const bad of ['nonsense', '{"share":"wide","folded":false}', '{"share":1.4,"folded":false}', '{"share":0.3}', 'null']) {
      localStorage.setItem('today.split', bad);
      expect(getSplit()).toEqual(DEFAULT_SPLIT);
    }
  });

  it('falls back to the default, and never throws, when storage is blocked', () => {
    const blocked = () => {
      throw new Error('blocked');
    };
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(blocked);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(blocked);
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(blocked);
    expect(getSplit()).toEqual(DEFAULT_SPLIT);
    expect(() => setSplit({ share: 0.3, folded: false })).not.toThrow();
    expect(() => setSplit(DEFAULT_SPLIT)).not.toThrow();
  });
});
