export type Route = { view: 'today' } | { view: 'calendar' } | { view: 'projects' } | { view: 'admin' } | { view: 'project'; id: string };

// The view is kept in the address, so reload, back and forward work. No hash means today.
export function routeFromHash(hash: string): Route {
  if (hash === '#calendar') return { view: 'calendar' };
  if (hash === '#projects') return { view: 'projects' };
  if (hash === '#admin') return { view: 'admin' };
  const m = /^#project\/(.+)$/.exec(hash);
  if (m) {
    // A malformed escape (such as "100%") would throw and blank the app, so fall back to the overview.
    try {
      return { view: 'project', id: decodeURIComponent(m[1]) };
    } catch {
      return { view: 'projects' };
    }
  }
  if (hash === '#project/') return { view: 'projects' };
  return { view: 'today' };
}

export function hashFor(route: Route): string {
  return route.view === 'project' ? `#project/${encodeURIComponent(route.id)}` : `#${route.view}`;
}
