// Minimal hash router: works offline and from any folder, including file previews.
import { useEffect, useState } from 'preact/hooks';

export function useRoute() {
  const read = () => (location.hash.replace(/^#/, '') || '/').split('?')[0];
  const [path, setPath] = useState(read());
  useEffect(() => {
    const on = () => setPath((old) => {
      const next = read();
      if (next !== old) window.scrollTo(0, 0);                 // a new screen opens at its top
      return next;
    });
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return path;
}

export const go = (path: string) => { location.hash = path; };
