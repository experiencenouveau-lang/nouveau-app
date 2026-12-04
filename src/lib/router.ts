// Minimal hash router: works offline and from any folder, including file previews.
import { useEffect, useState } from 'preact/hooks';

export function useRoute() {
  const read = () => (location.hash.replace(/^#/, '') || '/').split('?')[0];
  const [path, setPath] = useState(read());
  useEffect(() => {
    const on = () => setPath(read());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return path;
}

export const go = (path: string) => { location.hash = path; };
