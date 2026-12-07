import { useEffect, useState } from 'react';

// Wide screens show Today and the week side by side; narrower ones turn between them.
const QUERY = '(min-width: 64rem)';

export function useWide(): boolean {
  const [wide, setWide] = useState(() => window.matchMedia(QUERY).matches);
  useEffect(() => {
    const mql = window.matchMedia(QUERY);
    const onChange = () => setWide(mql.matches);
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, []);
  return wide;
}
