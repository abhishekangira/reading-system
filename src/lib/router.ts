import { useEffect, useState } from 'react';

/** Tiny hash router so the app works on any static host (GitHub Pages included). */
export type Route =
  | { name: 'home' }
  | { name: 'shelf'; tab?: string }
  | { name: 'book'; id: string }
  | { name: 'add'; slot?: string; mode?: string }
  | { name: 'settings' };

export function parse(hash: string): Route {
  const [path, query = ''] = hash.replace(/^#\/?/, '').split('?');
  const params = new URLSearchParams(query);
  const [a, b] = path.split('/');
  switch (a) {
    case 'shelf':
      return { name: 'shelf', tab: b };
    case 'book':
      return b ? { name: 'book', id: b } : { name: 'home' };
    case 'add':
      return { name: 'add', slot: params.get('slot') ?? undefined, mode: params.get('mode') ?? undefined };
    case 'settings':
      return { name: 'settings' };
    default:
      return { name: 'home' };
  }
}

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parse(location.hash));
  useEffect(() => {
    const on = () => {
      setRoute(parse(location.hash));
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}

export const go = (hash: string) => {
  location.hash = hash;
};
