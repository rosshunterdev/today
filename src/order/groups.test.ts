import { describe, it, expect } from 'vitest';
import { detailsOf, groupOf, indexFor, kindOf, landing, roleOf, roles } from './groups';

const l = (id: string, indent: 0 | 1 = 0, text = id) => ({ id, text, indent });

describe('roles', () => {
  it('reads main lines, details, loose details and headings top to bottom', () => {
    const page = [l('x', 1), l('A'), l('a1', 1), l('a2', 1), l('H', 0, 'Work:'), l('y', 1), l('B'), l('C'), l('c1', 1)];
    expect(roles(page)).toEqual(['loose', 'main', 'detail', 'detail', 'heading', 'loose', 'main', 'main', 'detail']);
  });

  it('treats a heading stored with indent 1 as a heading, ending the group', () => {
    expect(roles([l('A'), l('H', 1, '# Later'), l('h1', 1)])).toEqual(['main', 'heading', 'loose']);
  });

  it('roleOf gives null for an id not on the page', () => {
    expect(roleOf([l('A')], 'nope')).toBeNull();
  });
});

describe('groupOf', () => {
  const page = [l('A'), l('a1', 1), l('a2', 1), l('B'), l('x', 1, '# H'), l('y', 1)];
  it('takes a main line and its details', () => {
    expect(groupOf(page, 'A').map((t) => t.id)).toEqual(['A', 'a1', 'a2']);
    expect(detailsOf(page, 'A').map((t) => t.id)).toEqual(['a1', 'a2']);
  });
  it('gives a detail, a lone main line, a heading or a loose detail alone', () => {
    for (const id of ['a1', 'B', 'x', 'y']) expect(groupOf(page, id).map((t) => t.id)).toEqual([id]);
    expect(detailsOf(page, 'B')).toEqual([]);
  });
  it('is empty for an id not on the page', () => {
    expect(groupOf(page, 'nope')).toEqual([]);
  });
});

describe('kindOf', () => {
  it('moves main lines, headings and groups as blocks, indented lines alone as details', () => {
    expect(kindOf('main', 1)).toBe('block');
    expect(kindOf('heading', 1)).toBe('block');
    expect(kindOf('main', 3)).toBe('block');
    expect(kindOf('detail', 1)).toBe('detail');
    expect(kindOf('loose', 1)).toBe('detail');
  });
});

describe('indexFor', () => {
  const page = [l('A'), l('B'), l('C')];
  it('lands after prevId, else before nextId', () => {
    expect(indexFor(page, 'A', 'B')).toBe(1);
    expect(indexFor(page, null, 'A')).toBe(0);
  });
  it('falls back when a neighbour has gone (a sync moved it mid-drag)', () => {
    expect(indexFor(page, 'gone', 'C')).toBe(2);
    expect(indexFor(page, 'gone', null)).toBe(3);
    expect(indexFor(page, 'gone', 'also-gone')).toBe(3);
    expect(indexFor(page, null, null)).toBe(0);
  });
});

describe('landing', () => {
  // The page without the moving lines.
  const page = [l('A'), l('a1', 1), l('a2', 1), l('B'), l('H', 0, 'Later:'), l('C')];
  it('puts a block dropped among details after the whole group', () => {
    expect(landing(page, 1, 'block')).toEqual({ index: 3, indent: null });
    expect(landing(page, 2, 'block')).toEqual({ index: 3, indent: null });
    expect(landing(page, 3, 'block')).toEqual({ index: 3, indent: null });
  });
  it("keeps a lone indented line indented beside a group's details", () => {
    expect(landing(page, 1, 'detail')).toEqual({ index: 1, indent: 1 }); // under A, above a1
    expect(landing(page, 3, 'detail')).toEqual({ index: 3, indent: 1 }); // after a2
  });
  it('makes a lone indented line an ordinary line anywhere else', () => {
    expect(landing(page, 0, 'detail')).toEqual({ index: 0, indent: 0 }); // top
    expect(landing(page, 4, 'detail')).toEqual({ index: 4, indent: 0 }); // under lone B
    expect(landing(page, 5, 'detail')).toEqual({ index: 5, indent: 0 }); // under a heading
  });
  it('sends anything to the end, a lone indented line as an ordinary line', () => {
    expect(landing(page, 1, 'detail', true)).toEqual({ index: 6, indent: 0 });
    expect(landing(page, 1, 'block', true)).toEqual({ index: 6, indent: null });
  });
});
