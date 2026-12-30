/**
 * Normalizes text for accent- and case-insensitive search (e.g. "Maria" matches "María").
 */
export function normalizeSearchText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}
