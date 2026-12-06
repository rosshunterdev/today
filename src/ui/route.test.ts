import { describe, it, expect } from 'vitest';
import { hashFor, routeFromHash } from './route';

describe('route', () => {
  it.each([
    ['', { view: 'today' }],
    ['#today', { view: 'today' }],
    ['#calendar', { view: 'calendar' }],
    ['#projects', { view: 'projects' }],
    ['#admin', { view: 'admin' }],
    ['#project/abc-123', { view: 'project', id: 'abc-123' }],
    ['#project/', { view: 'projects' }],
    ['#project/100%', { view: 'projects' }],
    ['#nonsense', { view: 'today' }],
  ])('%s', (hash, route) => {
    expect(routeFromHash(hash)).toEqual(route);
  });

  it('writes a project address', () => {
    expect(hashFor({ view: 'project', id: 'abc' })).toBe('#project/abc');
  });
});
