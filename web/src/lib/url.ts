export function getBasePath(): string {
  const raw =
    (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.BASE_URL) ||
    (typeof process !== 'undefined' && process.env && process.env.BASE_PATH) ||
    '/';
  return raw.endsWith('/') ? raw : `${raw}/`;
}

export function withBase(route: string): string {
  const base = getBasePath();
  if (!route || route === '/') return base;
  const clean = route.startsWith('/') ? route.slice(1) : route;
  return `${base}${clean}`;
}
